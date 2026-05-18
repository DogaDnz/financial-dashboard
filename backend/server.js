require('dotenv').config();
const express = require('express');
const sql = require('mssql');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// ── DB CONFIG ─────────────────────────────────────────────────────────────────
// Edit these values before running
const dbConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ,
  server: process.env.DB_SERVER ,   // e.g. '192.168.1.10'
  database: process.env.DB_NAME ,     // LOGO DB name
  port: parseInt(process.env.DB_PORT),
  options: {
    encrypt: false,           // set true if using Azure
    trustServerCertificate: true,
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

let pool;

async function getPool() {
  if (!pool) {
    pool = await sql.connect(dbConfig);
  }
  return pool;
}

// ── HELPER ────────────────────────────────────────────────────────────────────
function toNum(v) {
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}


// ── İş günü & tarih yardımcıları (tüm endpointlerde kullanılır) ───────────────
const HOLIDAYS_2026 = new Set([
  '2026-01-01', '2026-03-19', '2026-03-20', '2026-03-21', '2026-03-22',
  '2026-04-23', '2026-05-01', '2026-05-19', '2026-05-26', '2026-05-27',
  '2026-05-28', '2026-05-29', '2026-05-30', '2026-07-15', '2026-08-30',
  '2026-10-29',
]);

function isNonWorkday(date) {
  const d = new Date(date);
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return true;
  return HOLIDAYS_2026.has(d.toISOString().slice(0, 10));
}

function nextWorkday(dateStr) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + 1);
  while (isNonWorkday(d)) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function mondayOf(dateStr) {
  const d = new Date(dateStr);
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function sundayOf(mondayStr) {
  const d = new Date(mondayStr);
  d.setDate(d.getDate() + 6);
  return d.toISOString().slice(0, 10);
}

function toTRDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('tr-TR');
}

const MONTHS_TR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
                   'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

function monthLabel(dateStr) {
  const d = new Date(dateStr);
  return `${MONTHS_TR[d.getMonth()]} ${d.getFullYear()}`;
}

function weekLabel(mondayStr) {
  const d = new Date(mondayStr);
  const diffMs = d - new Date(d.getFullYear(), d.getMonth(), 1);
  const weekNo = Math.floor(diffMs / (7 * 86400000)) + 1;
  return `${MONTHS_TR[d.getMonth()]} ${weekNo}. Hafta`;
}

// ── /api/finansal-durum ───────────────────────────────────────────────────────
//
// Tüm satırlar DV_025_01_FINANSALDURUM tablosundan GRUP+DETAY filtresi ile çekilir.
// Detay drill-down için ayrı tablolar (KASABAKIYE, BNBAKIYE, CEKDOKUM, DBSDOKUM) kullanılır.
//
//  Satır                  | GRUP       | DETAY
//  -----------------------|------------|-----------------------------
//  Kasalar                | NAKİT      | KASA TOPLAMI
//  Bankalar               | NAKİT      | BANKA CARİ TOPLAMI
//  Bekleyen KK Bloke      | ALACAKLAR  | KREDİ KARTI
//  Müşteri Çekleri        | ALACAKLAR  | BANKADAKİ ÇEKLER + PORTFOYDEKİ ÇEKLER
//  Müşteri Senetleri      | ALACAKLAR  | BANKADAKİ SENETLER + PORTFOYDEKİ SENETLER
//  Cari Alacaklar         | ALACAKLAR  | TAHSİL EDİLECEK ALACAKLAR
//  Ödenecek KK Bloke      | ÖDEMELER   | F.KREDİ KARTI
//
app.get('/api/finansal-durum', async (req, res) => {
  try {
    const db = await getPool();

    // ── Tek sorguda tüm GRUP/DETAY toplamlarını çek ──────────────────────────
    const fdResult = await db.request().query(`
      SELECT
        LTRIM(RTRIM(GRUP))  AS GRUP,
        LTRIM(RTRIM(DETAY)) AS DETAY,
        SUM([BAKİYE(TL)])   AS TOPLAM_TL,
        SUM([BAKİYE(USD)])  AS TOPLAM_USD,
        SUM([BAKİYE(EUR)])  AS TOPLAM_EUR
      FROM DV_025_01_FINANSALDURUM
      GROUP BY LTRIM(RTRIM(GRUP)), LTRIM(RTRIM(DETAY))
    `);

    // Kolay erişim için map'e al: "GRUP|DETAY" -> row
    const fd = {};
    for (const r of fdResult.recordset) {
      fd[`${r.GRUP}|${r.DETAY}`] = r;
    }

    const get = (grup, detay) => fd[`${grup}|${detay}`] || {};

    // ── Yardımcı: birden fazla DETAY'ı topla ─────────────────────────────────
    const sumRows = (grup, detaylar) => detaylar.reduce((acc, d) => {
      const r = get(grup, d);
      return {
        tl:  acc.tl  + toNum(r.TOPLAM_TL),
        usd: acc.usd + toNum(r.TOPLAM_USD),
        eur: acc.eur + toNum(r.TOPLAM_EUR),
      };
    }, { tl: 0, usd: 0, eur: 0 });

    // 1. KASALAR
    const kasaTotals = sumRows('NAKİT', ['KASA TOPLAMI']);

    const kasaDetailResult = await db.request().query(`
      SELECT
        LTRIM(RTRIM([HESAP ADI])) AS AD,
        LTRIM(RTRIM([HESAP KODU])) AS KOD,
        [BAKİYE(TL)]  AS BAKIYE_TL,
        [BAKİYE(USD)] AS BAKIYE_USD,
        [BAKİYE(EUR)] AS BAKIYE_EUR
      FROM DV_025_01_FINANSALDURUM
      WHERE LTRIM(RTRIM(GRUP)) = 'NAKİT'
        AND LTRIM(RTRIM(DETAY)) = 'KASA TOPLAMI'
      ORDER BY [HESAP KODU]
    `);

    // 2. BANKALAR — DV_025_01_BNBAKIYE, GROUP BY BANKA KODU+ADI
    //    Toplam doğrudan BNBAKIYE'den alınır. FINANSALDURUM'daki BANKA CARİ TOPLAMI
    //    sadece küçük bir alt kümeyi yansıtıyor, gerçek ve doğru kaynak BNBAKIYE'dir.
    const bankaByBanka = await db.request().query(`
      SELECT
        LTRIM(RTRIM([BANKA KODU])) AS BANKA_KODU,
        LTRIM(RTRIM([BANKA ADI]))  AS BANKA_ADI,
        SUM(BAKİYE)                AS TOPLAM
      FROM DV_025_01_BNBAKIYE
      WHERE LTRIM(RTRIM([HESAP TÜRÜ])) IN ('Ticari Hesap', 'Dövizli Ticari Hesap')
      GROUP BY LTRIM(RTRIM([BANKA KODU])), LTRIM(RTRIM([BANKA ADI]))
      ORDER BY LTRIM(RTRIM([BANKA KODU]))
    `);

    // Net toplam (pozitif + negatif tüm hesaplar dahil)
    const bankaTL = bankaByBanka.recordset.reduce((s, r) => s + toNum(r.TOPLAM), 0);
    const bankaTotals = { tl: bankaTL, usd: 0, eur: 0 };

    // Dövizli hesapların işlem değeri
    const bankaDovizResult = await db.request().query(`
      SELECT
        LTRIM(RTRIM(DÖVİZ)) AS DOVIZ,
        SUM(BAKİYE)         AS TOPLAM
      FROM DV_025_01_BNBAKIYE
      WHERE LTRIM(RTRIM([HESAP TÜRÜ])) IN ('Ticari Hesap', 'Dövizli Ticari Hesap')
        AND LTRIM(RTRIM(DÖVİZ)) IN ('USD','EUR')
      GROUP BY LTRIM(RTRIM(DÖVİZ))
    `);
    for (const r of bankaDovizResult.recordset) {
      if (r.DOVIZ === 'USD') bankaTotals.usd = toNum(r.TOPLAM);
      if (r.DOVIZ === 'EUR') bankaTotals.eur = toNum(r.TOPLAM);
    }

    // Detay: banka bazında gruplandırılmış liste (görseldeki gibi)
    const bankaDetailResult = bankaByBanka;

    // 3. BEKLEYEN KK BLOKE — ALACAKLAR / KREDİ KARTI
    const bekleyenKK = sumRows('ALACAKLAR', ['KREDİ KARTI']);

    const bekleyenKKDetail = await db.request().query(`
      SELECT
        LTRIM(RTRIM([HESAP ADI]))  AS AD,
        LTRIM(RTRIM([HESAP KODU])) AS KOD,
        [BAKİYE(TL)]  AS BAKIYE_TL
      FROM DV_025_01_FINANSALDURUM
      WHERE LTRIM(RTRIM(GRUP))  = 'ALACAKLAR'
        AND LTRIM(RTRIM(DETAY)) = 'KREDİ KARTI'
      ORDER BY [HESAP KODU]
    `);

    // 4. MÜŞTERİ ÇEKLERİ — BANKADAKİ ÇEKLER + PORTFOYDEKİ ÇEKLER
    const cekTotals = sumRows('ALACAKLAR', ['BANKADAKİ ÇEKLER', 'PORTFOYDEKİ ÇEKLER']);

    const cekDetailResult = await db.request().query(`
      SELECT TOP 100
        LTRIM(RTRIM(BORÇLU))  AS AD,
        LTRIM(RTRIM([SERİ NO])) AS SERİ,
        LTRIM(RTRIM(TÜR))     AS TUR,
        TUTAR,
        VADE
      FROM DV_025_01_CEKDOKUM
      WHERE LTRIM(RTRIM(TÜR)) = 'ÇEK'
        AND CURRSTAT NOT IN (5, 6)
      ORDER BY VADE DESC
    `);

    // 5. MÜŞTERİ SENETLERİ — BANKADAKİ SENETLER + PORTFOYDEKİ SENETLER
    const senetTotals = sumRows('ALACAKLAR', ['BANKADAKİ SENETLER', 'PORTFOYDEKİ SENETLER']);

    const senetDetailResult = await db.request().query(`
      SELECT TOP 100
        LTRIM(RTRIM(BORÇLU))  AS AD,
        LTRIM(RTRIM([SERİ NO])) AS SERİ,
        TUTAR,
        VADE
      FROM DV_025_01_CEKDOKUM
      WHERE LTRIM(RTRIM(TÜR)) = 'SENET'
        AND CURRSTAT NOT IN (5, 6)
      ORDER BY VADE DESC
    `);

    // 6. CARİ ALACAKLAR — ALACAKLAR / TAHSİL EDİLECEK ALACAKLAR
    const cariTotals = sumRows('ALACAKLAR', ['TAHSİL EDİLECEK ALACAKLAR']);

    const cariDetailResult = await db.request().query(`
      SELECT TOP 200
        LTRIM(RTRIM([CARİ HESAP KODU]))   AS KOD,
        LTRIM(RTRIM([CARİ HESAP UNVANI])) AS AD,
        SUM(KALAN) AS BAKIYE
      FROM DV_025_01_DBSDOKUM
      GROUP BY LTRIM(RTRIM([CARİ HESAP KODU])), LTRIM(RTRIM([CARİ HESAP UNVANI]))
      ORDER BY BAKIYE DESC
    `);

    // 7. ÖDENECEK KK BLOKE — ÖDEMELER / F.KREDİ KARTI
    const odenecekKK = sumRows('ÖDEMELER', ['F.KREDİ KARTI']);

    const odenecekKKDetail = await db.request().query(`
      SELECT
        LTRIM(RTRIM([HESAP ADI]))  AS AD,
        LTRIM(RTRIM([HESAP KODU])) AS KOD,
        [BAKİYE(TL)] AS BAKIYE_TL
      FROM DV_025_01_FINANSALDURUM
      WHERE LTRIM(RTRIM(GRUP))  = 'ÖDEMELER'
        AND LTRIM(RTRIM(DETAY)) = 'F.KREDİ KARTI'
      ORDER BY [HESAP KODU]
    `);

    // ── Build response ────────────────────────────────────────────────────────
    res.json({
      timestamp: new Date().toISOString(),
      rows: [
        {
          key: 'kasalar',
          label: 'Kasalar',
          group: 'nakit',
          total_tl: kasaTotals.tl,
          yerel_tl: kasaTotals.tl,
          usd: kasaTotals.usd || null,
          eur: kasaTotals.eur || null,
          details: kasaDetailResult.recordset.map(r => ({
            ad: r.AD,
            alt: r.KOD,
            bakiye: toNum(r.BAKIYE_TL),
          })),
        },
        {
          key: 'bankalar',
          label: 'Bankalar',
          group: 'nakit',
          total_tl: bankaTotals.tl,
          yerel_tl: bankaTotals.tl,
          usd: bankaTotals.usd || null,
          eur: bankaTotals.eur || null,
          details: bankaDetailResult.recordset.map(r => ({
            ad: r.BANKA_ADI,
            alt: `Kod: ${r.BANKA_KODU}`,
            bakiye: toNum(r.TOPLAM),
          })),
        },
        {
          key: 'bekleyenKK',
          label: 'Bekleyen KK Bloke',
          group: 'alacak',
          total_tl: bekleyenKK.tl,
          yerel_tl: bekleyenKK.tl,
          usd: null,
          eur: null,
          details: bekleyenKKDetail.recordset.map(r => ({
            ad: r.AD,
            alt: r.KOD,
            bakiye: toNum(r.BAKIYE_TL),
          })),
        },
        {
          key: 'musteriCekleri',
          label: 'Müşteri Çekleri',
          group: 'alacak',
          total_tl: cekTotals.tl,
          yerel_tl: cekTotals.tl,
          usd: null,
          eur: null,
          details: cekDetailResult.recordset.map(r => {
            const vadeStr  = r.VADE ? new Date(r.VADE).toISOString().slice(0, 10) : null;
            const valorStr = vadeStr ? nextWorkday(vadeStr) : null;
            return {
              ad:    r.AD,
              alt:   `Seri: ${r.SERİ}`,
              bakiye: toNum(r.TUTAR),
              tur:   'ÇEK',
              vade:  toTRDate(r.VADE),
              valor: valorStr ? toTRDate(valorStr) : null,
            };
          }),
        },
        {
          key: 'musteriSenetleri',
          label: 'Müşteri Senetleri',
          group: 'alacak',
          total_tl: senetTotals.tl,
          yerel_tl: senetTotals.tl,
          usd: null,
          eur: null,
          details: senetDetailResult.recordset.map(r => {
            const vadeStr  = r.VADE ? new Date(r.VADE).toISOString().slice(0, 10) : null;
            const valorStr = vadeStr ? nextWorkday(nextWorkday(vadeStr)) : null;
            return {
              ad:    r.AD,
              alt:   `Seri: ${r.SERİ}`,
              bakiye: toNum(r.TUTAR),
              tur:   'SENET',
              vade:  toTRDate(r.VADE),
              valor: valorStr ? toTRDate(valorStr) : null,
            };
          }),
        },
        {
          key: 'cariAlacaklar',
          label: 'Cari Alacaklar',
          group: 'cari',
          total_tl: cariTotals.tl,
          yerel_tl: cariTotals.tl,
          usd: null,
          eur: null,
          details: cariDetailResult.recordset.map(r => ({
            ad: r.AD,
            alt: r.KOD,
            bakiye: toNum(r.BAKIYE),
          })),
        },
        {
          key: 'odenecekKK',
          label: 'Ödenecek KK Bloke',
          group: 'odeme',
          total_tl: odenecekKK.tl,
          yerel_tl: odenecekKK.tl,
          usd: null,
          eur: null,
          details: odenecekKKDetail.recordset.map(r => ({
            ad: r.AD,
            alt: r.KOD,
            bakiye: toNum(r.BAKIYE_TL),
          })),
        },
      ],
    });
  } catch (err) {
    console.error('DB Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── /api/borclar ──────────────────────────────────────────────────────────────
//
//  Satır                  | GRUP       | DETAY
//  -----------------------|------------|-----------------------------
//  Cari Borçlar           | ÖDEMELER   | ÖDENECEK BORÇLAR
//  Ödenecek Çekler        | ÖDEMELER   | KENDİ ÇEKİMİZ
//  Ödenecek Senetler      | ÖDEMELER   | (varsa ÖDENECEK SENETLER)
//  Ödenecek KK Bloke      | ÖDEMELER   | F.KREDİ KARTI
//
app.get('/api/borclar', async (req, res) => {
  try {
    const db = await getPool();

    const fdResult = await db.request().query(`
      SELECT
        LTRIM(RTRIM(GRUP))  AS GRUP,
        LTRIM(RTRIM(DETAY)) AS DETAY,
        SUM([BAKİYE(TL)])   AS TOPLAM_TL,
        SUM([BAKİYE(USD)])  AS TOPLAM_USD,
        SUM([BAKİYE(EUR)])  AS TOPLAM_EUR
      FROM DV_025_01_FINANSALDURUM
      WHERE LTRIM(RTRIM(GRUP)) = 'ÖDEMELER'
      GROUP BY LTRIM(RTRIM(GRUP)), LTRIM(RTRIM(DETAY))
    `);

    const fd = {};
    for (const r of fdResult.recordset) {
      fd[r.DETAY] = r;
    }

    const g = (detay) => {
      const r = fd[detay] || {};
      return { tl: toNum(r.TOPLAM_TL), usd: toNum(r.TOPLAM_USD), eur: toNum(r.TOPLAM_EUR) };
    };

    // Cari borçlar detayı — MUHBAKIYE, 120/320/329/336/361 hesapları, alacak>borç olanlar
    const cariDetailResult = await db.request().query(`
      SELECT TOP 200
        LTRIM(RTRIM([MUHASEBE KOD])) AS KOD,
        LTRIM(RTRIM([MUHASEBE ADI])) AS AD,
        (ALACAK - BORÇ)              AS BAKIYE
      FROM DV_025_01_MUHBAKIYE
      WHERE LEFT(LTRIM(RTRIM([MUHASEBE KOD])), 3) IN ('120','320','329','336','361')
        AND ALACAK > BORÇ
      ORDER BY (ALACAK - BORÇ) DESC
    `);

    // Ödenecek çekler detayı — KENDİ ÇEKİMİZ (BORÇLU=kendi firmamız)
    const cekDetailResult = await db.request().query(`
      SELECT TOP 200
        LTRIM(RTRIM(BORÇLU))    AS AD,
        LTRIM(RTRIM([SERİ NO])) AS SERİ,
        TUTAR, VADE
      FROM DV_025_01_CEKDOKUM
      WHERE LTRIM(RTRIM(TÜR)) = 'ÇEK'
        AND CURRSTAT NOT IN (5, 6)
      ORDER BY VADE ASC
    `);

    // Ödenecek senetler detayı
    const senetDetailResult = await db.request().query(`
      SELECT TOP 200
        LTRIM(RTRIM(BORÇLU))    AS AD,
        LTRIM(RTRIM([SERİ NO])) AS SERİ,
        TUTAR, VADE
      FROM DV_025_01_CEKDOKUM
      WHERE LTRIM(RTRIM(TÜR)) = 'SENET'
        AND CURRSTAT NOT IN (5, 6)
      ORDER BY VADE ASC
    `);

    // Ödenecek KK detayı
    const kkDetailResult = await db.request().query(`
      SELECT
        LTRIM(RTRIM([HESAP ADI]))  AS AD,
        LTRIM(RTRIM([HESAP KODU])) AS KOD,
        [BAKİYE(TL)] AS BAKIYE_TL
      FROM DV_025_01_FINANSALDURUM
      WHERE LTRIM(RTRIM(GRUP))  = 'ÖDEMELER'
        AND LTRIM(RTRIM(DETAY)) = 'F.KREDİ KARTI'
      ORDER BY [HESAP KODU]
    `);

    const cariBorclar = g('ÖDENECEK BORÇLAR');
    const odenecekCek = g('KENDİ ÇEKİMİZ');
    const odenecekSenet = g('KENDİ SENETİMİZ');  // boş gelebilir
    const odenecekKK = g('F.KREDİ KARTI');

    res.json({
      timestamp: new Date().toISOString(),
      rows: [
        {
          key: 'cariBorclar',
          label: 'Cari Borçlar',
          color: '#4A8FD4',
          total_tl: cariBorclar.tl,
          yerel_tl: cariBorclar.tl,
          usd: null, eur: null,
          details: cariDetailResult.recordset.map(r => ({
            ad: r.AD,
            alt: r.KOD,
            bakiye: toNum(r.BAKIYE),
          })),
        },
        {
          key: 'odenecekCek',
          label: 'Ödenecek Çekler',
          color: '#E24B4A',
          total_tl: odenecekCek.tl,
          yerel_tl: odenecekCek.tl,
          usd: null, eur: null,
          details: cekDetailResult.recordset.map(r => {
            const vadeStr  = r.VADE ? new Date(r.VADE).toISOString().slice(0, 10) : null;
            const valorStr = vadeStr ? nextWorkday(vadeStr) : null;
            return {
              ad:    r.AD,
              alt:   `Seri: ${r.SERİ}`,
              bakiye: toNum(r.TUTAR),
              tur:   'ÇEK',
              vade:  toTRDate(r.VADE),
              valor: valorStr ? toTRDate(valorStr) : null,
            };
          }),
        },
        {
          key: 'odenecekSenet',
          label: 'Ödenecek Senetler',
          color: '#D4A843',
          total_tl: odenecekSenet.tl,
          yerel_tl: odenecekSenet.tl,
          usd: null, eur: null,
          details: senetDetailResult.recordset.map(r => {
            const vadeStr  = r.VADE ? new Date(r.VADE).toISOString().slice(0, 10) : null;
            const valorStr = vadeStr ? nextWorkday(nextWorkday(vadeStr)) : null;
            return {
              ad:    r.AD,
              alt:   `Seri: ${r.SERİ}`,
              bakiye: toNum(r.TUTAR),
              tur:   'SENET',
              vade:  toTRDate(r.VADE),
              valor: valorStr ? toTRDate(valorStr) : null,
            };
          }),
        },
        {
          key: 'odenecekKK',
          label: 'Ödenecek KK Bloke',
          color: '#C84FA0',
          total_tl: odenecekKK.tl,
          yerel_tl: odenecekKK.tl,
          usd: null, eur: null,
          details: kkDetailResult.recordset.map(r => ({
            ad: r.AD,
            alt: r.KOD,
            bakiye: toNum(r.BAKIYE_TL),
          })),
        },
      ],
    });
  } catch (err) {
    console.error('DB Error (borclar):', err);
    res.status(500).json({ error: err.message });
  }
});


// ── /api/nakit-akisi ──────────────────────────────────────────────────────────
//
// Çek ve Senet tablosundan bugünden itibaren:
//   - Aylık bazda tahsile verilmiş çek/senet tutarları
//   - Haftalık bazda tahsile verilmiş çek/senet tutarları
// CURRSTAT = 4 → Tahsile Verildi (aktif)
//
app.get('/api/nakit-akisi', async (req, res) => {
  try {
    const db = await getPool();

    const today = new Date().toISOString().slice(0, 10);

    // ── Ham veri: CURRSTAT 3 (Portföy) ve 4 (Tahsilde) ──────────────────────
    const rawResult = await db.request().query(`
      SELECT
        LTRIM(RTRIM(TÜR))     AS TUR,
        CURRSTAT,
        TUTAR,
        VADE,
        TAHSİL,
        LTRIM(RTRIM(BORÇLU))    AS BORCLU,
        LTRIM(RTRIM([SERİ NO])) AS SERI
      FROM DV_025_01_CEKDOKUM
      WHERE CURRSTAT IN (3, 4)
        AND VADE >= CAST(GETDATE() AS DATE)
      ORDER BY VADE ASC
    `);

    // ── Alarm: Portföyde, vadesine ≤ 2 iş günü kalan ────────────────────────
    const alarms = [];
    const twoDaysLater = new Date(today);
    twoDaysLater.setDate(twoDaysLater.getDate() + 2);
    const twoDaysStr = twoDaysLater.toISOString().slice(0, 10);

    for (const r of rawResult.recordset) {
      if (r.CURRSTAT !== 3) continue;
      const vadeStr = new Date(r.VADE).toISOString().slice(0, 10);
      if (vadeStr <= twoDaysStr) {
        alarms.push({
          tur:    r.TUR,
          borclu: r.BORCLU,
          seri:   r.SERI,
          tutar:  toNum(r.TUTAR),
          vade:   toTRDate(r.VADE),
          vadeISO: vadeStr,
        });
      }
    }

    // ── Gruplayıcı (aylık ve haftalık) ───────────────────────────────────────
    // effectiveDate: Tahsilde → nextWorkday(VADE), Portföyde → VADE (ham)
    function buildGroups(records, tur, groupBy /* 'month' | 'week' */) {
      const map = {};
      for (const r of records) {
        if (r.TUR !== tur) continue;
        const vadeStr = new Date(r.VADE).toISOString().slice(0, 10);

        // Efektif giriş tarihi (valör süreci)
        // Çek: vade + 1 iş günü, Senet: vade + 2 iş günü
        let effDate = vadeStr;
        if (r.CURRSTAT === 4) {
          effDate = nextWorkday(vadeStr);               // Çek: +1 iş günü
          if (r.TUR === 'SENET') {
            effDate = nextWorkday(effDate);             // Senet: +1 daha = +2 iş günü toplam
          }
        }

        let key, label, bas, bit;
        if (groupBy === 'month') {
          const d = new Date(effDate);
          key   = effDate.slice(0, 7);           // "2026-05"
          label = monthLabel(effDate);
          bas   = null; bit = null;
        } else {
          const mon = mondayOf(effDate);
          key   = mon;
          label = weekLabel(mon);
          bas   = toTRDate(mon);
          bit   = toTRDate(sundayOf(mon));
        }

        if (!map[key]) map[key] = { key, label, bas, bit, toplam: 0, adet: 0,
          kesinlesecek: 0, operasyonel: 0 };
        map[key].toplam += toNum(r.TUTAR);
        map[key].adet   += 1;
        if (r.CURRSTAT === 4) map[key].kesinlesecek += toNum(r.TUTAR);
        if (r.CURRSTAT === 3) map[key].operasyonel  += toNum(r.TUTAR);
      }
      return Object.values(map).sort((a, b) => a.key.localeCompare(b.key));
    }

    const rows = rawResult.recordset;

    // Detay listesi: her çek/senet için vade + valör tarihi
    const detayList = rows.map(r => {
      const vadeStr = new Date(r.VADE).toISOString().slice(0, 10);
      let valorStr = vadeStr;
      if (r.CURRSTAT === 4) {
        valorStr = nextWorkday(vadeStr);
        if (r.TUR === 'SENET') valorStr = nextWorkday(valorStr);
      }
      return {
        tur:    r.TUR,
        borclu: r.BORCLU,
        seri:   r.SERI,
        tutar:  toNum(r.TUTAR),
        currstat: r.CURRSTAT,
        vade:   toTRDate(r.VADE),
        valor:  toTRDate(valorStr),
        vadeISO: vadeStr,
        valorISO: valorStr,
      };
    });

    const result = {
      timestamp: new Date().toISOString(),
      alarms,
      detayList,
      aylik: {
        cek:   buildGroups(rows, 'ÇEK',   'month'),
        senet: buildGroups(rows, 'SENET', 'month'),
      },
      haftalik: {
        cek:   buildGroups(rows, 'ÇEK',   'week'),
        senet: buildGroups(rows, 'SENET', 'week'),
      },
    };

    res.json(result);
  } catch (err) {
    console.error('DB Error (nakit-akisi):', err);
    res.status(500).json({ error: err.message });
  }
});



// ── /api/sezonsal ─────────────────────────────────────────────────────────────
//
// DV_025_01_CLHAREKET tablosundan 2025 ve 2026 yılları için
// aylık ve çeyreklik nakit akışı karşılaştırması
//
// Tahsilat Girişleri (ALACAK sütunu):
//   Çek Girişi, Senet Girişi, Kredi Kartı Fişi, Gelen Havaleler, Nakit Tahsilat
//
// Ödeme Çıkışları (BORÇ sütunu):
//   Toptan Satış Faturası, Gönderilen Havaleler, Diğer/Borç Dekontu,
//   Perakende Satış Faturası, Nakit Ödeme, Kredi Kartı İade Fişi
//
app.get('/api/sezonsal', async (req, res) => {
  try {
    const db = await getPool();

    const result = await db.request().query(`
      SELECT
        YEAR([TARİH])                          AS YIL,
        MONTH([TARİH])                         AS AY,
        LTRIM(RTRIM([TÜR]))                    AS TUR,
        LTRIM(RTRIM([FATURA TÜRÜ]))            AS FATURA_TUR,
        SUM([ALACAK])                          AS ALACAK,
        SUM([BORÇ])                            AS BORC,
        COUNT(*)                               AS ADET
      FROM DV_025_01_CLHAREKET
      WHERE YEAR([TARİH]) IN (2025, 2026)
        AND (
          -- Tahsilat girişleri
          (LTRIM(RTRIM([FATURA TÜRÜ])) IN (
            'Çek Girişi', 'Senet Girişi', 'Kredi Kartı Fişi',
            'Gelen Havaleler', 'Nakit Tahsilat'
          ) AND [ALACAK] > 0)
          OR
          -- Ödeme çıkışları
          (LTRIM(RTRIM([FATURA TÜRÜ])) IN (
            'Toptan Satış Faturası', 'Perakende Satış Faturası',
            'Gönderilen Havaleler', 'Nakit Ödeme', 'Kredi Kartı İade Fişi'
          ) AND [BORÇ] > 0)
          OR
          (LTRIM(RTRIM([TÜR])) = 'Diğer'
            AND LTRIM(RTRIM([FATURA TÜRÜ])) = 'Borç Dekontu'
            AND [BORÇ] > 0)
        )
      GROUP BY YEAR([TARİH]), MONTH([TARİH]),
               LTRIM(RTRIM([TÜR])), LTRIM(RTRIM([FATURA TÜRÜ]))
      ORDER BY YIL, AY
    `);

    const MONTHS_TR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
                       'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

    const GIRIS_TURLER = new Set([
      'Çek Girişi','Senet Girişi','Kredi Kartı Fişi',
      'Gelen Havaleler','Nakit Tahsilat'
    ]);
    const CIKIS_TURLER = new Set([
      'Toptan Satış Faturası','Perakende Satış Faturası',
      'Gönderilen Havaleler','Nakit Ödeme','Kredi Kartı İade Fişi',
      'Borç Dekontu'
    ]);

    // yil-ay bazında topla
    const map = {};
    for (const r of result.recordset) {
      const k = `${r.YIL}-${String(r.AY).padStart(2,'0')}`;
      if (!map[k]) map[k] = {
        yil: r.YIL, ay: r.AY,
        cekGiris:0, senetGiris:0, kkGiris:0, havaleGiris:0, nakitGiris:0,
        faturaCikis:0, gonderilen:0, nakitCikis:0, kkIade:0, borcDekont:0,
      };
      const ft = r.FATURA_TUR;
      if (GIRIS_TURLER.has(ft)) {
        if (ft === 'Çek Girişi')          map[k].cekGiris    += toNum(r.ALACAK);
        if (ft === 'Senet Girişi')        map[k].senetGiris  += toNum(r.ALACAK);
        if (ft === 'Kredi Kartı Fişi')    map[k].kkGiris     += toNum(r.ALACAK);
        if (ft === 'Gelen Havaleler')     map[k].havaleGiris += toNum(r.ALACAK);
        if (ft === 'Nakit Tahsilat')      map[k].nakitGiris  += toNum(r.ALACAK);
      }
      if (CIKIS_TURLER.has(ft)) {
        if (ft === 'Toptan Satış Faturası' ||
            ft === 'Perakende Satış Faturası') map[k].faturaCikis += toNum(r.BORC);
        if (ft === 'Gönderilen Havaleler')     map[k].gonderilen  += toNum(r.BORC);
        if (ft === 'Nakit Ödeme')              map[k].nakitCikis  += toNum(r.BORC);
        if (ft === 'Kredi Kartı İade Fişi')    map[k].kkIade      += toNum(r.BORC);
        if (ft === 'Borç Dekontu')             map[k].borcDekont  += toNum(r.BORC);
      }
    }

    const CEYREKLER = [
      { c:1, ad:'Q1 (Oca-Mar)', aylar:[1,2,3]   },
      { c:2, ad:'Q2 (Nis-Haz)', aylar:[4,5,6]   },
      { c:3, ad:'Q3 (Tem-Eyl)', aylar:[7,8,9]   },
      { c:4, ad:'Q4 (Eki-Ara)', aylar:[10,11,12] },
    ];

    const buildRow = (yil, ay) => {
      const k   = `${yil}-${String(ay).padStart(2,'0')}`;
      const d   = map[k] || {};
      const girisToplam  = (d.cekGiris||0)+(d.senetGiris||0)+(d.kkGiris||0)+
                           (d.havaleGiris||0)+(d.nakitGiris||0);
      const cikisToplam  = (d.faturaCikis||0)+(d.gonderilen||0)+
                           (d.nakitCikis||0)+(d.kkIade||0)+(d.borcDekont||0);
      return {
        etiket: MONTHS_TR[ay-1],
        ay, yil,
        cekGiris:    d.cekGiris    || 0,
        senetGiris:  d.senetGiris  || 0,
        kkGiris:     d.kkGiris     || 0,
        havaleGiris: d.havaleGiris || 0,
        nakitGiris:  d.nakitGiris  || 0,
        girisToplam,
        faturaCikis: d.faturaCikis || 0,
        gonderilen:  d.gonderilen  || 0,
        nakitCikis:  d.nakitCikis  || 0,
        kkIade:      d.kkIade      || 0,
        borcDekont:  d.borcDekont  || 0,
        cikisToplam,
        net: girisToplam - cikisToplam,
      };
    };

    const buildAylik = (yil) =>
      Array.from({length:12}, (_,i) => buildRow(yil, i+1));

    const buildCeyreklik = (yil) =>
      CEYREKLER.map(({ c, ad, aylar }) => {
        const rows = aylar.map(ay => buildRow(yil, ay));
        const sum  = (f) => rows.reduce((s,r) => s+(r[f]||0), 0);
        const girisToplam = sum('girisToplam');
        const cikisToplam = sum('cikisToplam');
        return {
          etiket: ad, ceyrek: c, yil,
          cekGiris:    sum('cekGiris'),
          senetGiris:  sum('senetGiris'),
          kkGiris:     sum('kkGiris'),
          havaleGiris: sum('havaleGiris'),
          nakitGiris:  sum('nakitGiris'),
          girisToplam,
          faturaCikis: sum('faturaCikis'),
          gonderilen:  sum('gonderilen'),
          nakitCikis:  sum('nakitCikis'),
          kkIade:      sum('kkIade'),
          borcDekont:  sum('borcDekont'),
          cikisToplam,
          net: girisToplam - cikisToplam,
        };
      });

    res.json({
      timestamp: new Date().toISOString(),
      aylik:     { '2025': buildAylik(2025),     '2026': buildAylik(2026)     },
      ceyreklik: { '2025': buildCeyreklik(2025), '2026': buildCeyreklik(2026) },
    });

  } catch (err) {
    console.error('DB Error (sezonsal):', err);
    res.status(500).json({ error: err.message });
  }
});


// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  try {
    const db = await getPool();
    await db.request().query('SELECT 1');
    res.json({ status: 'ok', db: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', message: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`✓ Finansal Durum API running on http://localhost:${PORT}`);
  console.log(`  Health: http://localhost:${PORT}/api/health`);
  console.log(`  Data:   http://localhost:${PORT}/api/finansal-durum`);
});