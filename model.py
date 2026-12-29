"""Data loading, training and prediction."""
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor, HistGradientBoostingRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

BASE = Path(__file__).parent
CAT = ["airline", "source_city", "destination_city", "departure_time", "arrival_time", "stops", "class"]
NUM = ["duration", "days_left"]
TIMES = ["Early_Morning", "Morning", "Afternoon", "Evening", "Night", "Late_Night"]
STOPS = ["zero", "one", "two_or_more"]
INR_TO_PKR = 2.98  # rate 27 Dec 2026; badal sakte hain
# city: (latitude, longitude)
CITIES = {"Karachi": (24.9, 67.0), "Lahore": (31.5, 74.4), "Islamabad": (33.7, 73.1),
          "Peshawar": (34.0, 71.5), "Quetta": (30.2, 67.0), "Multan": (30.2, 71.4),
          "Dubai": (25.2, 55.3), "Jeddah": (21.5, 39.2), "Istanbul": (41.0, 29.0)}
AIRLINES = {"PIA": 1.0, "Airblue": 0.95, "AirSial": 0.97, "Serene Air": 0.93, "Fly Jinnah": 0.85}


def distance_km(a, b):
    (y1, x1), (y2, x2) = np.radians(CITIES[a]), np.radians(CITIES[b])
    h = np.sin((y2 - y1) / 2) ** 2 + np.cos(y1) * np.cos(y2) * np.sin((x2 - x1) / 2) ** 2
    return 12742 * np.arcsin(np.sqrt(h))


def make_demo_data(n=20000, seed=42):
    """Synthetic fares (PKR). Realistic patterns, but NOT real market prices."""
    rng = np.random.default_rng(seed)
    rows = []
    for _ in range(n):
        src, dst = rng.choice(list(CITIES), 2, replace=False)
        airline = rng.choice(list(AIRLINES))
        stops = rng.choice(STOPS, p=[0.65, 0.27, 0.08])
        cls = rng.choice(["Economy", "Business"], p=[0.82, 0.18])
        dep, arr = rng.choice(TIMES, 2)
        days = int(rng.integers(1, 61))
        km = distance_km(src, dst)
        dur = km / 700 + 0.5 + STOPS.index(stops) * rng.uniform(1.5, 4)
        price = (7000 + km * 14) * AIRLINES[airline]
        price *= 1 + 0.9 * np.exp(-days / 9)
        price *= {"zero": 1, "one": 0.93, "two_or_more": 0.88}[stops]
        price *= {"Early_Morning": .94, "Morning": 1.07, "Afternoon": 1, "Evening": 1.09,
                  "Night": .97, "Late_Night": .88}[dep]
        price *= (2.7 if cls == "Business" else 1) * rng.lognormal(0, 0.08)
        rows.append([airline, src, dst, dep, arr, stops, cls, round(dur, 2), days, round(price, -1)])
    return pd.DataFrame(rows, columns=CAT + NUM + ["price"])


def load_data():
    """Use real data if the user adds data/flights.csv, otherwise demo data."""
    path = BASE / "data" / "flights.csv"
    if path.exists():
        df = pd.read_csv(path)
        missing = set(CAT + NUM + ["price"]) - set(df.columns)
        if missing:
            raise ValueError(f"flights.csv mein ye columns missing hain: {sorted(missing)}")
        df = df[CAT + NUM + ["price"]].dropna()
        if "Delhi" in set(df.source_city):  # Kaggle Indian data: INR to PKR
            df["price"] = df["price"] * INR_TO_PKR
        return df.sample(min(len(df), 30000), random_state=1), True
    return make_demo_data(), False


def train(df):
    X, y = df[CAT + NUM], df["price"]
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, random_state=42)
    candidates = {
        "Linear (Ridge)": Ridge(),
        "Random Forest": RandomForestRegressor(n_estimators=80, min_samples_leaf=3, n_jobs=-1, random_state=0),
        "Gradient Boosting": HistGradientBoostingRegressor(max_iter=350, learning_rate=0.08, random_state=0),
    }
    scores, fitted = [], {}
    for name, est in candidates.items():
        pipe = Pipeline([
            ("prep", ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CAT)],
                                       remainder="passthrough")),
            ("model", est)]).fit(Xtr, ytr)
        pred = pipe.predict(Xte)
        fitted[name] = (pipe, pred)
        scores.append({"Model": name, "R2": r2_score(yte, pred), "MAE": mean_absolute_error(yte, pred),
                       "RMSE": mean_squared_error(yte, pred) ** 0.5})
    scores = pd.DataFrame(scores).sort_values("R2", ascending=False)
    best = scores.iloc[0]["Model"]
    pipe, pred = fitted[best]
    ratio = yte.to_numpy() / np.maximum(pred, 1)
    imp = permutation_importance(pipe, Xte[:1000], yte[:1000], n_repeats=3, random_state=0)
    return {"pipe": pipe, "best": best, "scores": scores,
            "band": (np.quantile(ratio, 0.1), np.quantile(ratio, 0.9)),
            "test": pd.DataFrame({"Actual": yte.to_numpy(), "Predicted": pred}),
            "importance": pd.DataFrame({"Feature": CAT + NUM, "Importance": imp.importances_mean}).sort_values("Importance")}
