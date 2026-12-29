"""Required experiments. Chalayein: python experiments.py (poora dataset use hota hai)."""
import json
import numpy as np, pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LinearRegression, Ridge, Lasso
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler, PolynomialFeatures
from model import BASE, CAT, NUM, INR_TO_PKR, make_demo_data

path = BASE / "data" / "flights.csv"
real = path.exists()
df = pd.read_csv(path)[CAT + NUM + ["price"]].dropna() if real else make_demo_data()
if "Delhi" in set(df.source_city):
    df["price"] *= INR_TO_PKR
tr, te = train_test_split(df, test_size=0.2, random_state=42)

def score(name, model, cols):
    model.fit(tr[cols], tr.price)
    p = model.predict(te[cols])
    return {"model": name, "R2": r2_score(te.price, p), "MAE": mean_absolute_error(te.price, p),
            "RMSE": mean_squared_error(te.price, p) ** 0.5}

def encoded(est):
    prep = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore"), CAT),
                              ("num", StandardScaler(), NUM)])
    return make_pipeline(prep, est)

one = [score("Linear", encoded(LinearRegression()), CAT + NUM)]
for a in [0.1, 1, 10, 100]:
    one.append(score(f"Ridge alpha={a}", encoded(Ridge(alpha=a)), CAT + NUM))
    one.append(score(f"Lasso alpha={a}", encoded(Lasso(alpha=a, max_iter=5000)), CAT + NUM))

lin = make_pipeline(StandardScaler(), LinearRegression())
poly = make_pipeline(PolynomialFeatures(2, include_bias=False), StandardScaler(), LinearRegression())
two = [score("Linear", lin, NUM), score("Polynomial degree 2", poly, NUM)]

days = sorted(int(d) for d in df.days_left.unique())
grid = pd.DataFrame({"duration": df.duration.median(), "days_left": days})[NUM]
curve = {"days": days, "actual": df.groupby("days_left").price.mean().reindex(days).round().tolist(),
         "linear": lin.predict(grid).round().tolist(), "poly": poly.predict(grid).round().tolist()}

out = {"real": real, "rows": len(df), "one": one, "two": two, "curve": curve}
(BASE / "static" / "experiments.js").write_text("export default " + json.dumps(out))
table = lambda rows: pd.DataFrame(rows).round(3).to_csv(sep="|", index=False).strip().split("\n")
md = lambda rows: "\n".join(["|" + table(rows)[0] + "|", "|---|---|---|---|"] + ["|" + r + "|" for r in table(rows)[1:]])
a = curve["actual"]
text = (f"# Experiment results\n\nData: {'real CSV' if real else 'SYNTHETIC demo data'}, {len(df):,} rows. Prices in PKR.\n\n"
        f"## 1. Linear vs Ridge vs Lasso\n\n{md(one)}\n\nBest by RMSE: {min(one, key=lambda r: r['RMSE'])['model']}\n\n"
        f"## 2. Linear vs Polynomial (days_left, duration)\n\n{md(two)}\n\n"
        f"Average price {days[0]} day(s) before departure: {a[0]:,.0f}; {days[-1]} days before: {a[-1]:,.0f}.\n"
        f"Actual average is highest {max(zip(a, days))[1]} days before departure ({max(a):,.0f}). The difference between Linear, Ridge and Lasso is very small.\n"
        "A straight line can only rise or fall at one constant rate. Degree 2 can bend, so it can follow "
        "a price rise near the flight date. Low R2 here is expected: airline and class are left out.\n")
(BASE / "EXPERIMENTS.md").write_text(text)
print(text)
