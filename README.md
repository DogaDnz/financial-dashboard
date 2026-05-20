# Finansal Durum Dashboard

React frontend + Node.js/Express backend connecting to LOGO SQL Server.

---

## Project Structure

```
backend/
  server.js       ← Express API (SQL queries)
  package.json

frontend/
  src/
    App.jsx       ← React dashboard component
```


---

## SQL Table Notes

| Row | Table | Filter |
|-----|-------|--------|
| Kasalar | `DV_025_01_KASABAKIYE` | All rows, grouped by DÖVİZ |
| Bankalar | `DV_025_01_BNBAKIYE` | All rows incl. negative (loans) |
| Bekleyen KK Bloke | `DV_025_01_FINANSALDURUM` | `DETAY = 'BANKADAKİ ÇEKLER'` |
| Müşteri Çekleri | `DV_025_01_CEKDOKUM` | `TÜR = 'ÇEK'`, exclude cancelled |
| Müşteri Senetleri | `DV_025_01_CEKDOKUM` | `TÜR = 'SENET'`, exclude cancelled |
| Cari Alacaklar | `DV_025_01_DBSDOKUM` | SUM(KALAN) |

### CURRSTAT values for DV_025_01_CEKDOKUM
- Typical values: 4 = Tahsile Verildi (active), 5 = Tahsil Edildi (collected), 6 = İptal


---

