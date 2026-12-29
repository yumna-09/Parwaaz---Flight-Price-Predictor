"""Parwaaz web server. ML logic model.py mein hai (unchanged)."""
import base64
import hashlib
import json
import os
import re
import time
import urllib.request
import webbrowser
from threading import Timer

import pandas as pd
from flask import Flask, Response, jsonify, request, send_from_directory

from model import BASE, load_data, train, TIMES, STOPS

ENV = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
if os.path.exists(ENV):
    for line in open(ENV, encoding="utf-8-sig"):
        k, sep, v = line.strip().partition("=")
        v = v.strip().strip("\"'")
        if sep and v and not k.startswith("#"):
            os.environ.setdefault(k.strip(), v)

app = Flask(__name__, static_folder="static", static_url_path="/static")
app.config.update(MAX_CONTENT_LENGTH=32 * 1024, SEND_FILE_MAX_AGE_DEFAULT=3600)
HITS = {}  # chat rate limit: IP -> pichle 60 second ke requests
print("Model train ho raha hai, thora intezar karein...")
df, REAL = load_data()
M = train(df)


def uniq(col, order=None):
    values = set(df[col])
    return [v for v in order if v in values] if order else sorted(values)


OPT = {"airline": uniq("airline"), "source_city": uniq("source_city"), "destination_city": uniq("destination_city"),
       "departure_time": uniq("departure_time", TIMES), "arrival_time": uniq("arrival_time", TIMES),
       "stops": uniq("stops", STOPS), "class": uniq("class", ["Economy", "Business"])}
MAX_DAYS = int(df.days_left.max())


def predict(rows):
    return M["pipe"].predict(pd.DataFrame(rows))


def averages(col):
    g = df.groupby(col).price.mean().sort_values()
    return [{"name": str(k), "value": round(float(v))} for k, v in g.items()]


@app.get("/api/meta")
def meta():
    heat = df.pivot_table(index="source_city", columns="destination_city", values="price", aggfunc="mean")
    sample = M["test"].sample(min(400, len(M["test"])), random_state=0)
    return jsonify(
        options=OPT, maxDays=MAX_DAYS, real=REAL, currency="PKR",
        stats={"records": len(df), "average": round(float(df.price.mean())),
               "routes": len(df[["source_city", "destination_city"]].drop_duplicates())},
        averages={c: averages(c) for c in ["airline", "source_city", "departure_time", "stops", "class"]},
        heat={"rows": list(heat.index), "cols": list(heat.columns),
              "values": [[None if pd.isna(v) else round(float(v)) for v in r] for r in heat.values]},
        best=M["best"], scores=M["scores"].to_dict("records"),
        importance=[{"name": r.Feature, "value": float(r.Importance)} for r in M["importance"].itertuples()][::-1],
        sample=[[round(float(a)), round(float(p))] for a, p in sample.values])


@app.post("/api/predict")
def api_predict():
    data = request.get_json(silent=True) or {}
    try:
        q = {k: data[k] for k in OPT}
        if any(q[k] not in OPT[k] for k in OPT):
            raise ValueError("Form mein koi value ghalat hai.")
        if q["source_city"] == q["destination_city"]:
            raise ValueError("Do alag shehar chunein.")
        q["days_left"] = int(data["days_left"])
        pax = int(data.get("passengers", 1))
        if not (1 <= q["days_left"] <= MAX_DAYS and 1 <= pax <= 9):
            raise ValueError("Days ya passengers range se bahar hain.")
        if data.get("duration"):
            q["duration"] = float(data["duration"])
        else:
            route = df[(df.source_city == q["source_city"]) & (df.destination_city == q["destination_city"])]
            same = route[route.stops == q["stops"]]
            med = (same if len(same) else route if len(route) else df).duration.median()
            q["duration"] = round(float(med), 2)
        if not 0.5 <= q["duration"] <= 50:
            raise ValueError("Duration 0.5 se 50 ghante ke darmiyan rakhein.")
    except (KeyError, TypeError, ValueError) as e:
        return jsonify(error=str(e) if isinstance(e, ValueError) else "Form poora bharein."), 400

    price = float(predict([q])[0])
    future = [float(v) for v in predict([{**q, "days_left": d} for d in range(1, q["days_left"] + 1)])]
    airlines = sorted(({"name": a, "value": round(float(v))} for a, v in
                       zip(OPT["airline"], predict([{**q, "airline": a} for a in OPT["airline"]]))), key=lambda r: r["value"])
    slots = [{"name": t, "value": round(float(v))} for t, v in
             zip(OPT["departure_time"], predict([{**q, "departure_time": t} for t in OPT["departure_time"]]))]
    avg = df[(df.source_city == q["source_city"]) & (df.destination_city == q["destination_city"])
             & (df["class"] == q["class"])].price.mean()
    best = min(range(len(future)), key=future.__getitem__)
    return jsonify(query=q, passengers=pax, price=round(price), total=round(price) * pax,
                   low=round(price * float(M["band"][0])), high=round(price * float(M["band"][1])),
                   future=[round(v) for v in future], bestDay=best + 1, saving=round(max(price - future[best], 0)),
                   airlines=airlines, slots=slots, routeAverage=None if pd.isna(avg) else round(float(avg)))


@app.get("/api/budget")
def budget():
    home = request.args.get("home")
    limit = request.args.get("budget", type=float)
    days = request.args.get("days", type=int)
    if home not in OPT["source_city"] or limit is None or days is None or not 1 <= days <= MAX_DAYS:
        return jsonify(error="City, budget aur days sahi likhein."), 400
    base = df[(df.source_city == home) & (df["class"] == "Economy") & (df.stops == "zero")]
    if not len(base):
        return jsonify(rows=[], cheapest=None)
    combos = base.groupby(["destination_city", "airline"], as_index=False).agg(
        duration=("duration", "median"), departure_time=("departure_time", "first"), arrival_time=("arrival_time", "first"))
    rows = combos.assign(source_city=home, stops="zero", days_left=days, **{"class": "Economy"})
    rows["price"] = M["pipe"].predict(rows).round()
    top = rows.sort_values("price").drop_duplicates("destination_city")
    cheapest = float(top.price.min())
    top = top[top.price <= limit]
    return jsonify(rows=top[["destination_city", "airline", "duration", "price"]].to_dict("records"), cheapest=cheapest)


@app.post("/api/chat")
def chat():
    key = os.environ.get("GROQ_API_KEY")
    if not key:
        return jsonify(error="GROQ_API_KEY set nahi hai."), 503
    now = time.time()
    hits = [t for t in HITS.get(request.remote_addr, []) if now - t < 60]
    if len(hits) >= 10:
        return jsonify(error="Thora ruk kar dobara poochein."), 429
    HITS[request.remote_addr] = hits + [now]
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="Sawal sahi format mein bhejein."), 400
    system = ("You are Parwaaz assistant on a student flight fare estimator that does not sell tickets. "
              "Reply briefly in the user's language (English or Roman Urdu). Site: Predict fare form, seat view, "
              "budget finder, plan trip, history with CSV download. Never invent prices; use only this estimate: "
              + str(data.get("fact", ""))[:300])
    try:
        msgs = [{"role": m["role"], "content": str(m["content"])[:600]} for m in data["messages"][-8:] if m["role"] in ("user", "assistant")]
        body = {"model": os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b"), "max_completion_tokens": 900,
                "messages": [{"role": "system", "content": system}, *msgs]}
        req = urllib.request.Request("https://api.groq.com/openai/v1/chat/completions", json.dumps(body).encode(),
                                     {"Authorization": f"Bearer {key}", "Content-Type": "application/json", "User-Agent": "parwaaz"})
        with urllib.request.urlopen(req, timeout=20) as res:
            return jsonify(reply=json.load(res)["choices"][0]["message"]["content"])
    except Exception as e:
        app.logger.warning("Groq: %s", e)
        return jsonify(error="Assistant abhi available nahi."), 502


def base_url():
    return os.environ.get("SITE_URL", request.url_root).rstrip("/")


@app.get("/")
def home_page():
    html = open(os.path.join(app.static_folder, "index.html"), encoding="utf-8").read()
    return Response(html.replace("{{BASE}}", base_url()), mimetype="text/html")


@app.get("/robots.txt")
def robots():
    return Response(f"User-agent: *\nAllow: /\nSitemap: {base_url()}/sitemap.xml\n", mimetype="text/plain")


@app.get("/sitemap.xml")
def sitemap():
    return Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                    f"<url><loc>{base_url()}/</loc></url></urlset>", mimetype="application/xml")


CSP = ("default-src 'self'; script-src 'self' {hashes}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
       "font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")


def inline_hashes(html):
    blocks = re.findall(r"<script(?: type=\"(?:importmap|module)\")?>(.*?)</script>", html, re.S)
    return " ".join("'sha256-" + base64.b64encode(hashlib.sha256(b.encode()).digest()).decode() + "'" for b in blocks if b)


@app.after_request
def secure(res):
    with open(os.path.join(app.static_folder, "index.html"), encoding="utf-8") as f:
        res.headers["Content-Security-Policy"] = CSP.format(hashes=inline_hashes(f.read()))
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "DENY"
    res.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    res.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return res


@app.after_request
def save_quote(res):
    """Har quote quotes.csv mein save hota hai (project requirement)."""
    if request.path == "/api/predict" and res.status_code == 200:
        d = res.get_json()
        row = {**d["query"], "passengers": d["passengers"], "price_pkr": d["price"], "total_pkr": d["total"]}
        path = BASE / "quotes.csv"
        pd.DataFrame([row]).to_csv(path, mode="a", header=not path.exists(), index=False)
    return res


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    if not os.environ.get("NO_BROWSER"):
        Timer(1, webbrowser.open, [f"http://127.0.0.1:{port}"]).start()
    app.run(port=port)
