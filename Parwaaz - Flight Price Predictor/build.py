"""Model train karke dist/index.html banata hai (Netlify ke liye, server ki zaroorat nahi).
Data badalne ke baad dobara chalayein:  pip install flask pandas numpy scikit-learn  &&  npm install  &&  python build.py"""
import base64, json, os, re, shutil, subprocess
from pathlib import Path
import numpy as np
import pandas as pd
import server  # model.py se training; wahi meta response
from model import CAT, NUM

B = Path(__file__).parent
S, D = B / "static", B / "dist"
D.mkdir(exist_ok=True)
df, M = server.df, server.M
pipe = M["pipe"]
model = pipe.named_steps["model"]
if type(model).__name__ != "HistGradientBoostingRegressor":
    # Random Forest browser ke liye bohot bara hai: dist mein Gradient Boosting use hota hai
    from sklearn.base import clone
    from sklearn.ensemble import HistGradientBoostingRegressor
    from sklearn.inspection import permutation_importance
    from sklearn.model_selection import train_test_split
    Xtr, Xte, ytr, yte = train_test_split(df[CAT + NUM], df.price, test_size=0.2, random_state=42)
    pipe = clone(pipe).set_params(model=HistGradientBoostingRegressor(max_iter=350, learning_rate=0.08, random_state=0)).fit(Xtr, ytr)
    model, pred = pipe.named_steps["model"], pipe.predict(Xte)
    ratio = yte.to_numpy() / np.maximum(pred, 1)
    imp = permutation_importance(pipe, Xte[:1000], yte[:1000], n_repeats=3, random_state=0)
    s = M["scores"]
    M.update(pipe=pipe, best="Gradient Boosting", band=(np.quantile(ratio, 0.1), np.quantile(ratio, 0.9)),
             scores=pd.concat([s[s.Model == "Gradient Boosting"], s[s.Model != "Gradient Boosting"]]),
             test=pd.DataFrame({"Actual": yte.to_numpy(), "Predicted": pred}),
             importance=pd.DataFrame({"Feature": CAT + NUM, "Importance": imp.importances_mean}).sort_values("Importance"))
prep = pipe.named_steps["prep"]
cats = [[str(v) for v in c] for c in prep.named_transformers_["cat"].categories_]
trees = []
for (p,) in model._predictors:
    nodes = []
    for n in p.nodes:
        if n["is_leaf"]:
            nodes.append([float(round(n["value"], 3))])
        else:
            nodes.append([int(n["feature_idx"]), float(n["num_threshold"]), int(n["left"]), int(n["right"])])
    trees.append(nodes)

med = lambda cols: {"|".join(map(str, k if isinstance(k, tuple) else (k,))): round(float(v), 2)
                    for k, v in df.groupby(cols).duration.median().items()}
base = df[(df["class"] == "Economy") & (df.stops == "zero")]
combos = base.groupby(["source_city", "destination_city", "airline"], as_index=False).agg(
    duration=("duration", "median"), departure_time=("departure_time", "first"), arrival_time=("arrival_time", "first"))
with server.app.test_request_context():
    meta = server.meta().get_json()
payload = {
    "meta": meta, "cats": cats, "catCols": CAT,
    "base": float(np.ravel(model._baseline_prediction)[0]), "trees": trees, "band": [float(x) for x in M["band"]],
    "durRouteStops": med(["source_city", "destination_city", "stops"]), "durRoute": med(["source_city", "destination_city"]),
    "durStops": med(["stops"]), "durAll": float(df.duration.median()),
    "routeAvg": {"|".join(k): float(v) for k, v in df.groupby(["source_city", "destination_city", "class"]).price.mean().items()},
    "combos": combos.to_dict("records"),
}

# check data: browser ke jawab Python se match hone chahiye
test = df.sample(300, random_state=3)[CAT + NUM]
(B / "check.json").write_text(json.dumps({"rows": test.to_dict("records"), "expected": pipe.predict(test).tolist()}))

uri = lambda p, mime: f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()
css = (S / "style.css").read_text()
for name in ("head", "body"):
    css = css.replace(f"url(fonts/{name}.woff2)", f"url({uri(S / 'fonts' / (name + '.woff2'), 'font/woff2')})")
tmp = D / "_src"
shutil.copytree(S, tmp, dirs_exist_ok=True)
shutil.copy(S / "engine-local.js", tmp / "engine.js")  # server ki jagah browser wala model
subprocess.run("npx esbuild dist/_src/app.js --bundle --minify --format=iife --log-level=warning "
               "--alias:three=./static/vendor/three.module.js --alias:three/addons=./static/vendor/addons "
               "--outfile=dist/bundle.js", shell=True, check=True, cwd=B)
shutil.rmtree(tmp)
js = (D / "bundle.js").read_text().replace("</script", "<\\/script")
(D / "bundle.js").unlink()

html = (S / "index.html").read_text()
html = re.sub(r'<link rel="(canonical|preload|manifest)"[^>]*>\n?', "", html)
html = re.sub(r'<meta property="og:url"[^>]*>', "", html)
html = re.sub(r'<script type="importmap">.*?</script>\n?', "", html, flags=re.S)
site = os.environ.get("SITE_URL", "").rstrip("/")
html = html.replace("/static/apple-touch-icon.png", uri(S / "apple-touch-icon.png", "image/png"))
html = html.replace("{{BASE}}/static/og.jpg", site + "/og.jpg" if site else "og.jpg").replace('"url":"{{BASE}}/",', f'"url":"{site}/",' if site else "")
if site:
    html = html.replace("</title>", f'</title>\n<link rel="canonical" href="{site}/"><meta property="og:url" content="{site}/">')
html = html.replace("/static/favicon.svg", uri(S / "favicon.svg", "image/svg+xml"))
html = html.replace('<link rel="stylesheet" href="/static/style.css">', f"<style>{css}</style>")
data = json.dumps(payload, separators=(",", ":")).replace("<", "\\u003c")
html = html.replace('<script type="module" src="/static/app.js"></script>',
                    f"<script>window.EARTH='{uri(S / 'earth.jpg', 'image/jpeg')}';window.PARWAAZ={data}</script>\n<script>{js}</script>")
(D / "index.html").write_text(html)
shutil.copy(S / "og.jpg", D / "og.jpg")
if site:
    (D / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{site}/</loc></url></urlset>')
(D / "_headers").write_text("/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n"
                            "  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'\n")
print("dist/index.html", round((D / "index.html").stat().st_size / 1e6, 2), "MB")
