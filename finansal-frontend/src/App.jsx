import { useState, useEffect, useCallback } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";

// ── Formatters ────────────────────────────────────────────────────────────────
const fmtTL = (v) =>
  v == null || isNaN(v)
    ? "—"
    : new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

const fmtShort = (v) => {
  if (v == null || isNaN(v)) return "—";
  const abs = Math.abs(v), sign = v < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return sign + (abs / 1_000_000_000).toFixed(2) + " Mr";
  if (abs >= 1_000_000)     return sign + (abs / 1_000_000).toFixed(2) + " Mn";
  if (abs >= 1_000)         return sign + (abs / 1_000).toFixed(1) + " B";
  return sign + abs.toFixed(2);
};

const fmtDate = (d) => d ? new Date(d).toLocaleDateString("tr-TR") : "";

const GROUP_COLORS = { nakit: "#1D9E75", alacak: "#378ADD", cari: "#7F77DD", odeme: "#E24B4A" };

// ── Mock data ─────────────────────────────────────────────────────────────────
const MOCK_ALACAK = [
  { key:"kasalar",          label:"Kasalar",           group:"nakit",  total_tl:281474.28,    yerel_tl:281474.28,    usd:9694.30, eur:571.93,
    details:[{ad:"Muhasebe (TL)",doviz:"TL",bakiye:154057.24},{ad:"Muhasebe USD Kasası",doviz:"USD",bakiye:6589.3}] },
  { key:"bankalar",         label:"Bankalar",          group:"nakit",  total_tl:17989047,     yerel_tl:17989047,     usd:759.53, eur:6780,
    details:[{ad:"Akbank",alt:"Kod: 01",bakiye:260170.93},{ad:"Finansbank",alt:"Kod: 02",bakiye:3640666.22}] },
  { key:"bekleyenKK", label:"Bekleyen KK Bloke", group:"alacak", total_tl:249545294.49, yerel_tl:249545294.49, usd:null, eur:null,
    details:[
      {ad:"AKBANK",        alt:"01", bakiye:16515269.63},
      {ad:"FİNANSBANK",   alt:"02", bakiye:22969665.69},
      {ad:"GARANTİ",       alt:"03", bakiye:60279688.82},
      {ad:"İŞBANKASI",    alt:"04", bakiye:46359336.10},
      {ad:"YAPIKREDI",     alt:"05", bakiye:41065727.04},
      {ad:"ZİRAAT BANKASI",alt:"06", bakiye:73713931.01},
      {ad:"HALKBANKASI",   alt:"07", bakiye:50136242.72},
      {ad:"PAY TR",        alt:"99", bakiye:47349.25},
    ],
    kkAylik:[
      {key:"2025-11", label:"Kasım 2025",   tutar:400.00,        adet:1},
      {key:"2025-12", label:"Aralık 2025",  tutar:3.00,          adet:1},
      {key:"2026-01", label:"Ocak 2026",    tutar:2.00,          adet:1},
      {key:"2026-02", label:"Şubat 2026",   tutar:1596.77,       adet:3},
      {key:"2026-03", label:"Mart 2026",    tutar:359.42,        adet:2},
      {key:"2026-04", label:"Nisan 2026",   tutar:606644.01,     adet:12},
      {key:"2026-05", label:"Mayıs 2026",   tutar:17876182.03,   adet:45},
      {key:"2026-06", label:"Haziran 2026", tutar:51216782.90,   adet:89},
      {key:"2026-07", label:"Temmuz 2026",  tutar:50722507.51,   adet:78},
      {key:"2026-08", label:"Ağustos 2026", tutar:43201190.78,   adet:65},
      {key:"2026-09", label:"Eylül 2026",   tutar:34681558.69,   adet:54},
      {key:"2026-10", label:"Ekim 2026",    tutar:30909695.01,   adet:48},
    ],
  },
  { key:"musteriCekleri",   label:"Müşteri Çekleri",    group:"alacak", total_tl:74449525,     yerel_tl:74449525,     usd:null, eur:null,
    details:[
      {ad:"Topuzoğlu Zirai İlaç",   alt:"Seri: 7814051", bakiye:946000,  vade:"30.04.2026", valor:"04.05.2026", tur:"ÇEK"},
      {ad:"Kardeşler Tarımcılık",   alt:"Seri: 0017621", bakiye:535000,  vade:"30.04.2026", valor:"04.05.2026", tur:"ÇEK"},
      {ad:"İkizler Tarım Mak.",      alt:"Seri: 0256171", bakiye:250000,  vade:"31.05.2026", valor:"02.06.2026", tur:"ÇEK"},
    ] },
  { key:"musteriSenetleri", label:"Müşteri Senetleri", group:"alacak", total_tl:18799800,     yerel_tl:18799800,     usd:null, eur:null,
    details:[
      {ad:"Senet #30052234", alt:"Seri: 30052234", bakiye:85000,  vade:"15.05.2026", valor:"19.05.2026", tur:"SENET"},
      {ad:"Senet #30052241", alt:"Seri: 30052241", bakiye:212800, vade:"20.05.2026", valor:"22.05.2026", tur:"SENET"},
    ] },
  { key:"cariAlacaklar",    label:"Cari Alacaklar",     group:"cari",   total_tl:287010902.6,  yerel_tl:287010902.6,  usd:null, eur:null,
    details:[{ad:"Kılınçarslan Tarım Mak.",bakiye:83640}] },
  { key:"odenecekKK",       label:"Ödenecek KK Bloke", group:"odeme",  total_tl:1844587.52,   yerel_tl:1844587.52,   usd:null, eur:null,
    details:[{ad:"Ziraat Bankası KK Bloke",alt:"06",bakiye:1693970.64}] },
];

const MOCK_BORC = [
  { key:"cariBorclar",     label:"Cari Borçlar",       color:"#4A8FD4", total_tl:167788616.97, yerel_tl:167788616.97, usd:null, eur:null,
    details:[
      {ad:"Bolat Makina San. ve Tic. A.Ş.",  alt:"320.90.10.19",   bakiye:32214717.06},
      {ad:"Hakkı Oral Makina San. ve Tic.",  alt:"320.55.0005",     bakiye:7161299.94},
      {ad:"HSM Metalurji Metal San.",         alt:"320.42.0108",     bakiye:3157702.31},
      {ad:"Kokil Metal San. ve Tic. Ltd.",   alt:"320.35.0048",     bakiye:2375025.71},
      {ad:"Şen Zirai Aletler İml. Ltd.",     alt:"120.04.67.0015", bakiye:11529398.24},
      {ad:"Dervişoğlu Tarım Aletleri",       alt:"120.06.52.0045", bakiye:8722899.77},
      {ad:"Yaşar Andaç",                     alt:"120.06.52.0009", bakiye:5533388.97},
      {ad:"Halit Beybolat Şahsi Hesap",      alt:"131.006",         bakiye:3761945.30},
    ]},
  { key:"odenecekCek",    label:"Ödenecek Çekler",    color:"#E24B4A", total_tl:11649030.05,  yerel_tl:11649030.05,  usd:null, eur:null,
    details:[
      {ad:"Tedarikçi A Ltd. Şti.", alt:"Seri: CEK001", bakiye:946000,  tur:"ÇEK", vade:"30.05.2026", valor:"02.06.2026"},
      {ad:"Tedarikçi B A.Ş.",      alt:"Seri: CEK002", bakiye:2300000, tur:"ÇEK", vade:"15.06.2026", valor:"16.06.2026"},
      {ad:"Tedarikçi C",           alt:"Seri: CEK003", bakiye:500000,  tur:"ÇEK", vade:"30.06.2026", valor:"01.07.2026"},
      {ad:"Tedarikçi D Tarım",     alt:"Seri: CEK004", bakiye:1200000, tur:"ÇEK", vade:"10.07.2026", valor:"13.07.2026"},
    ]},
  { key:"odenecekSenet",  label:"Ödenecek Senetler",  color:"#D4A843", total_tl:4200000,      yerel_tl:4200000,      usd:null, eur:null,
    details:[
      {ad:"Tedarikçi E Mak.", alt:"Seri: SNT001", bakiye:1800000, tur:"SENET", vade:"20.05.2026", valor:"22.05.2026"},
      {ad:"Tedarikçi F İnş.", alt:"Seri: SNT002", bakiye:2400000, tur:"SENET", vade:"01.06.2026", valor:"03.06.2026"},
    ]},
  { key:"odenecekKKBorc", label:"Ödenecek KK Bloke",  color:"#C84FA0", total_tl:5527706.14,   yerel_tl:5527706.14,   usd:null, eur:null,
    details:[
      {ad:"Finansbank KK", alt:"02", bakiye:85566.88},
      {ad:"Ziraat KK",     alt:"06", bakiye:1693970.64},
    ]},
];

const MOCK_NAKIT = {
  alarms: [
    { tur:"ÇEK",   borclu:"Topuzoğlu Zirai İlaç Ltd.", seri:"7814051", tutar:946000, vade:"30.04.2026", vadeISO:"2026-04-30" },
    { tur:"SENET", borclu:"Kardeşler Tarımcılık",       seri:"0017621", tutar:535000, vade:"30.04.2026", vadeISO:"2026-04-30" },
    { tur:"ÇEK",   borclu:"İkizler Tarım Mak.",          seri:"0256171", tutar:250000, vade:"01.05.2026", vadeISO:"2026-05-01" },
  ],
  kkDetayList: [
    { banka:"Finansbank",    hesap:"2025-01", tutar:85566.88,   vade:"01.06.2026", durum:"HAZİRAN-2026" },
    { banka:"Ziraat Bankası",hesap:"2025-02", tutar:1693970.64, vade:"15.06.2026", durum:"HAZİRAN-2026" },
    { banka:"Halkbankası",   hesap:"2025-03", tutar:65050.00,   vade:"01.07.2026", durum:"TEMMUZ-2026"  },
  ],
  aylik: {
    cek: [
      { key:"2026-05", label:"Mayıs 2026",   toplam:11494700, adet:31, kesinlesecek:9000000,  operasyonel:2494700 },
      { key:"2026-06", label:"Haziran 2026", toplam:15978468, adet:37, kesinlesecek:14000000, operasyonel:1978468 },
      { key:"2026-07", label:"Temmuz 2026",  toplam:15370000, adet:33, kesinlesecek:13000000, operasyonel:2370000 },
      { key:"2026-08", label:"Ağustos 2026", toplam:3854357,  adet:13, kesinlesecek:3500000,  operasyonel:354357  },
      { key:"2026-09", label:"Eylül 2026",   toplam:13480000, adet:15, kesinlesecek:12000000, operasyonel:1480000 },
    ],
    senet: [
      { key:"2026-05", label:"Mayıs 2026",   toplam:5157800, adet:33, kesinlesecek:4000000, operasyonel:1157800 },
      { key:"2026-06", label:"Haziran 2026", toplam:4683000, adet:11, kesinlesecek:4000000, operasyonel:683000  },
      { key:"2026-07", label:"Temmuz 2026",  toplam:3988000, adet:21, kesinlesecek:3500000, operasyonel:488000  },
      { key:"2026-08", label:"Ağustos 2026", toplam:1809000, adet:11, kesinlesecek:1500000, operasyonel:309000  },
      { key:"2026-09", label:"Eylül 2026",   toplam:1427000, adet:10, kesinlesecek:1200000, operasyonel:227000  },
    ],
    kk: [
      { key:"2026-06", label:"Haziran 2026", toplam:1779537.52, adet:2 },
      { key:"2026-07", label:"Temmuz 2026",  toplam:65050.00,   adet:1 },
    ],
  },
  haftalik: {
    cek: [
      { key:"2026-05-04", label:"Mayıs 1. Hafta",    bas:"4.05.2026",  bit:"10.05.2026", toplam:0,        adet:0,  kesinlesecek:0,        operasyonel:0       },
      { key:"2026-05-11", label:"Mayıs 2. Hafta",    bas:"11.05.2026", bit:"17.05.2026", toplam:148000,   adet:1,  kesinlesecek:148000,   operasyonel:0       },
      { key:"2026-05-18", label:"Mayıs 3. Hafta",    bas:"18.05.2026", bit:"24.05.2026", toplam:154000,   adet:1,  kesinlesecek:0,        operasyonel:154000  },
      { key:"2026-05-25", label:"Mayıs 4. Hafta",    bas:"25.05.2026", bit:"31.05.2026", toplam:1148000,  adet:4,  kesinlesecek:1000000,  operasyonel:148000  },
      { key:"2026-06-01", label:"Haziran 1. Hafta",  bas:"1.06.2026",  bit:"7.06.2026",  toplam:13211468, adet:30, kesinlesecek:12000000, operasyonel:1211468 },
      { key:"2026-06-08", label:"Haziran 2. Hafta",  bas:"8.06.2026",  bit:"14.06.2026", toplam:350000,   adet:1,  kesinlesecek:350000,   operasyonel:0       },
      { key:"2026-06-15", label:"Haziran 3. Hafta",  bas:"15.06.2026", bit:"21.06.2026", toplam:269000,   adet:2,  kesinlesecek:269000,   operasyonel:0       },
      { key:"2026-06-22", label:"Haziran 4. Hafta",  bas:"22.06.2026", bit:"28.06.2026", toplam:1098000,  adet:3,  kesinlesecek:1000000,  operasyonel:98000   },
      { key:"2026-06-29", label:"Haziran 5. Hafta",  bas:"29.06.2026", bit:"5.07.2026",  toplam:10786000, adet:24, kesinlesecek:10000000, operasyonel:786000  },
      { key:"2026-07-13", label:"Temmuz 2. Hafta",   bas:"13.07.2026", bit:"19.07.2026", toplam:154000,   adet:1,  kesinlesecek:154000,   operasyonel:0       },
      { key:"2026-07-27", label:"Temmuz 4. Hafta",   bas:"27.07.2026", bit:"2.08.2026",  toplam:5780000,  adet:10, kesinlesecek:5000000,  operasyonel:780000  },
      { key:"2026-08-03", label:"Ağustos 1. Hafta",  bas:"3.08.2026",  bit:"9.08.2026",  toplam:2600357,  adet:10, kesinlesecek:2500000,  operasyonel:100357  },
    ],
    senet: [
      { key:"2026-05-04", label:"Mayıs 1. Hafta",    bas:"4.05.2026",  bit:"10.05.2026", toplam:4430000,  adet:5,  kesinlesecek:4000000,  operasyonel:430000  },
      { key:"2026-05-11", label:"Mayıs 2. Hafta",    bas:"11.05.2026", bit:"17.05.2026", toplam:0,        adet:0,  kesinlesecek:0,        operasyonel:0       },
      { key:"2026-05-18", label:"Mayıs 3. Hafta",    bas:"18.05.2026", bit:"24.05.2026", toplam:212800,   adet:2,  kesinlesecek:0,        operasyonel:212800  },
      { key:"2026-05-25", label:"Mayıs 4. Hafta",    bas:"25.05.2026", bit:"31.05.2026", toplam:515000,   adet:4,  kesinlesecek:515000,   operasyonel:0       },
      { key:"2026-06-01", label:"Haziran 1. Hafta",  bas:"1.06.2026",  bit:"7.06.2026",  toplam:4408000,  adet:8,  kesinlesecek:4000000,  operasyonel:408000  },
      { key:"2026-06-08", label:"Haziran 2. Hafta",  bas:"8.06.2026",  bit:"14.06.2026", toplam:0,        adet:0,  kesinlesecek:0,        operasyonel:0       },
      { key:"2026-06-15", label:"Haziran 3. Hafta",  bas:"15.06.2026", bit:"21.06.2026", toplam:0,        adet:0,  kesinlesecek:0,        operasyonel:0       },
      { key:"2026-06-22", label:"Haziran 4. Hafta",  bas:"22.06.2026", bit:"28.06.2026", toplam:75000,    adet:1,  kesinlesecek:75000,    operasyonel:0       },
      { key:"2026-06-29", label:"Haziran 5. Hafta",  bas:"29.06.2026", bit:"5.07.2026",  toplam:3943000,  adet:6,  kesinlesecek:3500000,  operasyonel:443000  },
      { key:"2026-07-13", label:"Temmuz 2. Hafta",   bas:"13.07.2026", bit:"19.07.2026", toplam:0,        adet:0,  kesinlesecek:0,        operasyonel:0       },
      { key:"2026-07-27", label:"Temmuz 4. Hafta",   bas:"27.07.2026", bit:"2.08.2026",  toplam:350000,   adet:2,  kesinlesecek:350000,   operasyonel:0       },
      { key:"2026-08-03", label:"Ağustos 1. Hafta",  bas:"3.08.2026",  bit:"9.08.2026",  toplam:1889000,  adet:5,  kesinlesecek:1500000,  operasyonel:389000  },
    ],
    kk: [
      { key:"2026-06-01", label:"Haziran 1. Hafta",  bas:"1.06.2026",  bit:"7.06.2026",  toplam:85566.88,   adet:1 },
      { key:"2026-06-15", label:"Haziran 3. Hafta",  bas:"15.06.2026", bit:"21.06.2026", toplam:1693970.64, adet:1 },
      { key:"2026-06-29", label:"Haziran 5. Hafta",  bas:"29.06.2026", bit:"5.07.2026",  toplam:65050.00,   adet:1 },
    ],
  },
};

// ── Merge helper: union of cek+senet by key, sorted ──────────────────────────
function mergePeriods(rawCek, rawSenet, labelKey) {
  const safeCek = rawCek || [];
  const safeSenet = rawSenet || [];
  
  const keySet = new Map();
  [...safeCek, ...safeSenet].forEach(r => {
    if (r && r.key != null) keySet.set(r.key, r);
  });
  const sortedKeys = [...keySet.keys()].sort();

  const cekMap   = Object.fromEntries(safeCek.map(r => [r.key, r]));
  const senetMap = Object.fromEntries(safeSenet.map(r => [r.key, r]));

  const empty = (ref) => ({
    key: ref.key, label: ref.label, bas: ref.bas, bit: ref.bit,
    ay: ref.ay, hafta: ref.hafta,
    toplam: 0, adet: 0, kesinlesecek: 0, operasyonel: 0,
  });

  const cek   = sortedKeys.map(k => cekMap[k]   || empty(keySet.get(k)));
  const senet = sortedKeys.map(k => senetMap[k] || empty(keySet.get(k)));
  return { cek, senet };
}

// ── Mock Sezonsal ─────────────────────────────────────────────────────────────
const MOCK_SEZONSAL = {
  aylik: {
    '2025': [
      { etiket:'Ocak',    ay:1,  yil:2025, girisCek:8200000,  girisSenet:2100000, girisToplam:10300000, cikisToplam:4200000,  net:6100000  },
      { etiket:'Şubat',   ay:2,  yil:2025, girisCek:6500000,  girisSenet:1800000, girisToplam:8300000,  cikisToplam:3100000,  net:5200000  },
      { etiket:'Mart',    ay:3,  yil:2025, girisCek:9800000,  girisSenet:2600000, girisToplam:12400000, cikisToplam:5800000,  net:6600000  },
      { etiket:'Nisan',   ay:4,  yil:2025, girisCek:14200000, girisSenet:3900000, girisToplam:18100000, cikisToplam:7200000,  net:10900000 },
      { etiket:'Mayıs',   ay:5,  yil:2025, girisCek:18500000, girisSenet:5100000, girisToplam:23600000, cikisToplam:9800000,  net:13800000 },
      { etiket:'Haziran', ay:6,  yil:2025, girisCek:22100000, girisSenet:6400000, girisToplam:28500000, cikisToplam:11200000, net:17300000 },
      { etiket:'Temmuz',  ay:7,  yil:2025, girisCek:19800000, girisSenet:5800000, girisToplam:25600000, cikisToplam:10100000, net:15500000 },
      { etiket:'Ağustos', ay:8,  yil:2025, girisCek:16200000, girisSenet:4600000, girisToplam:20800000, cikisToplam:8400000,  net:12400000 },
      { etiket:'Eylül',   ay:9,  yil:2025, girisCek:13400000, girisSenet:3800000, girisToplam:17200000, cikisToplam:6900000,  net:10300000 },
      { etiket:'Ekim',    ay:10, yil:2025, girisCek:11200000, girisSenet:3100000, girisToplam:14300000, cikisToplam:5600000,  net:8700000  },
      { etiket:'Kasım',   ay:11, yil:2025, girisCek:9100000,  girisSenet:2500000, girisToplam:11600000, cikisToplam:4500000,  net:7100000  },
      { etiket:'Aralık',  ay:12, yil:2025, girisCek:7800000,  girisSenet:2200000, girisToplam:10000000, cikisToplam:3800000,  net:6200000  },
    ],
    '2026': [
      { etiket:'Ocak',    ay:1,  yil:2026, girisCek:9100000,  girisSenet:2400000, girisToplam:11500000, cikisToplam:4800000,  net:6700000  },
      { etiket:'Şubat',   ay:2,  yil:2026, girisCek:7200000,  girisSenet:2000000, girisToplam:9200000,  cikisToplam:3500000,  net:5700000  },
      { etiket:'Mart',    ay:3,  yil:2026, girisCek:10800000, girisSenet:3000000, girisToplam:13800000, cikisToplam:6200000,  net:7600000  },
      { etiket:'Nisan',   ay:4,  yil:2026, girisCek:15800000, girisSenet:4300000, girisToplam:20100000, cikisToplam:8100000,  net:12000000 },
      { etiket:'Mayıs',   ay:5,  yil:2026, girisCek:11494700, girisSenet:5157800, girisToplam:16652500, cikisToplam:11649030, net:5003470  },
      { etiket:'Haziran', ay:6,  yil:2026, girisCek:15978468, girisSenet:4683000, girisToplam:20661468, cikisToplam:0,        net:20661468 },
      { etiket:'Temmuz',  ay:7,  yil:2026, girisCek:15370000, girisSenet:3988000, girisToplam:19358000, cikisToplam:0,        net:19358000 },
      { etiket:'Ağustos', ay:8,  yil:2026, girisCek:3854357,  girisSenet:1809000, girisToplam:5663357,  cikisToplam:0,        net:5663357  },
      { etiket:'Eylül',   ay:9,  yil:2026, girisCek:13480000, girisSenet:1427000, girisToplam:14907000, cikisToplam:0,        net:14907000 },
      { etiket:'Ekim',    ay:10, yil:2026, girisCek:6380000,  girisSenet:985000,  girisToplam:7365000,  cikisToplam:0,        net:7365000  },
      { etiket:'Kasım',   ay:11, yil:2026, girisCek:2330000,  girisSenet:280000,  girisToplam:2610000,  cikisToplam:0,        net:2610000  },
      { etiket:'Aralık',  ay:12, yil:2026, girisCek:3700000,  girisSenet:280000,  girisToplam:3980000,  cikisToplam:0,        net:3980000  },
    ],
  },
  ceyreklik: {
    '2025': [
      { etiket:'Q1 (Oca-Mar)', ceyrek:1, yil:2025, girisCek:24500000, girisSenet:6500000, girisToplam:31000000, cikisToplam:13100000, net:17900000 },
      { etiket:'Q2 (Nis-Haz)', ceyrek:2, yil:2025, girisCek:54800000, girisSenet:15400000,girisToplam:70200000, cikisToplam:28200000, net:42000000 },
      { etiket:'Q3 (Tem-Eyl)', ceyrek:3, yil:2025, girisCek:49400000, girisSenet:14200000,girisToplam:63600000, cikisToplam:25400000, net:38200000 },
      { etiket:'Q4 (Eki-Ara)', ceyrek:4, yil:2025, girisCek:28100000, girisSenet:7800000, girisToplam:35900000, cikisToplam:13900000, net:22000000 },
    ],
    '2026': [
      { etiket:'Q1 (Oca-Mar)', ceyrek:1, yil:2026, girisCek:27100000, girisSenet:7400000, girisToplam:34500000, cikisToplam:14500000, net:20000000 },
      { etiket:'Q2 (Nis-Haz)', ceyrek:2, yil:2026, girisCek:43232968, girisSenet:14843800,girisToplam:58076768, cikisToplam:19750030, net:38326738 },
      { etiket:'Q3 (Tem-Eyl)', ceyrek:3, yil:2026, girisCek:23704357, girisSenet:7224000, girisToplam:30928357, cikisToplam:0,        net:30928357 },
      { etiket:'Q4 (Eki-Ara)', ceyrek:4, yil:2026, girisCek:12410000, girisSenet:1545000, girisToplam:13955000, cikisToplam:0,        net:13955000 },
    ],
  },
};


// ── Bar chart ─────────────────────────────────────────────────────────────────
function BarChart({ cek, senet, kk, labelKey, seri = "hepsi" }) {
  const [hovered, setHovered] = useState(null);

  const safeCek   = cek   || [];
  const safeSenet = senet || [];

  const labels = safeCek.map(r => ({ key: r.key, label: r[labelKey] || r.label || r.key }));
  const n      = Math.max(labels.length, 1);

  const maxVal = Math.max(
    ...safeCek.map((r, i)   => (r.toplam || 0) + (safeSenet[i]?.toplam || 0)),
    1
  );

  const W = 680, H = 260, PAD = { top:20, right:16, bottom:80, left:64 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top  - PAD.bottom;
  const groupW = chartW / n;
  const barW   = Math.min(groupW * 0.32, 24);
  const gap    = 4;

  const yPos  = (v) => PAD.top + chartH - Math.max(v, 0) / maxVal * chartH;
  const barHt = (v) => Math.max(v, 0) / maxVal * chartH;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map(p => ({
    v: maxVal * p,
    y: PAD.top + chartH - p * chartH,
  }));

  const shortLbl = (lbl) =>
    String(lbl || '').replace(' 2026','').replace(' 2027'," \'27").replace('. Hafta','.H');

  if (labels.length === 0) return null;

  return (
    <div>
      {/* Legend */}
      <div style={{ display:'flex', gap:16, marginBottom:10, flexWrap:'wrap' }}>
        <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:12 }}>
          <span style={{ width:12, height:12, borderRadius:3, background:'#1D9E75', display:'inline-block' }} />
          <span style={{ color:'var(--text-secondary)', fontWeight:500 }}>Tahsilat (Çek)</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:12 }}>
          <span style={{ width:12, height:12, borderRadius:3, background:'#378ADD', display:'inline-block' }} />
          <span style={{ color:'var(--text-secondary)', fontWeight:500 }}>Tahsilat (Senet)</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:12 }}>
          <span style={{ width:12, height:12, borderRadius:3, background:'#C84FA0', display:'inline-block' }} />
          <span style={{ color:'var(--text-secondary)', fontWeight:500 }}>KK Bloke</span>
        </div>
      </div>

      {/* SVG Chart */}
      <div style={{ overflowX:'auto' }}>
        <svg width={Math.max(W, n * 56)} height={H} style={{ display:'block', minWidth:'100%' }}>
          {/* Grid */}
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={PAD.left} y1={t.y} x2={W - PAD.right} y2={t.y}
                stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
              <text x={PAD.left - 8} y={t.y + 4} textAnchor="end"
                fontSize={10} fill="rgba(255,255,255,0.3)">
                {fmtShort(t.v)}
              </text>
            </g>
          ))}

          {/* Bars */}
          {labels.map(({ label }, i) => {
            const cx    = PAD.left + i * groupW + groupW / 2;
            const cVal  = safeCek[i]?.toplam   || 0;
            const sVal  = safeSenet[i]?.toplam || 0;
            const safeKK = kk || [];
            const kkVal  = safeKK[i]?.toplam  || 0;
            const cKesin = safeCek[i]?.kesinlesecek   || 0;
            const cOper  = safeCek[i]?.operasyonel    || 0;
            const sKesin = safeSenet[i]?.kesinlesecek || 0;
            const sOper  = safeSenet[i]?.operasyonel  || 0;
            const isHov  = hovered === i;

            return (
              <g key={i}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: 'pointer' }}>

                {/* Hover background */}
                {isHov && (
                  <rect x={cx - groupW / 2} y={PAD.top} width={groupW} height={chartH}
                    fill="rgba(255,255,255,0.04)" rx={4} />
                )}

                {/* Çek bar (yeşil) */}
                <rect x={cx - barW - gap / 2} y={yPos(cVal)} width={barW} height={barHt(cVal)}
                  fill={isHov ? '#25c492' : '#1D9E75'} rx={3}
                  style={{ transition:'fill 0.15s' }} />

                {/* Senet bar (mavi) */}
                <rect x={cx + gap / 2} y={yPos(sVal)} width={barW} height={barHt(sVal)}
                  fill={isHov ? '#5aabff' : '#378ADD'} rx={3}
                  style={{ transition:'fill 0.15s' }} />

                {/* KK Bloke bar (mor) */}
                {(seri === 'hepsi' || seri === 'kk') && kkVal > 0 && (
                  <rect x={cx + barW + gap * 1.5} y={yPos(kkVal)} width={barW * 0.8} height={barHt(kkVal)}
                    fill={isHov ? '#e879f9' : '#C84FA0'} rx={3}
                    style={{ transition:'fill 0.15s' }} />
                )}

                {/* X label */}
                <text x={cx} y={H - PAD.bottom + 16} textAnchor="middle"
                  fontSize={9.5} fill={isHov ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.4)'}
                  transform={n > 6 ? `rotate(-35,${cx},${H - PAD.bottom + 16})` : ''}>
                  {shortLbl(label)}
                </text>

                {/* Tooltip */}
                {isHov && (
                  <g>
                    {/* Tooltip box */}
                    <rect x={cx - 90} y={PAD.top + 2} width={180} height={cKesin || cOper || sKesin || sOper ? 108 : 72}
                      fill="#1c2030" rx={8}
                      stroke="rgba(255,255,255,0.12)" strokeWidth={1} />

                    {/* Dönem başlığı */}
                    <text x={cx} y={PAD.top + 18} textAnchor="middle"
                      fontSize={11} fill="rgba(255,255,255,0.6)" fontWeight="600">
                      {shortLbl(label)}
                    </text>

                    {/* Çek */}
                    <text x={cx - 82} y={PAD.top + 36} fontSize={10} fill="#1D9E75" fontWeight="600">
                      {'● Çek: ₺' + fmtShort(cVal)}
                    </text>
                    {(cKesin > 0 || cOper > 0) && (
                      <text x={cx - 82} y={PAD.top + 50} fontSize={9} fill="rgba(255,255,255,0.35)">
                        {'  Kesin: ' + fmtShort(cKesin) + '  |  Oper: ' + fmtShort(cOper)}
                      </text>
                    )}

                    {/* Senet */}
                    <text x={cx - 82} y={PAD.top + (cKesin || cOper ? 66 : 52)} fontSize={10} fill="#378ADD" fontWeight="600">
                      {'● Senet: ₺' + fmtShort(sVal)}
                    </text>
                    {(sKesin > 0 || sOper > 0) && (
                      <text x={cx - 82} y={PAD.top + 80} fontSize={9} fill="rgba(255,255,255,0.35)">
                        {'  Kesin: ' + fmtShort(sKesin) + '  |  Oper: ' + fmtShort(sOper)}
                      </text>
                    )}

                    {/* Toplam */}
                    <line x1={cx-82} y1={PAD.top + (cKesin || sKesin ? 88 : 60)}
                          x2={cx+82} y2={PAD.top + (cKesin || sKesin ? 88 : 60)}
                      stroke="rgba(255,255,255,0.1)" strokeWidth={1} />
                    <text x={cx} y={PAD.top + (cKesin || sKesin ? 102 : 74)}
                      textAnchor="middle" fontSize={11} fill="rgba(255,255,255,0.8)" fontWeight="700">
                      {'Toplam: ₺' + fmtShort(cVal + sVal)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}


// ── Single Nakit Table ────────────────────────────────────────────────────────
function SingleNakitTable({ title, color, data, labelKey, showDate }) {
  const safeData       = data || [];
  const total          = safeData.reduce((s, r) => s + (r.toplam        || 0), 0);
  const totalAdet      = safeData.reduce((s, r) => s + (r.adet          || 0), 0);
  const totalKesin     = safeData.reduce((s, r) => s + (r.kesinlesecek  || 0), 0);
  const totalOper      = safeData.reduce((s, r) => s + (r.operasyonel   || 0), 0);

  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 700, color, marginBottom: 8,
        display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, display: "inline-block" }} />
        {title}
      </div>
      <div style={{ overflowX:"auto" }}>
      <table className="tbl" style={{ fontSize:13, minWidth:showDate ? 680 : 520 }}>
        <thead>
          <tr>
            <th style={{ textAlign:"left", minWidth:120 }}>{labelKey === "ay" ? "Ay" : "Hafta"}</th>
            {showDate && <th style={{ minWidth:160 }}>Tarih</th>}
            <th style={{ minWidth:130 }}>Kesinleşecek</th>
            <th style={{ minWidth:120 }}>
              <span title="Portföyde bekleyen çek/senet — bankaya tahsile henüz verilmemiş">
                Operasyonel ℹ
              </span>
            </th>
            <th style={{ minWidth:120 }}>Toplam</th>
            <th style={{ minWidth:60 }}>Adet</th>
          </tr>
        </thead>
        <tbody>
          {safeData.map((r, i) => {
            const lbl = r[labelKey] || r.label || r.key || "";
            const isEmpty = (r.toplam || 0) === 0;
            return (
              <tr key={i} style={{ opacity: isEmpty ? 0.45 : 1 }}>
                <td style={{ textAlign: "left", fontSize: 12, fontWeight: 500 }}>{lbl}</td>
                {showDate && (
                  <td style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    <div>{r.bas && r.bit ? `${r.bas} – ${r.bit}` : "–"}</div>
                  </td>
                )}
                <td style={{ color: "#1D9E75", fontWeight: r.kesinlesecek > 0 ? 600 : 400 }}>
                  {(r.kesinlesecek || 0) > 0 ? fmtTL(r.kesinlesecek) : "—"}
                </td>
                <td style={{ color: "#F59E0B", fontWeight: r.operasyonel > 0 ? 600 : 400 }}>
                  {(r.operasyonel || 0) > 0 ? fmtTL(r.operasyonel) : "—"}
                </td>
                <td style={{ color: isEmpty ? "var(--text-muted)" : color, fontWeight: 700 }}>
                  {isEmpty ? "—" : fmtTL(r.toplam)}
                </td>
                <td style={{ color: (r.adet || 0) > 0 ? "var(--text-secondary)" : "var(--text-muted)" }}>
                  {(r.adet || 0) > 0 ? r.adet : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="total-row">
            <td colSpan={showDate ? 2 : 1} style={{ textAlign: "right", fontSize: 12 }}>Toplam</td>
            <td style={{ color: "#1D9E75" }}>{fmtTL(totalKesin)}</td>
            <td style={{ color: "#F59E0B" }}>{fmtTL(totalOper)}</td>
            <td style={{ color }}>{fmtTL(total)}</td>
            <td>{totalAdet}</td>
          </tr>
        </tfoot>
      </table>
      </div>
    </div>
  );
}


// ── KK Bloke Nakit Tablosu ────────────────────────────────────────────────────
function KKNakitTable({ data, kkDetayList, showDate }) {
  const [expanded, setExpanded] = useState(false);
  const safeData     = data || [];
  const totalToplam  = safeData.reduce((s, r) => s + (r.toplam || 0), 0);
  const totalAdet    = safeData.reduce((s, r) => s + (r.adet   || 0), 0);

  return (
    <div>
      <div style={{ fontSize:13, fontWeight:700, color:"#C84FA0", marginBottom:8,
        display:"flex", alignItems:"center", gap:6, justifyContent:"space-between" }}>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <span style={{ width:8, height:8, borderRadius:"50%", background:"#C84FA0", display:"inline-block" }} />
          KREDİ KARTI BLOKELERI
        </div>
        {kkDetayList.length > 0 && (
          <button onClick={() => setExpanded(!expanded)} style={{
            fontSize:11, padding:"3px 10px", borderRadius:6,
            border:"1px solid rgba(200,79,160,0.4)",
            background: expanded ? "rgba(200,79,160,0.15)" : "transparent",
            color:"#C84FA0", cursor:"pointer", fontWeight:600,
          }}>
            {expanded ? "▲ Detayları Gizle" : "▼ Detayları Göster"} ({kkDetayList.length} kayıt)
          </button>
        )}
      </div>

      {/* Aylık/Haftalık özet tablo */}
      <div style={{ overflowX:"auto" }}>
        <table className="tbl" style={{ fontSize:13, minWidth: showDate ? 520 : 380 }}>
          <thead>
            <tr>
              <th style={{ textAlign:"left" }}>{showDate ? "Hafta" : "Ay"}</th>
              {showDate && <th>Tarih</th>}
              <th>Tutar</th>
              <th style={{ width:60 }}>Adet</th>
            </tr>
          </thead>
          <tbody>
            {safeData.map((r, i) => (
              <tr key={i} style={{ opacity: (r.toplam||0) === 0 ? 0.4 : 1 }}>
                <td style={{ textAlign:"left", fontWeight:500, fontSize:12 }}>{r.label}</td>
                {showDate && (
                  <td style={{ fontSize:11, color:"var(--text-muted)" }}>
                    {r.bas && r.bit ? `${r.bas} – ${r.bit}` : "–"}
                  </td>
                )}
                <td style={{ color: (r.toplam||0) > 0 ? "#C84FA0" : "var(--text-muted)", fontWeight:700 }}>
                  {(r.toplam||0) > 0 ? fmtTL(r.toplam) : "—"}
                </td>
                <td style={{ color:"var(--text-secondary)" }}>
                  {(r.adet||0) > 0 ? r.adet : "—"}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="total-row">
              <td colSpan={showDate ? 2 : 1} style={{ textAlign:"right", fontSize:12 }}>Toplam</td>
              <td style={{ color:"#C84FA0" }}>{fmtTL(totalToplam)}</td>
              <td>{totalAdet}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Detay listesi — banka bazında */}
      {expanded && kkDetayList.length > 0 && (
        <div style={{ marginTop:12, border:"1px solid rgba(200,79,160,0.2)", borderRadius:10, overflow:"hidden" }}>
          <table className="tbl" style={{ fontSize:12 }}>
            <thead>
              <tr>
                <th style={{ textAlign:"left" }}>Banka</th>
                <th style={{ textAlign:"left" }}>Dönem</th>
                <th>Vade</th>
                <th>Kalan Tutar</th>
              </tr>
            </thead>
            <tbody>
              {kkDetayList.map((d, i) => (
                <tr key={i}>
                  <td style={{ textAlign:"left", fontWeight:500 }}>{d.banka}</td>
                  <td style={{ textAlign:"left", color:"var(--text-secondary)", fontSize:12 }}>
                    {d.durum || d.hesap || "—"}
                  </td>
                  <td style={{ color:"var(--text-secondary)" }}>{d.vade}</td>
                  <td style={{ color:"#C84FA0", fontWeight:700 }}>{fmtTL(d.tutar)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="total-row">
                <td colSpan={3} style={{ textAlign:"right", fontSize:12 }}>Toplam</td>
                <td style={{ color:"#C84FA0" }}>{fmtTL(kkDetayList.reduce((s,d)=>s+(d.tutar||0),0))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Alarm Paneli ──────────────────────────────────────────────────────────────
// Alarms dizisinin boş gelebilme durumuna karşı emniyet alındı
function AlarmPanel({ alarms }) {
  const safeAlarms = alarms || [];
  if (safeAlarms.length === 0) return null;
  return (
    <div style={{
      background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.35)",
      borderRadius: 12, padding: "14px 18px", marginBottom: 20,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span style={{ fontSize: 18 }}>⚠️</span>
        <span style={{ fontWeight: 700, fontSize: 14, color: "#EF4444" }}>
          Portföyde Bekleyen — Acil Teslimat Gerekiyor!
        </span>
        <span style={{ marginLeft: "auto", fontSize: 12, background: "rgba(239,68,68,0.15)",
          color: "#EF4444", padding: "2px 10px", borderRadius: 999, fontWeight: 700 }}>
          {safeAlarms.length} ADET
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {safeAlarms.map((a, i) => (
          <div key={i} style={{
            display: "flex", alignItems: "center", justifySides: "space-between",
            background: "rgba(239,68,68,0.06)", borderRadius: 8,
            padding: "9px 14px", gap: 12, flexWrap: "wrap",
            justifyContent: "space-between"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <span style={{
                fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 4,
                background: a.tur === "ÇEK" ? "rgba(29,158,117,0.2)" : "rgba(55,138,221,0.2)",
                color:      a.tur === "ÇEK" ? "#1D9E75" : "#378ADD", flexShrink: 0,
              }}>{a.tur}</span>
              <span style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500,
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {a.borclu}
              </span>
              <span style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                Seri: {a.seri}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16, flexShrink: 0 }}>
              <span style={{ fontSize: 12, color: "#EF4444", fontWeight: 600 }}>Vade: {a.vade}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)",
                fontVariantNumeric: "tabular-nums" }}>
                ₺ {fmtTL(a.tutar)}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10, fontSize: 11, color: "rgba(239,68,68,0.7)", fontStyle: "italic" }}>
        Bu çek/senetler portföyde bekliyor. Vadesine ≤2 iş günü kaldı — bankaya tahsil teslimi yapılmamış olabilir.
      </div>
    </div>
  );
}

// ── Nakit Akışı Sekmesi ───────────────────────────────────────────────────────
function NakitAkisi({ data, loading }) {
  const [view, setView] = useState("aylik");
  // 🟢 DÜZELTME: Çökmeye sebep olan eksik 'seri' state tanımı buraya eklendi.
  const [seri, setSeri] = useState("hepsi"); 

  if (loading) return (
    <div style={{ padding: "40px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 14 }}>
      Yükleniyor…
    </div>
  );

  const alarms      = data?.alarms         || [];
  const rawCek      = view === "aylik" ? (data?.aylik?.cek     || []) : (data?.haftalik?.cek     || []);
  const rawSenet    = view === "aylik" ? (data?.aylik?.senet   || []) : (data?.haftalik?.senet   || []);
  const labelKey    = "label"; 
  const showDate    = view === "haftalik";

  // Align periods
  const { cek, senet } = mergePeriods(rawCek, rawSenet, labelKey);
  const kk = (view === "aylik" ? (data?.aylik?.kk || []) : (data?.haftalik?.kk || []));

  const cekToplam   = cek.reduce((s, r) => s + (r.toplam || 0), 0);
  const senetToplam = senet.reduce((s, r) => s + (r.toplam || 0), 0);
  const kkToplam    = kk.reduce((s, r)  => s + (r.toplam || 0), 0);
  const kesinToplam = [...cek, ...senet].reduce((s, r) => s + (r.kesinlesecek || 0), 0);
  const operToplam  = [...cek, ...senet].reduce((s, r) => s + (r.operasyonel  || 0), 0);

  return (
    <div>
      {/* Sub-tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        {[{ k: "aylik", label: "Aylık" }, { k: "haftalik", label: "Haftalık" }].map(t => (
          <button key={t.k} onClick={() => setView(t.k)} style={{
            padding: "7px 18px", borderRadius: 8, border: "1px solid var(--border)",
            background: view === t.k ? "var(--accent)" : "var(--bg-card)",
            color: view === t.k ? "#fff" : "var(--text-secondary)",
            fontWeight: 600, fontSize: 13, cursor: "pointer", transition: "all 0.15s",
          }}>{t.label}</button>
        ))}
      </div>

      <AlarmPanel alarms={alarms} />

      {/* Legend */}
      <div style={{ display: "flex", gap: 20, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: "#1D9E75", flexShrink: 0 }} />
          <span style={{ color: "var(--text-secondary)" }}>Kesinleşecek Giriş</span>
          <span style={{ color: "var(--text-muted)", fontSize: 11 }}>(Tahsilde — vade+1 iş günü)</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: "#F59E0B", flexShrink: 0 }} />
          <span style={{ color: "var(--text-secondary)" }}>Operasyonel Giriş</span>
          <span style={{ color: "var(--text-muted)", fontSize: 11 }}>(Portföyde — banka teslimi bekleniyor)</span>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(155px,1fr))", gap: 10, marginBottom: 20 }}>
        <div className="summary-card">
          <div className="summary-label">Çek Toplamı</div>
          <div className="summary-value" style={{ color: "#1D9E75" }}>₺ {fmtShort(cekToplam)}</div>
          <div className="summary-sub">{cek.reduce((s,r)=>s+(r.adet||0),0)} adet</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">Senet Toplamı</div>
          <div className="summary-value" style={{ color: "#378ADD" }}>₺ {fmtShort(senetToplam)}</div>
          <div className="summary-sub">{senet.reduce((s,r)=>s+(r.adet||0),0)} adet</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">Kesinleşecek</div>
          <div className="summary-value" style={{ color: "#1D9E75" }}>₺ {fmtShort(kesinToplam)}</div>
          <div className="summary-sub">Tahsilde (vade+1 iş günü)</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">Operasyonel</div>
          <div className="summary-value" style={{ color: "#F59E0B" }}>₺ {fmtShort(operToplam)}</div>
          <div className="summary-sub">Portföyde</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">KK Bloke</div>
          <div className="summary-value" style={{ color:"#C84FA0" }}>₺ {fmtShort(kkToplam)}</div>
          <div className="summary-sub">{kk.reduce((s,r)=>s+(r.adet||0),0)} adet</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">Genel Toplam</div>
          <div className="summary-value">₺ {fmtShort(cekToplam + senetToplam + kkToplam)}</div>
          <div className="summary-sub">Çek + Senet + KK</div>
        </div>
      </div>

      {/* Chart */}
      <div className="table-card" style={{ padding: 20, marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 12,
          display: "flex", alignItems: "center", gap: 16 }}>
          <span>Nakit Akışı Grafiği</span>
          <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
            {['hepsi', 'kk'].map(type => (
              <button key={type} onClick={() => setSeri(type)} style={{
                padding: '3px 8px', borderRadius: 4, fontSize: 11, cursor: 'pointer',
                background: seri === type ? 'var(--accent)' : 'transparent',
                color: seri === type ? '#fff' : 'var(--text-muted)',
                border: '1px solid var(--border)'
              }}>{type === 'hepsi' ? 'Tümü' : 'Sadece KK'}</button>
            ))}
          </div>
        </div>
        <BarChart cek={cek} senet={senet} kk={kk} labelKey="label" seri={seri} />
      </div>

      {/* Tables — her biri tam genişlikte, alt alta */}
      <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
        <div className="table-card" style={{ padding:20 }}>
          <SingleNakitTable title="TAHSİLE VERİLEN ÇEK"   color="#1D9E75" data={cek}   labelKey="label" showDate={showDate} />
        </div>
        <div className="table-card" style={{ padding:20 }}>
          <SingleNakitTable title="TAHSİLE VERİLEN SENET" color="#378ADD" data={senet} labelKey="label" showDate={showDate} />
        </div>
        {(kk?.length > 0) && (
          <div className="table-card" style={{ padding:20 }}>
            <KKNakitTable data={kk} kkDetayList={data?.kkDetayList || []} showDate={showDate} />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Donut Chart ───────────────────────────────────────────────────────────────
function DonutChart({ slices, size = 200, thickness = 46 }) {
  const [hovered, setHovered] = useState(null);
  const r     = (size - thickness) / 2;
  const cx    = size / 2, cy = size / 2;
  const circ  = 2 * Math.PI * r;
  const total = slices.reduce((s, d) => s + (d.value || 0), 0);
  let cumPct  = 0;
  const arcs  = slices.map(s => {
    const pct  = total > 0 ? (s.value || 0) / total : 0;
    const dash = pct * circ, gap = circ - dash;
    const rotate = -90 + cumPct * 360;
    cumPct += pct;
    return { ...s, dash, gap, rotate, pct };
  });
  const hov = hovered != null ? arcs[hovered] : null;
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ display: "block" }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={thickness} />
        {arcs.map((a, i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="none"
            stroke={a.color} strokeWidth={hovered === i ? thickness + 8 : thickness}
            strokeDasharray={`${a.dash} ${a.gap}`}
            transform={`rotate(${a.rotate} ${cx} ${cy})`}
            style={{ transition: "stroke-width 0.15s ease", cursor: "pointer" }}
            onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} />
        ))}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
        {hov ? (
          <>
            <div style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "center", maxWidth: 85, lineHeight: 1.3 }}>{hov.label}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: hov.color, marginTop: 4 }}>{(hov.pct * 100).toFixed(1)}%</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>₺ {fmtShort(hov.value)}</div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Toplam</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: "var(--text-primary)", marginTop: 4 }}>₺ {fmtShort(total)}</div>
          </>
        )}
      </div>
    </div>
  );
}

function Legend({ slices, total }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, justifyContent: "center", flex: 1, minWidth: 0 }}>
      {slices.map((s, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500,
              whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.label}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
              {total > 0 ? ((s.value / total) * 100).toFixed(1) : "0.0"}% · ₺ {fmtShort(s.value)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}


// ── KK Bloke Detay Paneli ─────────────────────────────────────────────────────
function KKBlokePaneli({ row, onClose }) {
  const [mod, setMod] = useState(null); // null=seçim ekranı, 'ay', 'banka'

  if (!row) return null;

  const aylik   = row.kkAylik  || [];
  const bankalar = row.details || [];
  const fmtPara = (v) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits:2, maximumFractionDigits:2 }).format(v || 0);

  const toplamAy    = aylik.reduce((s, r)    => s + (r.tutar  || 0), 0);
  const toplamBanka = bankalar.reduce((s, r) => s + Math.abs(r.bakiye || 0), 0);

  return (
    <div style={{ position:'fixed', inset:0, zIndex:1000, background:'rgba(0,0,0,0.6)',
      display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}
      onClick={onClose}>
      <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)',
        borderRadius:16, width:'100%', maxWidth:660, maxHeight:'88vh',
        overflow:'hidden', display:'flex', flexDirection:'column' }}
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between',
          padding:'16px 20px', borderBottom:'1px solid var(--border)', flexShrink:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            {mod && (
              <button onClick={() => setMod(null)} style={{ background:'none', border:'none',
                cursor:'pointer', color:'var(--text-muted)', fontSize:18, lineHeight:1,
                padding:'0 4px', marginRight:2 }}>←</button>
            )}
            <span style={{ width:10, height:10, borderRadius:'50%', background:'#378ADD', flexShrink:0 }} />
            <span style={{ fontWeight:700, fontSize:15, color:'var(--text-primary)' }}>
              {mod === 'ay' ? 'Bekleyen KK Bloke — Yıl/Ay Bazında'
               : mod === 'banka' ? 'Bekleyen KK Bloke — Banka Bazında'
               : 'Bekleyen KK Bloke'}
            </span>
            {!mod && (
              <span style={{ fontSize:12, background:'rgba(255,255,255,0.06)',
                color:'var(--text-secondary)', padding:'2px 10px', borderRadius:999 }}>
                ₺ {fmtPara(row.total_tl)}
              </span>
            )}
          </div>
          <button onClick={onClose} style={{ background:'none', border:'none', cursor:'pointer',
            color:'var(--text-muted)', fontSize:20, lineHeight:1, padding:'0 4px' }}>✕</button>
        </div>

        {/* SEÇİM EKRANI */}
        {!mod && (
          <div style={{ padding:'32px 24px', display:'flex', flexDirection:'column', gap:16 }}>
            <div style={{ fontSize:15, fontWeight:600, color:'var(--text-secondary)',
              marginBottom:8 }}>İnceleme Yöntemi Seçiniz</div>

            {[
              { k:'banka', label:'Banka Bazında',  icon:'🏦',
                sub:`${bankalar.length} banka · ₺ ${fmtPara(toplamBanka)}` },
              { k:'ay',    label:'Yıl/Ay Bazında', icon:'📅',
                sub:`${aylik.length} dönem · ₺ ${fmtPara(toplamAy)}` },
            ].map(opt => (
              <button key={opt.k} onClick={() => setMod(opt.k)} style={{
                display:'flex', alignItems:'center', gap:16,
                padding:'18px 20px', borderRadius:12, cursor:'pointer',
                border:'1px solid var(--border)',
                background:'var(--bg-row)',
                transition:'all 0.15s', textAlign:'left',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor='#378ADD'; e.currentTarget.style.background='rgba(55,138,221,0.06)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor='var(--border)'; e.currentTarget.style.background='var(--bg-row)'; }}>
                <div style={{ width:44, height:44, borderRadius:'50%',
                  background:'rgba(55,138,221,0.12)', display:'flex',
                  alignItems:'center', justifyContent:'center', fontSize:20, flexShrink:0 }}>
                  {opt.icon}
                </div>
                <div>
                  <div style={{ fontSize:15, fontWeight:600, color:'var(--text-primary)' }}>
                    {opt.label}
                  </div>
                  <div style={{ fontSize:12, color:'var(--text-muted)', marginTop:3 }}>
                    {opt.sub}
                  </div>
                </div>
                <div style={{ marginLeft:'auto', color:'var(--text-muted)', fontSize:18 }}>›</div>
              </button>
            ))}
          </div>
        )}

        {/* AY BAZLI */}
        {mod === 'ay' && (
          <div style={{ overflowY:'auto', flex:1 }}>
            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:14 }}>
              <thead>
                <tr style={{ background:'var(--bg-row)', borderBottom:'1px solid var(--border)', position:'sticky', top:0 }}>
                  <th style={{ padding:'11px 20px', textAlign:'left', fontSize:11, fontWeight:700,
                    color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.07em' }}>
                    Yıl / Ay
                  </th>
                  <th style={{ padding:'11px 20px', textAlign:'right', fontSize:11, fontWeight:700,
                    color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.07em' }}>
                    Tutar
                  </th>
                </tr>
              </thead>
              <tbody>
                {aylik.length === 0
                  ? <tr><td colSpan={2} style={{ padding:'32px', textAlign:'center',
                      color:'var(--text-muted)', fontSize:13 }}>Veri bulunamadı</td></tr>
                  : aylik.map((r, i) => (
                    <tr key={i} style={{ borderBottom:'1px solid var(--border-light)' }}
                      onMouseEnter={e => e.currentTarget.style.background='var(--bg-row)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td style={{ padding:'13px 20px', fontWeight:500, color:'var(--text-primary)',
                        fontSize:14 }}>{r.label}</td>
                      <td style={{ padding:'13px 20px', textAlign:'right', fontWeight:700,
                        color:'#378ADD', fontVariantNumeric:'tabular-nums', fontSize:14 }}>
                        {fmtPara(r.tutar)} ₺
                      </td>
                    </tr>
                  ))
                }
              </tbody>
              <tfoot>
                <tr style={{ background:'var(--bg-row)', borderTop:'2px solid var(--border)' }}>
                  <td style={{ padding:'13px 20px', fontWeight:700, color:'var(--text-secondary)',
                    textTransform:'uppercase', fontSize:12, letterSpacing:'0.06em' }}>TOPLAM</td>
                  <td style={{ padding:'13px 20px', textAlign:'right', fontWeight:700,
                    color:'var(--text-primary)', fontVariantNumeric:'tabular-nums', fontSize:15 }}>
                    {fmtPara(toplamAy)} ₺
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* BANKA BAZLI */}
        {mod === 'banka' && (
          <div style={{ overflowY:'auto', flex:1 }}>
            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:14 }}>
              <thead>
                <tr style={{ background:'var(--bg-row)', borderBottom:'1px solid var(--border)', position:'sticky', top:0 }}>
                  <th style={{ padding:'11px 20px', textAlign:'left', fontSize:11, fontWeight:700,
                    color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.07em', width:80 }}>
                    Banka Kodu
                  </th>
                  <th style={{ padding:'11px 20px', textAlign:'left', fontSize:11, fontWeight:700,
                    color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.07em' }}>
                    Banka Tanımı
                  </th>
                  <th style={{ padding:'11px 20px', textAlign:'right', fontSize:11, fontWeight:700,
                    color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.07em' }}>
                    Tutar
                  </th>
                </tr>
              </thead>
              <tbody>
                {bankalar.length === 0
                  ? <tr><td colSpan={3} style={{ padding:'32px', textAlign:'center',
                      color:'var(--text-muted)', fontSize:13 }}>Veri bulunamadı</td></tr>
                  : bankalar.map((d, i) => (
                    <tr key={i} style={{ borderBottom:'1px solid var(--border-light)' }}
                      onMouseEnter={e => e.currentTarget.style.background='var(--bg-row)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td style={{ padding:'13px 20px', color:'var(--text-secondary)',
                        fontWeight:600, fontSize:13 }}>{d.alt}</td>
                      <td style={{ padding:'13px 20px', fontWeight:500,
                        color:'var(--text-primary)', fontSize:14 }}>{d.ad}</td>
                      <td style={{ padding:'13px 20px', textAlign:'right', fontWeight:700,
                        color:'#378ADD', fontVariantNumeric:'tabular-nums', fontSize:14 }}>
                        {fmtPara(Math.abs(d.bakiye || 0))} ₺
                      </td>
                    </tr>
                  ))
                }
              </tbody>
              <tfoot>
                <tr style={{ background:'var(--bg-row)', borderTop:'2px solid var(--border)' }}>
                  <td colSpan={2} style={{ padding:'13px 20px', fontWeight:700,
                    color:'var(--text-secondary)', textTransform:'uppercase',
                    fontSize:12, letterSpacing:'0.06em' }}>TOPLAM</td>
                  <td style={{ padding:'13px 20px', textAlign:'right', fontWeight:700,
                    color:'var(--text-primary)', fontVariantNumeric:'tabular-nums', fontSize:15 }}>
                    {fmtPara(toplamBanka)} ₺
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

      </div>
    </div>
  );
}


// ── Detail Modal ──────────────────────────────────────────────────────────────
function DetailPanel({ row, onClose }) {
  const [search, setSearch] = useState("");
  if (!row) return null;
  const color    = row.color || GROUP_COLORS[row.group] || "#888";
  const q        = search.toLowerCase().trim();
  const filtered = (row.details || []).filter(d =>
    !q ||
    (d.ad  && d.ad.toLowerCase().includes(q)) ||
    (d.alt && d.alt.toLowerCase().includes(q))
  );
  const visibleTotal = filtered.reduce((s, d) => s + Math.abs(d.bakiye || 0), 0);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.55)",
      display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={onClose}>
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)",
        borderRadius: 16, width: "100%", maxWidth: 620, maxHeight: "85vh",
        overflow: "hidden", display: "flex", flexDirection: "column" }}
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "16px 20px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: color, flexShrink: 0 }} />
            <span style={{ fontWeight: 700, fontSize: 15, color: "var(--text-primary)", whiteSpace: "nowrap" }}>{row.label}</span>
            <span style={{ fontSize: 12, background: "rgba(255,255,255,0.06)", color: "var(--text-secondary)",
              padding: "2px 10px", borderRadius: 999, whiteSpace: "nowrap" }}>
              {row.details?.length || 0} kayıt · ₺ {fmtTL(row.total_tl)}
            </span>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer",
            color: "var(--text-muted)", fontSize: 20, lineHeight: 1, padding: "0 4px", flexShrink: 0 }}>✕</button>
        </div>

        {/* Search */}
        <div style={{ padding: "12px 20px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)",
              color: "var(--text-muted)", fontSize: 14, pointerEvents: "none" }}>🔍</span>
            <input autoFocus value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Cari adı veya seri no ara..."
              style={{ width: "100%", padding: "9px 36px",
                background: "var(--bg-row)", border: "1px solid var(--border)",
                borderRadius: 8, color: "var(--text-primary)", fontSize: 13,
                outline: "none", boxSizing: "border-box" }}
              onFocus={e => e.target.style.borderColor = "#1D9E75"}
              onBlur={e  => e.target.style.borderColor = "rgba(255,255,255,0.08)"} />
            {search && (
              <button onClick={() => setSearch("")}
                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
                  background: "none", border: "none", cursor: "pointer",
                  color: "var(--text-muted)", fontSize: 15, lineHeight: 1 }}>✕</button>
            )}
          </div>
          <div style={{ marginTop: 6, fontSize: 11, color: "var(--text-muted)" }}>
            {q ? `${filtered.length} sonuç · Toplam: ₺ ${fmtTL(visibleTotal)}` : `${filtered.length} kayıt`}
          </div>
        </div>

        {/* List */}
        <div style={{ overflowY: "auto", flex: 1 }}>
          {!row.details?.length ? (
            <p style={{ padding: "20px", color: "var(--text-muted)", fontSize: 14, textAlign: "center" }}>
              Detay bilgisi mevcut değil.
            </p>
          ) : filtered.length === 0 ? (
            <p style={{ padding: "24px 20px", color: "var(--text-muted)", fontSize: 13, textAlign: "center" }}>
              Arama sonucu bulunamadı.
            </p>
          ) : (
            filtered.map((d, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "11px 20px",
                borderBottom: i < filtered.length - 1 ? "1px solid var(--border-light)" : "none" }}
                onMouseEnter={e => e.currentTarget.style.background = "var(--bg-row)"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                <div style={{ minWidth: 0, flex: 1, marginRight: 12 }}>
                  <div style={{ fontSize: 14, color: "var(--text-primary)", fontWeight: 500,
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.ad}</div>
                  {(d.alt || d.tur || d.doviz || d.vade) && (
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                      {[d.alt, d.tur, d.doviz].filter(Boolean).join(" · ")}
                      {d.vade && (
                        <span>
                          {" · Vade: "}
                          <span style={{ color:"var(--text-secondary)" }}>{d.vade}</span>
                          {d.valor && d.valor !== d.vade && (
                            <span>
                              {" → Valör: "}
                              <span style={{ color:"#F59E0B", fontWeight:600 }}>{d.valor}</span>
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: "tabular-nums",
                  color: (d.bakiye || 0) < 0 ? "var(--red)" : "var(--text-primary)", flexShrink: 0 }}>
                  {fmtTL(Math.abs(d.bakiye || 0))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {filtered.length > 0 && (
          <div style={{ padding: "12px 20px", borderTop: "1px solid var(--border)", flexShrink: 0,
            display: "flex", justifyContent: "space-between", alignItems: "center",
            background: "var(--bg-row)" }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {q ? "Filtrelenmiş Toplam" : "Genel Toplam"}
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
              ₺ {fmtTL(visibleTotal)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Shared table components ───────────────────────────────────────────────────
function DataTable({ rows, loading, skeletonRows = 6, onRowClick }) {
  return (
    <table className="tbl">
      <thead>
        <tr>
          <th style={{ width: "38%", textAlign: "left" }}>Kalem</th>
          <th>₺ (Toplam)</th>
          <th className="hide-mobile">₺ (Yerel)</th>
          <th className="hide-mobile">$ (İ.D.)</th>
          <th>€ (İ.D.)</th>
        </tr>
      </thead>
      <tbody>
        {loading
          ? Array.from({ length: skeletonRows }).map((_, i) => (
              <tr key={i} style={{ cursor: "default" }}>
                {[60,80,80,60,60].map((w, j) => (
                  <td key={j}><div className="skeleton" style={{ width: `${w}%` }} /></td>
                ))}
              </tr>
            ))
          : rows.map(row => (
              <tr key={row.key} onClick={() => row.details?.length > 0 && onRowClick(row)}>
                <td>
                  <div className="row-label-cell">
                    <span className="dot" style={{ background: row.color || GROUP_COLORS[row.group] || "#888" }} />
                    <div>
                      <div className="row-name">{row.label}</div>
                      {row.details?.length > 0 && (
                        <div className="detail-hint">{row.details.length} kalem · detay için tıklayın</div>
                      )}
                    </div>
                  </div>
                </td>
                <td><span className="val-primary">{fmtTL(row.total_tl)}</span></td>
                <td className="hide-mobile"><span className="val-secondary">{fmtTL(row.yerel_tl)}</span></td>
                <td className="hide-mobile">
                  {row.usd != null ? <span className="val-secondary">{fmtTL(row.usd)}</span> : <span className="val-null">—</span>}
                </td>
                <td>
                  {row.eur != null ? <span className="val-secondary">{fmtTL(row.eur)}</span> : <span className="val-null">—</span>}
                </td>
              </tr>
            ))}
      </tbody>
    </table>
  );
}

// Toplam satırında güvenli toplama mekanizması uygulandı
function TotalRow({ rows }) {
  const safeRows = rows || [];
  const t = safeRows.reduce((a, r) => ({
    tl: a.tl + (r.total_tl||0), yerel: a.yerel + (r.yerel_tl||0),
    usd: a.usd + (r.usd||0), eur: a.eur + (r.eur||0),
  }), { tl:0, yerel:0, usd:0, eur:0 });
  return (
    <tr className="total-row">
      <td>Toplam</td>
      <td>{fmtTL(t.tl)}</td>
      <td className="hide-mobile">{fmtTL(t.yerel)}</td>
      <td className="hide-mobile">{fmtTL(t.usd)}</td>
      <td>{fmtTL(t.eur)}</td>
    </tr>
  );
}

function SectionHeader({ title, total, color }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <span style={{ width: 3, height: 22, borderRadius: 2, background: color, flexShrink: 0 }} />
      <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)", flex: 1 }}>{title}</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
        ₺ {fmtShort(total)}
      </div>
    </div>
  );
}


// ── Sezonsal Analiz Bileşeni ──────────────────────────────────────────────────
function SezonsalGrafik({ data2025, data2026, labelKey, seri = "hepsi" }) {
  const [hovered, setHovered] = useState(null);

  const safe2025 = data2025 || [];
  const safe2026 = data2026 || [];

  const labels = safe2025.map(r => r[labelKey] || r.etiket);
  const n      = labels.length;
  const W = 800, H = 360, PAD = { top:24, right:20, bottom:80, left:76 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top  - PAD.bottom;

  // Determine y range (includes negative for net)
  const allVals = [...safe2025, ...safe2026].flatMap(r => [r.girisToplam, r.cikisToplam, r.net]);
  const maxVal  = Math.max(...allVals, 1);
  const minVal  = Math.min(...allVals, 0);
  const range   = maxVal - minVal;

  const yPos  = (v) => PAD.top + chartH - ((v - minVal) / range) * chartH;
  const barHt = (v) => Math.max(Math.abs(v) / range * chartH, 0);
  const yBase = yPos(0); // zero line

  const groupW = chartW / n;
  const barW   = Math.min(groupW * 0.22, 20);

  const ticks = [-1, -0.5, 0, 0.25, 0.5, 0.75, 1]
    .map(p => minVal + p * range)
    .filter(v => v >= minVal - range * 0.05 && v <= maxVal + range * 0.05)
    .map(v => ({ v, y: yPos(v) }));

  const shortLbl = (lbl) => String(lbl||'').replace(' (Oca-Mar)','').replace(' (Nis-Haz)','').replace(' (Tem-Eyl)','').replace(' (Eki-Ara)','');

  return (
    <div style={{ overflowX:'auto' }}>
      <svg width={Math.max(W, n*70)} height={H} style={{ display:'block', minWidth:'100%' }}>
        {/* Grid & ticks */}
        {ticks.map((t,i) => (
          <g key={i}>
            <line x1={PAD.left} y1={t.y} x2={W-PAD.right} y2={t.y}
              stroke={t.v === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)'}
              strokeWidth={t.v === 0 ? 1.5 : 1} />
            <text x={PAD.left-8} y={t.y+4} textAnchor="end" fontSize={10} fill="rgba(255,255,255,0.3)">
              {fmtShort(t.v)}
            </text>
          </g>
        ))}

        {labels.map((lbl, i) => {
          const cx    = PAD.left + i * groupW + groupW / 2;
          const r25   = safe2025[i] || {};
          const r26   = safe2026[i] || {};
          const isHov = hovered === i;
          const barGap = 3;

          const showGiris = seri === 'hepsi' || seri === 'giris';
          const showCikis = seri === 'hepsi' || seri === 'cikis';
          const bars = [
            showGiris && { val: r25.girisToplam, color:'#1D9E75', opacity: isHov?1:0.7, x: cx - barW*2 - barGap*1.5 },
            showCikis && { val: r25.cikisToplam, color:'#E24B4A', opacity: isHov?1:0.7, x: cx - barW   - barGap*0.5 },
            showGiris && { val: r26.girisToplam, color:'#1D9E75', opacity: 1,           x: cx + barGap*0.5          },
            showCikis && { val: r26.cikisToplam, color:'#E24B4A', opacity: 1,           x: cx + barW   + barGap*1.5 },
          ].filter(Boolean);

          return (
            <g key={i} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} style={{ cursor:'pointer' }}>
              {isHov && <rect x={cx-groupW/2} y={PAD.top} width={groupW} height={chartH} fill="rgba(255,255,255,0.03)" />}

              {bars.map((b,j) => b.val > 0 && (
                <rect key={j} x={b.x} y={yPos(b.val)} width={barW} height={barHt(b.val)}
                  fill={b.color} opacity={b.opacity} rx={2} style={{ transition:'opacity 0.15s' }} />
              ))}

              {/* Net lines */}
              {(seri === 'hepsi' || seri === 'net') && i > 0 && (
                <>
                  <line
                    x1={PAD.left + (i-1)*groupW + groupW/2} y1={yPos(safe2025[i-1]?.net||0)}
                    x2={cx} y2={yPos(r25.net||0)}
                    stroke="#F59E0B" strokeWidth={2.5} opacity={0.85} strokeDasharray="5 3" />
                  <line
                    x1={PAD.left + (i-1)*groupW + groupW/2} y1={yPos(safe2026[i-1]?.net||0)}
                    x2={cx} y2={yPos(r26.net||0)}
                    stroke="#A78BFA" strokeWidth={2.5} />
                </>
              )}
              {(seri === 'hepsi' || seri === 'net') && (
                <>
                  <circle cx={cx} cy={yPos(r25.net||0)} r={4} fill="#F59E0B" opacity={0.9} />
                  <circle cx={cx} cy={yPos(r26.net||0)} r={4} fill="#A78BFA" />
                </>
              )}

              {/* X label */}
              <text x={cx} y={H-PAD.bottom+16} textAnchor="middle" fontSize={11}
                fill="rgba(255,255,255,0.55)"
                transform={n>6 ? `rotate(-35,${cx},${H-PAD.bottom+16})` : ''}>
                {shortLbl(lbl)}
              </text>

              {/* Tooltip */}
              {isHov && (() => {
                const TW = 220, TH = 144;
                const tx = Math.min(cx - TW/2, W - PAD.right - TW);
                const txSafe = Math.max(tx, PAD.left);
                const ty = PAD.top + 4;
                return (
                  <g>
                    <rect x={txSafe+2} y={ty+2} width={TW} height={TH} fill="rgba(0,0,0,0.5)" rx={10} />
                    <rect x={txSafe} y={ty} width={TW} height={TH} fill="#1c2030" rx={10} stroke="rgba(255,255,255,0.15)" strokeWidth={1} />
                    <rect x={txSafe} y={ty} width={TW} height={28} fill="rgba(255,255,255,0.06)" rx={10} />
                    <rect x={txSafe} y={ty+18} width={TW} height={10} fill="rgba(255,255,255,0.06)" />
                    <text x={txSafe+TW/2} y={ty+18} textAnchor="middle" fontSize={13} fill="rgba(255,255,255,0.85)" fontWeight="700">{lbl}</text>
                    <line x1={txSafe+12} y1={ty+30} x2={txSafe+TW-12} y2={ty+30} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
                    
                    <text x={txSafe+14} y={ty+48} fontSize={12} fill="#1D9E75" fontWeight="600">{'▼ Giriş 2025'}</text>
                    <text x={txSafe+TW-14} y={ty+48} textAnchor="end" fontSize={12} fill="#1D9E75" fontWeight="700">{'₺ '+fmtShort(r25.girisToplam)}</text>

                    <text x={txSafe+14} y={ty+66} fontSize={12} fill="#4ade80" fontWeight="600">{'▼ Giriş 2026'}</text>
                    <text x={txSafe+TW-14} y={ty+66} textAnchor="end" fontSize={12} fill="#4ade80" fontWeight="700">{'₺ '+fmtShort(r26.girisToplam)}</text>

                    <line x1={txSafe+12} y1={ty+76} x2={txSafe+TW-12} y2={ty+76} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />

                    <text x={txSafe+14} y={ty+94} fontSize={12} fill="#F59E0B" fontWeight="600">{'— Net 2025'}</text>
                    <text x={txSafe+TW-14} y={ty+94} textAnchor="end" fontSize={12} fill="#F59E0B" fontWeight="700">{'₺ '+fmtShort(r25.net)}</text>

                    <text x={txSafe+14} y={ty+112} fontSize={12} fill="#A78BFA" fontWeight="600">{'— Net 2026'}</text>
                    <text x={txSafe+TW-14} y={ty+112} textAnchor="end" fontSize={12} fill="#A78BFA" fontWeight="700">{'₺ '+fmtShort(r26.net)}</text>

                    <line x1={txSafe+12} y1={ty+120} x2={txSafe+TW-12} y2={ty+120} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
                    <text x={txSafe+14} y={ty+136} fontSize={11} fill="rgba(255,255,255,0.4)" fontWeight="500">
                      {'Çıkış 2025: ₺'+fmtShort(r25.cikisToplam)+'  |  2026: ₺'+fmtShort(r26.cikisToplam)}
                    </text>
                  </g>
                );
              })()}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function SezonsalSekmesi({ data, loading }) {
  const [granularity, setGranularity] = useState('aylik'); // aylik | ceyreklik
  const [seri, setSeri]               = useState('giris'); // giris | cikis | net | hepsi

  if (loading) return (
    <div style={{ padding:'40px 0', textAlign:'center', color:'var(--text-muted)', fontSize:14 }}>
      Yükleniyor…
    </div>
  );

  const d25 = data?.[granularity]?.['2025'] || [];
  const d26 = data?.[granularity]?.['2026'] || [];
  const labelKey = 'etiket';

  const sum = (arr, field) => arr.reduce((s,r) => s + (r[field]||0), 0);
  const yilOzet = (arr) => ({
    girisToplam:   sum(arr,'girisToplam'),
    cikisToplam:   sum(arr,'cikisToplam'),
    net:           sum(arr,'net'),
    cekSenetGiris: sum(arr,'cekGiris') + sum(arr,'senetGiris') + sum(arr,'girisCek') + sum(arr,'girisSenet'),
    kkHavaleGiris: sum(arr,'kkGiris')  + sum(arr,'havaleGiris') + sum(arr,'nakitGiris'),
  });
  const ozet25 = yilOzet(d25);
  const ozet26 = yilOzet(d26);

  const buyume = (v26, v25) => v25 === 0 ? null : ((v26 - v25) / Math.abs(v25) * 100).toFixed(1);
  const buyumeRenk = (v) => v === null ? 'var(--text-muted)' : parseFloat(v) >= 0 ? '#1D9E75' : '#E24B4A';

  return (
    <div>
      {/* Kontroller */}
      <div style={{ display:'flex', gap:12, marginBottom:20, flexWrap:'wrap', alignItems:'center' }}>
        <div style={{ display:'flex', gap:4 }}>
          {[{k:'aylik',label:'Aylık'},{k:'ceyreklik',label:'Çeyreklik'}].map(t => (
            <button key={t.k} className={`tab-btn ${granularity===t.k?"active":""}`} onClick={() => setGranularity(t.k)} style={{
              padding:'7px 16px', borderRadius:8, border:'1px solid var(--border)',
              background: granularity===t.k ? 'var(--accent)' : 'var(--bg-card)',
              color: granularity===t.k ? '#fff' : 'var(--text-secondary)',
              fontWeight:600, fontSize:13, cursor:'pointer', transition:'all 0.15s',
            }}>{t.label}</button>
          ))}
        </div>
        <div style={{ width:1, height:24, background:'var(--border)' }} />
        <div style={{ display:'flex', gap:4 }}>
          {[
            {k:'hepsi', label:'Tümü'},
            {k:'giris', label:'Giriş'},
            {k:'cikis', label:'Çıkış'},
            {k:'net',   label:'Net'},
          ].map(t => (
            <button key={t.k} onClick={() => setSeri(t.k)} style={{
              padding:'7px 14px', borderRadius:8, border:'1px solid var(--border)',
              background: seri===t.k ? '#7F77DD' : 'var(--bg-card)',
              color: seri===t.k ? '#fff' : 'var(--text-secondary)',
              fontWeight:600, fontSize:13, cursor:'pointer', transition:'all 0.15s',
            }}>{t.label}</button>
          ))}
        </div>
      </div>

      {/* Özet kartlar */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))', gap:10, marginBottom:20 }}>
        {[
          { label:'Tahsilat Girişi',   f:'girisToplam', icon:'↓' },
          { label:'Ödeme Çıkışı',      f:'cikisToplam', icon:'↑' },
          { label:'Net Akış',          f:'net',          icon:'=' },
          { label:'Çek + Senet',       f:'cekSenetGiris',icon:'🧾' },
          { label:'KK + Havale',       f:'kkHavaleGiris',icon:'💳' },
        ].map(({ label, f, icon }) => {
          const v25 = ozet25[f], v26 = ozet26[f];
          const bym = buyume(v26, v25);
          return (
            <div key={f} className="summary-card">
              <div className="summary-label">{icon} {label}</div>
              <div style={{ display:'flex', gap:12, alignItems:'flex-end', marginTop:4 }}>
                <div>
                  <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:2 }}>2025</div>
                  <div style={{ fontSize:15, fontWeight:700, color:'var(--text-secondary)', fontVariantNumeric:'tabular-nums' }}>₺ {fmtShort(v25)}</div>
                </div>
                <div style={{ fontSize:13, color:'var(--text-muted)' }}>→</div>
                <div>
                  <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:2 }}>2026</div>
                  <div style={{ fontSize:15, fontWeight:700, color:'var(--text-primary)', fontVariantNumeric:'tabular-nums' }}>₺ {fmtShort(v26)}</div>
                </div>
              </div>
              {bym !== null && (
                <div style={{ marginTop:6, fontSize:12, color:buyumeRenk(bym), fontWeight:600 }}>
                  {parseFloat(bym) >= 0 ? '▲' : '▼'} {Math.abs(bym)}% yıllık değişim
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Ana grafik */}
      <div className="table-card" style={{ padding:20, marginBottom:16 }}>
        <div style={{ fontSize:13, fontWeight:600, color:'var(--text-secondary)', marginBottom:12,
          display:'flex', alignItems:'center', gap:16, flexWrap:'wrap' }}>
          <span>Sezonsal Nakit Akışı — 2025 vs 2026</span>
          <span style={{ display:'flex', gap:12, fontSize:12, flexWrap:'wrap' }}>
            <span style={{ display:'flex', alignItems:'center', gap:4 }}>
              <span style={{ width:10, height:10, borderRadius:2, background:'#1D9E75', opacity:0.7, display:'inline-block' }} />
              <span style={{ color:'rgba(255,255,255,0.5)' }}>Giriş 2025</span>
            </span>
            <span style={{ display:'flex', alignItems:'center', gap:4 }}>
              <span style={{ width:10, height:10, borderRadius:2, background:'#1D9E75', display:'inline-block' }} />
              <span style={{ color:'rgba(255,255,255,0.7)' }}>Giriş 2026</span>
            </span>
            <span style={{ display:'flex', alignItems:'center', gap:4 }}>
              <span style={{ width:12, height:2, background:'#F59E0B', display:'inline-block' }} />
              <span style={{ color:'#F59E0B' }}>Net 2025</span>
            </span>
            <span style={{ display:'flex', alignItems:'center', gap:4 }}>
              <span style={{ width:12, height:2, background:'#A78BFA', display:'inline-block' }} />
              <span style={{ color:'#A78BFA' }}>Net 2026</span>
            </span>
          </span>
        </div>
        <SezonsalGrafik data2025={d25} data2026={d26} labelKey={labelKey} seri={seri} />
      </div>

      {/* Detay tablosu */}
      <div className="table-card">
        <div style={{ padding:'10px 16px 0', fontSize:11, color:'var(--text-muted)', display:'flex', alignItems:'center', gap:4 }}>
          <span>← →</span><span>Yatay kaydırın</span>
        </div>
        <div style={{ overflowX:'auto', WebkitOverflowScrolling:'touch' }}>
          <table className="tbl" style={{ fontSize:12, minWidth:820, tableLayout:'fixed' }}>
            <colgroup>
              <col style={{ width:90 }} />
              <col style={{ width:130 }} />
              <col style={{ width:130 }} />
              <col style={{ width:120 }} />
              <col style={{ width:120 }} />
              <col style={{ width:120 }} />
              <col style={{ width:120 }} />
              <col style={{ width:110 }} />
            </colgroup>
            <thead>
              <tr>
                <th style={{ textAlign:'left', position:'sticky', left:0, background:'var(--bg-row)', zIndex:1 }}>Dönem</th>
                <th style={{ color:'rgba(255,255,255,0.45)', textAlign:'right' }}>Giriş 2025</th>
                <th style={{ color:'#1D9E75', textAlign:'right' }}>Giriş 2026</th>
                <th style={{ color:'rgba(255,255,255,0.45)', textAlign:'right' }}>Çıkış 2025</th>
                <th style={{ color:'#E24B4A', textAlign:'right' }}>Çıkış 2026</th>
                <th style={{ color:'#F59E0B', textAlign:'right' }}>Net 2025</th>
                <th style={{ color:'#A78BFA', textAlign:'right' }}>Net 2026</th>
                <th style={{ textAlign:'right' }}>Δ Net</th>
              </tr>
            </thead>
            <tbody>
              {d25.map((r25, i) => {
                const r26    = d26[i] || {};
                const deltaN = (r26.net||0) - (r25.net||0);
                const has26  = (r26.girisToplam||0) > 0 || (r26.cikisToplam||0) > 0;
                return (
                  <tr key={i} style={{ opacity: !has26 ? 0.55 : 1 }}>
                    <td style={{
                      textAlign:'left', fontWeight:600, fontSize:13,
                      position:'sticky', left:0,
                      background:'var(--bg-card)', zIndex:1,
                      borderRight:'1px solid var(--border)',
                    }}>{r25.etiket}</td>
                    <td style={{ color:'rgba(255,255,255,0.4)', fontSize:11, textAlign:'right' }}>{fmtTL(r25.girisToplam)}</td>
                    <td style={{ color:'#1D9E75', fontWeight:has26?600:400, textAlign:'right' }}>{fmtTL(r26.girisToplam||0)}</td>
                    <td style={{ color:'rgba(255,255,255,0.4)', fontSize:11, textAlign:'right' }}>{fmtTL(r25.cikisToplam)}</td>
                    <td style={{ color:'#E24B4A', fontWeight:has26?600:400, textAlign:'right' }}>{fmtTL(r26.cikisToplam||0)}</td>
                    <td style={{ color:'#F59E0B', fontWeight:600, textAlign:'right' }}>{fmtTL(r25.net)}</td>
                    <td style={{ color:'#A78BFA', fontWeight:has26?600:400, textAlign:'right' }}>{has26 ? fmtTL(r26.net||0) : '—'}</td>
                    <td style={{
                      color: !has26 ? 'var(--text-muted)' : deltaN >= 0 ? '#1D9E75' : '#E24B4A',
                      fontWeight:700, textAlign:'right',
                    }}>
                      {!has26 ? '—' : (deltaN >= 0 ? '+' : '') + fmtTL(deltaN)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="total-row">
                <td style={{
                  textAlign:'left', fontWeight:700, fontSize:12,
                  position:'sticky', left:0,
                  background:'var(--bg-row)', zIndex:1,
                  borderRight:'1px solid var(--border)',
                }}>Toplam</td>
                <td style={{ color:'rgba(255,255,255,0.4)', fontSize:11, textAlign:'right' }}>{fmtTL(ozet25.girisToplam)}</td>
                <td style={{ color:'#1D9E75', fontWeight:700, textAlign:'right' }}>{fmtTL(ozet26.girisToplam)}</td>
                <td style={{ color:'rgba(255,255,255,0.4)', fontSize:11, textAlign:'right' }}>{fmtTL(ozet25.cikisToplam)}</td>
                <td style={{ color:'#E24B4A', fontWeight:700, textAlign:'right' }}>{fmtTL(ozet26.cikisToplam)}</td>
                <td style={{ color:'#F59E0B', fontWeight:700, textAlign:'right' }}>{fmtTL(ozet25.net)}</td>
                <td style={{ color:'#A78BFA', fontWeight:700, textAlign:'right' }}>{fmtTL(ozet26.net)}</td>
                <td style={{
                  color: ozet26.net-ozet25.net >= 0 ? '#1D9E75':'#E24B4A',
                  fontWeight:700, textAlign:'right',
                }}>
                  {ozet26.net-ozet25.net >= 0 ? '+':''}{fmtTL(ozet26.net-ozet25.net)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div style={{ padding:'10px 16px', fontSize:11, color:'var(--text-muted)', borderTop:'1px solid var(--border)', display:'flex', alignItems:'center', gap:6 }}>
          <span style={{ width:8, height:8, borderRadius:'50%', background:'rgba(255,255,255,0.2)', display:'inline-block', flexShrink:0 }} />
          Soluk satırlar: 2026 verisi henüz mevcut değil (gelecek aylar)
        </div>
      </div>
    </div>
  );
}

// ── AITahminSekmesi ───────────────────────────────────────────────────────────
function AITahminSekmesi({ data, loading, onFetch }) {
  const barMax = data
    ? Math.max(...data.tahmin.flatMap(t => [t.giris, t.cikis]))
    : 1;

  return (
    <div className="section">
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
        <h2 style={{ margin:0, fontSize:16, fontWeight:700 }}>🤖 LSTM Nakit Akışı Tahmini</h2>
        <button
          onClick={onFetch}
          disabled={loading}
          style={{
            background:"#378ADD", color:"#fff", border:"none", borderRadius:8,
            padding:"8px 18px", fontWeight:700, cursor: loading ? "wait" : "pointer",
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? "Hesaplanıyor…" : data ? "Yenile" : "Tahmini Çalıştır"}
        </button>
      </div>

      {!data && !loading && (
        <div style={{ textAlign:"center", padding:48, color:"#888", fontSize:14 }}>
          LSTM modeli 17 aylık geçmiş veriyi kullanarak gelecek 3 ay için nakit giriş/çıkış tahmini üretir.
          <br /><br />
          <span style={{ fontSize:12 }}>Tahmini başlatmak için butona tıklayın.</span>
        </div>
      )}

      {loading && (
        <div style={{ textAlign:"center", padding:48, color:"#888", fontSize:14 }}>
          <div style={{ fontSize:32, marginBottom:12 }}>⏳</div>
          LSTM modeli eğitiliyor, lütfen bekleyin…
        </div>
      )}

      {data && !loading && (
        <>
          {/* Model bilgisi */}
          <div style={{
            display:"flex", gap:12, flexWrap:"wrap", marginBottom:16,
          }}>
            {[
              ["Yöntem",     data.model_bilgisi?.yontem      ?? "—"],
              ["Eğitim Ayı", data.model_bilgisi?.veri_ayi    ?? "—"],
              ["Epoch",      data.model_bilgisi?.epochs      ?? "—"],
              ["Loss",       typeof data.model_bilgisi?.loss === "number"
                               ? data.model_bilgisi.loss.toFixed(4) : "—"],
              ["Kaynak",     data.veri_kaynak === "mock" ? "Demo Veri" : "Canlı API"],
            ].map(([k,v]) => (
              <div key={k} style={{
                background:"var(--card-bg)", border:"1px solid var(--border)",
                borderRadius:10, padding:"8px 16px", minWidth:110, textAlign:"center",
              }}>
                <div style={{ fontSize:10, color:"#888", marginBottom:2 }}>{k}</div>
                <div style={{ fontWeight:700, fontSize:14 }}>{v}</div>
              </div>
            ))}
          </div>

          {/* Uyarılar */}
          {data.uyarilar?.length > 0 && (
            <div style={{
              background:"#FFF3CD", border:"1px solid #FFCC00",
              borderRadius:8, padding:"10px 14px", marginBottom:14, fontSize:13,
            }}>
              ⚠️ {data.uyarilar.join(" | ")}
            </div>
          )}

          {/* Tahmin kartları + bar chart */}
          <div style={{ display:"flex", gap:14, flexWrap:"wrap", marginBottom:20 }}>
            {data.tahmin.map((t, i) => (
              <div key={i} style={{
                flex:"1 1 200px", background:"var(--card-bg)",
                border:"1px solid var(--border)", borderRadius:12,
                padding:"14px 18px",
              }}>
                <div style={{ fontWeight:700, marginBottom:8, fontSize:15 }}>{t.ay_label}</div>

                {/* Giriş bar */}
                <div style={{ marginBottom:6 }}>
                  <div style={{ fontSize:11, color:"#1D9E75", marginBottom:2, fontWeight:600 }}>
                    Giriş: ₺{fmtShort(t.giris)}
                  </div>
                  <div style={{ background:"#e8e8e8", borderRadius:4, height:10 }}>
                    <div style={{
                      width:`${Math.round((t.giris / barMax) * 100)}%`,
                      background:"#1D9E75", height:10, borderRadius:4,
                    }} />
                  </div>
                </div>

                {/* Çıkış bar */}
                <div style={{ marginBottom:8 }}>
                  <div style={{ fontSize:11, color:"#E24B4A", marginBottom:2, fontWeight:600 }}>
                    Çıkış: ₺{fmtShort(t.cikis)}
                  </div>
                  <div style={{ background:"#e8e8e8", borderRadius:4, height:10 }}>
                    <div style={{
                      width:`${Math.round((t.cikis / barMax) * 100)}%`,
                      background:"#E24B4A", height:10, borderRadius:4,
                    }} />
                  </div>
                </div>

                {/* Net */}
                <div style={{
                  borderTop:"1px solid var(--border)", paddingTop:8,
                  fontWeight:700, fontSize:15,
                  color: t.net >= 0 ? "#1D9E75" : "#E24B4A",
                }}>
                  Net: {t.net >= 0 ? "+" : ""}₺{fmtShort(t.net)}
                </div>
              </div>
            ))}
          </div>

          {/* Tablo */}
          <table className="tbl" style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ background:"var(--border)" }}>
                {["Ay","Tahmini Giriş","Tahmini Çıkış","Net Nakit"].map(h => (
                  <th key={h} style={{ padding:"8px 12px", textAlign:h==="Ay"?"left":"right", fontSize:12 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.tahmin.map((t, i) => (
                <tr key={i} style={{ borderBottom:"1px solid var(--border)" }}>
                  <td style={{ padding:"8px 12px", fontWeight:600 }}>{t.ay_label}</td>
                  <td style={{ padding:"8px 12px", textAlign:"right", color:"#1D9E75" }}>₺ {fmtTL(t.giris)}</td>
                  <td style={{ padding:"8px 12px", textAlign:"right", color:"#E24B4A" }}>₺ {fmtTL(t.cikis)}</td>
                  <td style={{ padding:"8px 12px", textAlign:"right", fontWeight:700, color: t.net>=0?"#1D9E75":"#E24B4A" }}>
                    {t.net>=0?"+":""}₺ {fmtTL(t.net)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p style={{ fontSize:11, color:"#888", marginTop:10 }}>
            * Tahminler LSTM sinir ağı modeli ile üretilmiştir. Gerçek değerler piyasa koşullarına göre farklılık gösterebilir.
          </p>
        </>
      )}
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [activeTab,   setActiveTab]   = useState("finansal");
  const [alacakRows,  setAlacakRows]  = useState([]);
  const [borcRows,    setBorcRows]    = useState([]);
  const [nakitData,   setNakitData]   = useState(MOCK_NAKIT);
  const [sezonsalData,setSezonsalData] = useState(MOCK_SEZONSAL);
  const [aiData,      setAiData]      = useState(null);
  const [loadingAI,   setLoadingAI]   = useState(false);
  const [loadingS,    setLoadingS]    = useState(true);
  const [loadingA,    setLoadingA]    = useState(true);
  const [loadingB,    setLoadingB]    = useState(true);
  const [loadingN,    setLoadingN]    = useState(true);
  const [timestamp,   setTimestamp]   = useState(null);
  const [selectedRow, setSelectedRow] = useState(null);
  const [kkBlokeRow, setKkBlokeRow]   = useState(null);
  const [isMock,      setIsMock]      = useState(false);
  const [error,       setError]       = useState(null);

  const fetchData = useCallback(async () => {
    setLoadingA(true); setLoadingB(true); setLoadingN(true); setLoadingS(true); setError(null);
    try {
      const [rA, rB, rN, rS] = await Promise.all([
        fetch(`${API_BASE}/api/finansal-durum`),
        fetch(`${API_BASE}/api/borclar`),
        fetch(`${API_BASE}/api/nakit-akisi`),
        fetch(`${API_BASE}/api/sezonsal`),
      ]);
      if (!rA.ok || !rB.ok || !rN.ok || !rS.ok) throw new Error(`HTTP ${rA.status}/${rB.status}/${rN.status}/${rS.status}`);
      const [dA, dB, dN, dS] = await Promise.all([rA.json(), rB.json(), rN.json(), rS.json()]);
      
      const detayList = dN.detayList || [];
      const cekDetails   = detayList.filter(d => d.tur === 'ÇEK');
      const senetDetails = detayList.filter(d => d.tur === 'SENET');

      const enriched = (dA.rows || []).map(row => {
        if (row.key === 'musteriCekleri') {
          return { ...row, details: cekDetails.map(d => ({
            ad: d.borclu, alt: `Seri: ${d.seri}`, bakiye: d.tutar,
            vade: d.vade, valor: d.valor, tur: d.tur,
          }))};
        }
        if (row.key === 'musteriSenetleri') {
          return { ...row, details: senetDetails.map(d => ({
            ad: d.borclu, alt: `Seri: ${d.seri}`, bakiye: d.tutar,
            vade: d.vade, valor: d.valor, tur: d.tur,
          }))};
        }
        if (row.key === 'bekleyenKK' && dA.kkAylik) {
          return { ...row, kkAylik: dA.kkAylik };
        }
        return row;
      });

      setAlacakRows(enriched);
      setBorcRows(dB.rows || []);
      setNakitData(dN);
      setSezonsalData(dS);
      setTimestamp(dA.timestamp);
      setIsMock(false);
    } catch (err) {
      console.warn("API unreachable, using mock data:", err.message);
      setAlacakRows(MOCK_ALACAK);
      setBorcRows(MOCK_BORC);
      setNakitData(MOCK_NAKIT);
      setSezonsalData(MOCK_SEZONSAL);
      setTimestamp(new Date().toISOString());
      setIsMock(true);
      setError("API'ye bağlanılamadı — örnek veri gösteriliyor.");
    } finally {
      setLoadingA(false); setLoadingB(false); setLoadingN(false); setLoadingS(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const alacakTotals = alacakRows
    .filter(r => r.group !== 'odeme')
    .reduce(
      (a, r) => ({ tl: a.tl+(r.total_tl||0), usd: a.usd+(r.usd||0), eur: a.eur+(r.eur||0) }),
      { tl:0, usd:0, eur:0 }
    );
  const nakitTL   = alacakRows.filter(r => r.group === "nakit").reduce((s,r) => s+(r.total_tl||0), 0);
  const alacakTL  = alacakRows.filter(r => r.group !== "nakit" && r.group !== "odeme").reduce((s,r) => s+(r.total_tl||0), 0);
  const borcTotal  = borcRows.reduce((s,r) => s+(r.total_tl||0), 0);
  const donutSlices = borcRows.map(r => ({ label: r.label, value: r.total_tl||0, color: r.color }));

  const ts = timestamp
    ? new Date(timestamp).toLocaleString("tr-TR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" })
    : "—";

  const TABS = [
    { k: "finansal", label: "💰 Finansal Durum" },
    { k: "nakit",    label: "📈 Nakit Akışı"    },
    { k: "sezonsal", label: "📅 Sezonsal Analiz" },
    { k: "ai",       label: "🤖 AI Tahmin"       },
  ];

  return (
    <>
      <style>{`
        *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
        :root {
          --bg:#0f1117; --bg-card:#181c25; --bg-row:#1c2030;
          --border:rgba(255,255,255,0.08); --border-light:rgba(255,255,255,0.04);
          --text-primary:#e8eaf0; --text-secondary:#8b93a8; --text-muted:#555e72;
          --accent:#1D9E75; --red:#E24B4A;
        }
        body { background:var(--bg); color:var(--text-primary); font-family:'DM Sans','Segoe UI',system-ui,sans-serif; min-height:100vh; -webkit-font-smoothing:antialiased; }
        .page { max-width:980px; margin:0 auto; padding:24px 16px 60px; }
        .topbar { display:flex; align-items:flex-start; justify-content:space-between; margin-bottom:20px; gap:12px; flex-wrap:wrap; }
        .title { font-size:22px; font-weight:700; color:var(--text-primary); letter-spacing:-0.3px; }
        .subtitle { font-size:13px; color:var(--text-muted); margin-top:4px; }
        .refresh-btn { display:flex; align-items:center; gap:6px; padding:8px 16px; border:1px solid var(--border); border-radius:8px; background:var(--bg-card); color:var(--text-secondary); font-size:13px; font-weight:500; cursor:pointer; white-space:nowrap; transition:all 0.15s; }
        .refresh-btn:hover { border-color:var(--accent); color:var(--accent); }
        .spin { animation:spin 0.8s linear infinite; display:inline-block; }
        @keyframes spin { to { transform:rotate(360deg); } }
        .tabs { display:flex; gap:4px; margin-bottom:24px; border-bottom:1px solid var(--border); }
        .tab-btn { padding:10px 20px; border:none; background:none; color:var(--text-muted); font-size:14px; font-weight:500; cursor:pointer; border-bottom:2px solid transparent; margin-bottom:-1px; transition:all 0.15s; white-space:nowrap; }
        .tab-btn:hover { color:var(--text-secondary); }
        .tab-btn.active { color:var(--accent); border-bottom-color:var(--accent); font-weight:700; }
        .summary-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(155px,1fr)); gap:10px; margin-bottom:24px; }
        .summary-card { background:var(--bg-card); border:1px solid var(--border); border-radius:12px; padding:14px 16px; }
        .summary-label { font-size:11px; font-weight:600; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.08em; margin-bottom:6px; }
        .summary-value { font-size:19px; font-weight:700; color:var(--text-primary); font-variant-numeric:tabular-nums; }
        .summary-sub { font-size:11px; color:var(--text-muted); margin-top:4px; }
        .error-bar { background:rgba(226,75,74,0.1); border:1px solid rgba(226,75,74,0.25); border-radius:8px; padding:10px 14px; font-size:13px; color:var(--red); margin-bottom:16px; }
        .section { margin-bottom:32px; }
        .table-card { background:var(--bg-card); border:1px solid var(--border); border-radius:16px; overflow:hidden; }
        .borc-card  { background:var(--bg-card); border:1px solid var(--border); border-radius:16px; overflow:hidden; }
        .borc-chart-row { display:flex; align-items:center; gap:32px; padding:24px 28px; border-bottom:1px solid var(--border); flex-wrap:wrap; }
        .tbl { width:100%; border-collapse:collapse; }
        .tbl thead th { padding:11px 16px; font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.07em; text-align:right; background:var(--bg-row); border-bottom:1px solid var(--border); white-space:nowrap; }
        .tbl thead th:first-child { text-align:left; }
        .tbl tbody tr { border-bottom:1px solid var(--border-light); cursor:pointer; transition:background 0.1s; }
        .tbl tbody tr:last-child { border-bottom:none; }
        .tbl tbody tr:hover { background:var(--bg-row); }
        .tbl tbody td { padding:13px 16px; font-size:14px; color:var(--text-primary); text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
        .tbl tbody td:first-child { text-align:left; }
        .tbl tfoot tr { background:var(--bg-row); border-top:1px solid var(--border); }
        .tbl tfoot td { padding:11px 16px; font-weight:700; font-size:13px; text-align:right; }
        .tbl tfoot td:first-child { text-align:right; color:var(--text-muted); font-size:12px; text-transform:uppercase; letter-spacing:0.06em; }
        .row-label-cell { display:flex; align-items:center; gap:10px; }
        .dot { width:8px; height:8px; border-radius:50%; flex-shrink:0; }
        .row-name { font-size:14px; font-weight:500; }
        .detail-hint { font-size:11px; color:var(--text-muted); margin-top:2px; }
        .val-primary { font-weight:700; }
        .val-secondary { color:var(--text-secondary); font-size:13px; }
        .val-null { color:var(--text-muted); font-size:13px; }
        .total-row { background:var(--bg-row) !important; cursor:default !important; }
        .total-row td { font-weight:700; padding:13px 16px; border-top:1px solid var(--border) !important; }
        .total-row td:first-child { text-align:right; font-size:12px; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.06em; }
        .skeleton { background:linear-gradient(90deg,var(--bg-row) 25%,var(--border) 50%,var(--bg-row) 75%); background-size:200% 100%; animation:shimmer 1.4s infinite; border-radius:4px; height:14px; }
        @keyframes shimmer { to { background-position:-200% 0; } }
        .footer { font-size:12px; color:var(--text-muted); margin-top:10px; font-style:italic; padding:0 4px; }
        .divider { height:1px; background:var(--border); margin:32px 0; }
        @media (max-width:600px) {
          .hide-mobile { display:none; }
          .summary-value { font-size:16px; }
          .borc-chart-row { padding:16px; gap:16px; }
          .tab-btn { padding:8px 12px; font-size:13px; }
        }
      `}</style>

      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet" />

      <div className="page">
        <div className="topbar">
          <div>
            <div className="title">Finansal Dashboard</div>
            <div className="subtitle">{isMock ? "Örnek veri" : "LOGO DB"} · Son güncelleme: {ts}</div>
          </div>
          <button className="refresh-btn" onClick={fetchData} disabled={loadingA||loadingB||loadingN||loadingS}>
            <span className={loadingA||loadingB||loadingN ? "spin" : ""} style={{ fontSize:14 }}>⟳</span>
            Yenile
          </button>
        </div>

        <div className="tabs">
          {TABS.map(t => (
            <button key={t.k} className={`tab-btn ${activeTab===t.k?"active":""}`} onClick={() => setActiveTab(t.k)}>
              {t.label}
            </button>
          ))}
        </div>

        {error && <div className="error-bar">⚠ {error}</div>}

        {activeTab === "finansal" && (
          <>
            <div className="summary-grid">
              <div className="summary-card">
                <div className="summary-label">Varlıklar</div>
                <div className="summary-value">₺ {fmtShort(alacakTotals.tl)}</div>
                <div className="summary-sub">Tüm alacak kalemleri</div>
              </div>
              <div className="summary-card">
                <div className="summary-label">Nakit & Banka</div>
                <div className="summary-value">₺ {fmtShort(nakitTL)}</div>
                <div className="summary-sub">Kasa + Bankalar</div>
              </div>
              <div className="summary-card">
                <div className="summary-label">Alacaklar</div>
                <div className="summary-value">₺ {fmtShort(alacakTL)}</div>
                <div className="summary-sub">Çek + Senet + Cari</div>
              </div>
              <div className="summary-card">
                <div className="summary-label">Toplam Borç</div>
                <div className="summary-value" style={{ color:"var(--red)" }}>₺ {fmtShort(borcTotal)}</div>
                <div className="summary-sub">Tüm borç kalemleri</div>
              </div>
              <div className="summary-card">
                <div className="summary-label">Net Pozisyon</div>
                <div className="summary-value" style={{ color: alacakTotals.tl-borcTotal>=0 ? "var(--accent)" : "var(--red)" }}>
                  ₺ {fmtShort(alacakTotals.tl - borcTotal)}
                </div>
                <div className="summary-sub">Varlık (KK hariç) − Borç</div>
              </div>
            </div>

            <div className="section">
              <SectionHeader title="Varlıklar & Alacaklar" total={alacakTotals.tl} color="#1D9E75" />
              <div className="table-card">
                {!loadingA && alacakTotals.tl > 0 && (() => {
                  const alacakSlices = alacakRows
                    .filter(r => r.group !== 'odeme' && (r.total_tl || 0) > 0)
                    .map(r => ({
                      label: r.label,
                      value: r.total_tl || 0,
                      color: r.color || GROUP_COLORS[r.group] || '#888',
                    }));
                  return (
                    <div className="borc-chart-row">
                      <DonutChart slices={alacakSlices} size={200} thickness={46} />
                      <Legend slices={alacakSlices} total={alacakTotals.tl} />
                    </div>
                  );
                })()}
                <DataTable rows={alacakRows} loading={loadingA} skeletonRows={7}
                  onRowClick={row => row.key === 'bekleyenKK' ? setKkBlokeRow(row) : setSelectedRow(row)} />
                {!loadingA && <table className="tbl"><tbody><TotalRow rows={alacakRows} /></tbody></table>}
              </div>
              <p className="footer">Ayrıntılar için satırlara dokunun…</p>
            </div>

            <div className="divider" />

            <div className="section">
              <SectionHeader title="Borçlar & Ödemeler" total={borcTotal} color="#E24B4A" />
              <div className="borc-card">
                {!loadingB && borcTotal > 0 && (
                  <div className="borc-chart-row">
                    <DonutChart slices={donutSlices} size={200} thickness={46} />
                    <Legend slices={donutSlices} total={borcTotal} />
                  </div>
                )}
                <DataTable rows={borcRows} loading={loadingB} skeletonRows={4} onRowClick={setSelectedRow} />
                {!loadingB && <table className="tbl"><tbody><TotalRow rows={borcRows} /></tbody></table>}
              </div>
              <p className="footer">Ayrıntılar için satırlara dokunun…</p>
            </div>
          </>
        )}

        {activeTab === "nakit" && (
          <NakitAkisi data={nakitData} loading={loadingN} />
        )}

        {activeTab === "sezonsal" && (
          <SezonsalSekmesi data={sezonsalData} loading={loadingS} />
        )}

        {activeTab === "ai" && (
          <AITahminSekmesi
            data={aiData}
            loading={loadingAI}
            onFetch={() => {
              setLoadingAI(true);
              fetch(`${API_BASE}/api/ai-tahmin?n=3`)
                .then(r => r.json())
                .then(d => { setAiData(d); setLoadingAI(false); })
                .catch(() => {
                  // Fallback: mock tahmin verisi
                  setAiData({
                    tahmin: [
                      { ay_label:"Haziran 2026", giris:12911927, cikis:10855967, net:2055960 },
                      { ay_label:"Temmuz 2026",  giris:13128188, cikis:11026342, net:2101846 },
                      { ay_label:"Ağustos 2026", giris:13085216, cikis:10992268, net:2092948 },
                    ],
                    model_bilgisi:{ yontem:"LSTM", lookback:3, veri_ayi:17, epochs:50, loss:0.0843 },
                    uyarilar:[],
                    veri_kaynak:"mock",
                  });
                  setLoadingAI(false);
                });
            }}
          />
        )}
      </div>

      <DetailPanel key={selectedRow?.key || ""} row={selectedRow} onClose={() => setSelectedRow(null)} />
      <KKBlokePaneli key={kkBlokeRow?.key || "kk"} row={kkBlokeRow} onClose={() => setKkBlokeRow(null)} />
    </>
  );
}