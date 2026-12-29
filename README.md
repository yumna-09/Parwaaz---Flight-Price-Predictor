# ✈️ Parwaaz: Flight Ticket Price Prediction

* **Project:** Parwaaz - Flight Ticket Price Prediction
* **Team:** Yumna Kashif (AI-241060), Fatima Ali (AI-241022), Fatima Ashraf (AI-241038)
* **Project Type:** Interactive Machine Learning Web Application
* **Built With:** Python, scikit-learn, Flask, HTML, CSS, JavaScript, Three.js
* **Status:** Completed

> *Har safar ki sahi qeemat.* A student project that estimates airline ticket prices from the details of a trip and shows how the fare changes as the flight date gets closer.

## 🔗 Project Links

| Resource | Link |
|---|---|
| Live Demo | [parwaaz.pythonanywhere.com](https://parwaaz.pythonanywhere.com) |
| Dataset | [Flight Price Prediction (Kaggle)](https://www.kaggle.com/datasets/shubhambathwal/flight-price-prediction) |

## Overview

The user enters an airline, source city, destination city, departure time, number of stops, class and days left before departure. Parwaaz returns an estimated ticket price with a likely range, and saves the quote to a CSV file.

Parwaaz does **not** sell tickets. Its figures are estimates based on historical data, not live fares.

## Features

| Section | What it does |
|---|---|
| Fare estimate | Predicts the price and compares airlines, departure times and days left |
| Budget finder | Lists destinations that fit a given budget |
| Trip planner | Plans a trip with a route map |
| Market trends | Shows average fares and a route heatmap |
| Model accuracy | Shows actual vs predicted prices and the main price factors |
| History | Keeps past quotes and downloads them as CSV |
| Assistant | Chatbot for questions about the site (needs a Groq API key) |

The interface has a 3D aircraft, a boarding animation in the footer, clear glass surfaces, colour themes and a mobile layout.

## Dataset

| Item | Detail |
|---|---|
| Source | EaseMyTrip flight data, published on Kaggle |
| Size | 300,153 rows |
| Period | 11 February to 31 March 2022 |
| Coverage | Flights between six Indian metro cities |
| Target | `price`, converted from INR to PKR at 1 INR = 2.98 PKR |

**Inputs:** airline, source city, destination city, departure time, arrival time, stops, class, duration, days left. When the user does not give arrival time or duration, the app fills them in.

## Machine Learning

### Required Experiments (all 300,153 rows)

**1. Linear vs Ridge vs Lasso** on the same encoded and scaled features, with alpha values 0.1, 1, 10 and 100.

| Model | R² | MAE (PKR) | RMSE (PKR) |
|---|---|---|---|
| Linear | 0.911 | 13,569 | 20,150 |
| Ridge (alpha 100) | 0.911 | 13,564 | 20,150 |
| Lasso (alpha 100) | 0.911 | 13,434 | 20,193 |

The three models perform almost the same. Regularisation makes little difference here.

**2. Linear vs Polynomial (degree 2)** using only `days_left` and `duration`.

| Model | R² | MAE (PKR) | RMSE (PKR) |
|---|---|---|---|
| Linear | 0.050 | 57,005 | 65,931 |
| Polynomial (degree 2) | 0.086 | 55,886 | 64,678 |

The polynomial model can bend, so it follows the price rise near the flight date better. R² is low in both because airline and class are left out.

### Application Models (30,000-row sample, 80/20 split)

| Model | R² | MAE (PKR) | RMSE (PKR) |
|---|---|---|---|
| **Random Forest** | **0.975** | **5,710** | **10,663** |
| Gradient Boosting | 0.970 | 6,733 | 11,584 |
| Ridge | 0.911 | 13,573 | 20,114 |

The Flask app uses **Random Forest**. The static build uses **Gradient Boosting**, because the Random Forest is too large to run in a browser.

Travel class is by far the strongest price factor, followed by duration and airline.

### Sample Prediction

IndiGo, Delhi to Mumbai, non-stop, Economy, morning departure, afternoon arrival, 15 days before the flight:

- **Estimated price:** PKR 8,444
- **Likely range:** PKR 6,775 to 10,091

## Technology Stack

| Category | Technology |
|---|---|
| Data and ML | pandas, NumPy, scikit-learn |
| Backend | Flask |
| Frontend | HTML5, CSS3, JavaScript |
| 3D | Three.js |
| Chatbot | Groq API |
| Static build | esbuild |

## Project Structure

```
parwaaz/
├── server.py            Flask server and API
├── model.py             Data loading and model training
├── experiments.py       Required experiments
├── build.py             Static build into dist/
├── Start_Windows.bat    One-click start on Windows
├── Start_Mac.command    One-click start on macOS
├── package.json
├── data/flights.csv     Dataset
├── static/              Page, styles, scripts and fonts
└── dist/                Ready static website
```

## Run Locally

Install [Python 3](https://python.org), then either double-click `Start_Windows.bat` / `Start_Mac.command`, or run:

```bash
pip install flask pandas numpy "scikit-learn>=1.4"
python server.py
```

Then open `http://127.0.0.1:5000`.

To run the experiments:

```bash
python experiments.py
```

## Deployment

| Option | What works |
|---|---|
| Netlify (upload the `dist` folder) | Website and in-browser predictions. No chatbot, no server-side CSV. |
| Render (Python web service) | Everything, including Random Forest and the chatbot |

Render settings:

```
Build:  pip install flask pandas numpy "scikit-learn>=1.4" gunicorn
Start:  gunicorn server:app --workers 1 --timeout 600
```

Set `GROQ_API_KEY` as an environment variable for the chatbot. Never commit the key to the repository. On Render's free service, `quotes.csv` is not stored permanently.

## Limitations

- The data covers Indian domestic flights from early 2022, so prices do not reflect Pakistani routes or current fares.
- PKR values use one fixed exchange rate.
- Holidays, fuel prices and seat availability are not included.
- Estimates support planning only and are not a booking or a price guarantee.

## AI-Assisted Development

This project was built with AI assistance for coding, debugging and interface design.
