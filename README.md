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

## Backend Setup

### 1. Install dependencies

```bash
cd backend
npm install
```

### 2. Configure DB connection

Edit `server.js` and update the `dbConfig` block, OR set environment variables:

```env
DB_USER=your_sql_user
DB_PASSWORD=your_password
DB_SERVER=192.168.1.10        # SQL Server IP or hostname
DB_NAME=your_logo_db_name     # e.g. LOGO_FIRM001
DB_PORT=1433                  # default SQL Server port
```

You can create a `.env` file and use `dotenv`:
```bash
npm install dotenv
```
Then add `require('dotenv').config();` at the top of `server.js`.

### 3. Start the server

```bash
npm start        # production
npm run dev      # development with auto-reload (requires nodemon)
```

API will be available at: `http://localhost:3001`

### 4. Test

```
GET http://localhost:3001/api/health           → DB connection status
GET http://localhost:3001/api/finansal-durum  → Full dashboard data
```

---

## Frontend Setup (Vite + React)

```bash
npm create vite@latest finansal-frontend -- --template react
cd finansal-frontend
npm install
```

Copy `App.jsx` into `src/App.jsx`.

### Configure API URL

Create `.env` in the frontend root:

```env
VITE_API_URL=http://localhost:3001
```

For production, set this to your deployed backend URL.

### Run

```bash
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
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
Adjust the `NOT IN (5, 6)` filter in `server.js` based on your LOGO configuration:
- Typical values: 4 = Tahsile Verildi (active), 5 = Tahsil Edildi (collected), 6 = İptal
- Check your actual status codes and update accordingly.

---

## CORS

The backend allows all origins by default. For production, restrict to your frontend domain:

```js
app.use(cors({ origin: 'https://your-dashboard-domain.com' }));
```
