"""
ai_module.py
Finansal Durum Takip Sistemi - LSTM Nakit Akisi Tahmin Modulu
"""

import json
import sys
import argparse
import warnings
warnings.filterwarnings("ignore")

import numpy as np
import requests

try:
    import tensorflow as tf
    tf.get_logger().setLevel("ERROR")
    from tensorflow.keras.models import Sequential
    from tensorflow.keras.layers import LSTM, Dense, Dropout
    from tensorflow.keras.callbacks import EarlyStopping
    USE_LSTM = True
except Exception:
    USE_LSTM = False

MOCK_SEZONSAL_2025 = [
    {"ay": 1,  "girisToplam": 9_200_000,  "cikisToplam": 7_800_000},
    {"ay": 2,  "girisToplam": 8_100_000,  "cikisToplam": 6_900_000},
    {"ay": 3,  "girisToplam": 11_500_000, "cikisToplam": 9_200_000},
    {"ay": 4,  "girisToplam": 13_200_000, "cikisToplam": 10_800_000},
    {"ay": 5,  "girisToplam": 14_800_000, "cikisToplam": 12_100_000},
    {"ay": 6,  "girisToplam": 16_300_000, "cikisToplam": 13_500_000},
    {"ay": 7,  "girisToplam": 15_600_000, "cikisToplam": 12_900_000},
    {"ay": 8,  "girisToplam": 14_200_000, "cikisToplam": 11_700_000},
    {"ay": 9,  "girisToplam": 12_800_000, "cikisToplam": 10_400_000},
    {"ay": 10, "girisToplam": 11_100_000, "cikisToplam": 9_200_000},
    {"ay": 11, "girisToplam": 10_300_000, "cikisToplam": 8_600_000},
    {"ay": 12, "girisToplam": 17_500_000, "cikisToplam": 15_200_000},
]

MOCK_SEZONSAL_2026 = [
    {"ay": 1, "girisToplam": 9_800_000,  "cikisToplam": 8_100_000},
    {"ay": 2, "girisToplam": 8_700_000,  "cikisToplam": 7_200_000},
    {"ay": 3, "girisToplam": 12_100_000, "cikisToplam": 9_800_000},
    {"ay": 4, "girisToplam": 14_100_000, "cikisToplam": 11_300_000},
    {"ay": 5, "girisToplam": 15_600_000, "cikisToplam": 12_800_000},
]

AYLAR_TR = ["Ocak","Subat","Mart","Nisan","Mayis","Haziran",
            "Temmuz","Agustos","Eylul","Ekim","Kasim","Aralik"]


def fetch_sezonsal(api_base):
    try:
        r = requests.get(f"{api_base}/api/sezonsal", timeout=10)
        r.raise_for_status()
        return r.json()
    except Exception as e:
        print(f"[WARN] API erisilemedii: {e}", file=sys.stderr)
        return None


def build_series(sezonsal_data, mock=False):
    if mock or sezonsal_data is None:
        rows_2025 = MOCK_SEZONSAL_2025
        rows_2026 = MOCK_SEZONSAL_2026
    else:
        rows_2025 = sezonsal_data.get("aylik", {}).get("2025", [])
        rows_2026 = sezonsal_data.get("aylik", {}).get("2026", [])

    series = []
    for r in rows_2025:
        series.append({
            "yil": 2025,
            "ay": r["ay"],
            "giris": float(r.get("girisToplam", 0)),
            "cikis": float(r.get("cikisToplam", 0)),
        })
    for r in rows_2026:
        series.append({
            "yil": 2026,
            "ay": r["ay"],
            "giris": float(r.get("girisToplam", 0)),
            "cikis": float(r.get("cikisToplam", 0)),
        })
    return series


def normalize(arr):
    mn, mx = arr.min(), arr.max()
    if mx - mn < 1e-9:
        return arr, mn, mx
    return (arr - mn) / (mx - mn), mn, mx


def denormalize(arr, mn, mx):
    return arr * (mx - mn) + mn


def make_sequences(data, lookback=3):
    X, y = [], []
    for i in range(len(data) - lookback):
        X.append(data[i: i + lookback])
        y.append(data[i + lookback])
    return np.array(X), np.array(y)


def train_lstm(X_train, y_train, epochs=50):
    model = Sequential([
        LSTM(64, return_sequences=True, input_shape=(X_train.shape[1], X_train.shape[2])),
        Dropout(0.2),
        LSTM(32),
        Dropout(0.2),
        Dense(y_train.shape[1]),
    ])
    model.compile(optimizer="adam", loss="mse")
    es = EarlyStopping(patience=10, restore_best_weights=True, verbose=0)
    # FIX: verbose=0 (stdout'u kirletmemesi icin)
    history = model.fit(
        X_train, y_train,
        epochs=epochs,
        batch_size=4,
        validation_split=0.15,
        callbacks=[es],
        verbose=0,
    )
    final_loss = float(history.history["loss"][-1])
    actual_epochs = len(history.history["loss"])
    return model, final_loss, actual_epochs


def train_linear(data_norm, lookback=3):
    from sklearn.linear_model import LinearRegression
    X, y = make_sequences(data_norm, lookback)
    Xf = X.reshape(X.shape[0], -1)
    model = LinearRegression().fit(Xf, y)
    return model


def predict_linear(model, last_window, n_months, lookback=3):
    window = last_window.copy()
    preds = []
    for _ in range(n_months):
        xf = window.reshape(1, -1)
        p = model.predict(xf)[0]
        preds.append(p)
        window = np.vstack([window[1:], p])
    return np.array(preds)


def forecast(series, n_months=3, lookback=3):
    uyarilar = []

    giris = np.array([r["giris"] for r in series], dtype=float)
    cikis = np.array([r["cikis"] for r in series], dtype=float)

    if len(giris) < lookback + 1:
        uyarilar.append(f"Yeterli veri yok (en az {lookback+1} ay gerekli).")
        return [], {"error": "yetersiz_veri"}, uyarilar

    giris_norm, g_mn, g_mx = normalize(giris)
    cikis_norm, c_mn, c_mx = normalize(cikis)
    data_norm = np.column_stack([giris_norm, cikis_norm])

    model_bilgisi = {
        "yontem": "LSTM" if USE_LSTM else "LinearRegression (fallback)",
        "lookback": lookback,
        "veri_ayi": len(series),
        "epochs": None,
        "loss": None,
    }

    if USE_LSTM:
        X, y = make_sequences(data_norm, lookback)
        model, loss, epochs = train_lstm(X, y)
        model_bilgisi["epochs"] = epochs
        model_bilgisi["loss"] = round(loss, 6)

        window = data_norm[-lookback:].reshape(1, lookback, 2)
        preds_norm = []
        for _ in range(n_months):
            p = model.predict(window, verbose=0)[0]
            preds_norm.append(p)
            window = np.concatenate([window[:, 1:, :], p.reshape(1, 1, 2)], axis=1)
        preds_norm = np.array(preds_norm)
    else:
        lin_model = train_linear(data_norm, lookback)
        last_window = data_norm[-lookback:]
        preds_norm = predict_linear(lin_model, last_window, n_months, lookback)
        model_bilgisi["epochs"] = "N/A"
        model_bilgisi["loss"] = "N/A"

    preds_giris = denormalize(preds_norm[:, 0], g_mn, g_mx)
    preds_cikis = denormalize(preds_norm[:, 1], c_mn, c_mx)
    preds_giris = np.maximum(preds_giris, 0)
    preds_cikis = np.maximum(preds_cikis, 0)

    last = series[-1]
    tahmin = []
    yil, ay = last["yil"], last["ay"]
    for i in range(n_months):
        ay += 1
        if ay > 12:
            ay = 1
            yil += 1
        g = round(float(preds_giris[i]))
        c = round(float(preds_cikis[i]))
        tahmin.append({
            "ay_label": f"{AYLAR_TR[ay-1]} {yil}",
            "yil": yil,
            "ay": ay,
            "giris": g,
            "cikis": c,
            "net": g - c,
        })

    for t in tahmin:
        if t["net"] < 0:
            uyarilar.append(
                f"{t['ay_label']} ayinda nakit acigi tahmini: {abs(t['net']):,.0f} TL"
            )

    # FIX: uyarilars -> uyarilar (yazim hatasi duzeltildi)
    return tahmin, model_bilgisi, uyarilar


def main():
    parser = argparse.ArgumentParser(description="LSTM Nakit Akisi Tahmin Modulu")
    parser.add_argument("--api",   default="http://localhost:3001", help="API base URL")
    parser.add_argument("--mock",  action="store_true",             help="Mock veri kullan")
    parser.add_argument("--n",     type=int, default=3,             help="Tahmin edilecek ay sayisi")
    args = parser.parse_args()

    if args.mock:
        sezonsal = None
    else:
        sezonsal = fetch_sezonsal(args.api)
        if sezonsal is None:
            args.mock = True

    series = build_series(sezonsal, mock=args.mock)
    tahmin, model_bilgisi, uyarilar = forecast(series, n_months=args.n)

    sonuc = {
        "tahmin": tahmin,
        "model_bilgisi": model_bilgisi,
        "uyarilar": uyarilar,
        "veri_kaynak": "mock" if args.mock else "api",
        "analiz_edilen_ay": len(series),
    }
    # FIX: sadece JSON yaz, baska hicbir print yok (stdout temiz olmali)
    print(json.dumps(sonuc, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()