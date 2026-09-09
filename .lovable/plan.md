# GP-EnergyX Machine Learning: Prediction + Anomaly Detection

## Current state

No machine learning exists in the project today. What is there now is rule-based statistics: percentile risk scoring, peer-median comparison, and a median-absolute-deviation anomaly flag on the GP monthly trends page. No Random Forest, no Isolation Forest, no saved model files.

Only two billing months are loaded: JUL/26 and AUG/26. Real month-ahead prediction needs the January–June files you have. The plan below is built so the prediction page works with what is loaded and gets stronger automatically as each extra month is added.

## Phase 1 — Consumption / bill prediction (Random Forest)

- Build the monthly panel: one row per service per month, ordered chronologically.
- Features per row: previous month units, previous bill, previous arrears and dues, sanctioned load, power factor, recorded maximum demand, service type (Water Works / Street Light), month index, Gram Panchayat and Mandal averages.
- Target: next month's units (with bill as a switchable second target).
- Chronological split: earliest months train, the latest month is held out for testing — no shuffling.
- Random Forest regression implemented in TypeScript (bagged CART trees, random feature subset per split), trained in the browser from the loaded months and cached.
- Accuracy shown as MAE, RMSE and R², plus a baseline ("same as last month") so the user can see the model beats the naive guess.
- Feature importance bar chart.
- Actual vs predicted scatter, per-GP forecast table, and next-month forecast per Gram Panchayat and per service, exportable to CSV.
- Model is retrained on demand and the trained model can be downloaded as JSON.

## Phase 2 — Anomaly detection (Isolation Forest)

- Feature matrix per service: units, KVAH, load, power factor, maximum demand, bill, arrears, plus units-per-kW.
- Isolation Forest implemented in TypeScript: random isolation trees, path-length anomaly score with the standard normalisation.
- Every service gets a 0–1 anomaly score and a normal / unusual label at a tunable contamination rate.
- Ranked investigation list: Gram Panchayat, service number, WW/SL, units, bill, PF, load, score — sortable, searchable, CSV exportable, row click opens the existing service profile.
- Charts: anomaly score distribution, and units vs bill scatter with normal versus unusual points.
- Cross-check against the existing rule-based flags so agreement between the two is visible.

## Pages and navigation

- New page **Consumption Forecast** (`/forecast`) for Phase 1.
- New page **Anomaly Detection** (`/anomalies`) for Phase 2.
- Both respect the existing location and service-type filters, and both carry their own page titles and descriptions.
- Sidebar gains an "Machine Learning" group with the two pages.

## Python training scripts (separate files)

A standalone `ml/` folder holds the real scikit-learn work, kept independent of the dashboard:

- `ml/data_prep.py` — load the Excel files with pandas, inspect rows/columns/dtypes, clean missing values, duplicates and invalid numbers, and build the chronological monthly panel.
- `ml/train_random_forest.py` — build features and the next-month target, chronological train/test split, `RandomForestRegressor.fit`, predict, report MAE / RMSE / R², print feature importance, plot actual vs predicted, and `joblib.dump(model, "gp_energyx_random_forest.pkl")`.
- `ml/train_isolation_forest.py` — build the feature matrix, `IsolationForest.fit`, predict labels and `score_samples`, rank the most unusual services with GP / service / WW-SL / KWH / bill / PF / load, plot the score distribution and KWH-vs-bill scatter, and `joblib.dump(model, "gp_energyx_isolation_forest.pkl")`.
- `ml/requirements.txt` and a short `ml/README.md` with the run commands.
- Both scripts also write their results to JSON (`src/data/ml-forecast.json`, `src/data/ml-anomalies.json`) so the dashboard can display the scikit-learn output directly, alongside the live in-browser models.

## Technical notes

- Both algorithms are written from scratch in TypeScript under `src/lib/ml/` (`random-forest.ts`, `isolation-forest.ts`, `dataset.ts`, `metrics.ts`) — no Python at runtime, no backend, no new dependencies.
- Training runs in a Web Worker so the UI stays responsive on ~2,000 services × N months; results cached in memory per filter+month selection.
- Deterministic seeded randomness so results are reproducible between reloads.
- Trained models can be exported as JSON (the browser equivalent of the `.pkl` files) from each page.

## What is needed from you

Upload the January–June 2026 GP files. With Jul + Aug only, the forecast page trains on a single transition and its accuracy figures will be weak; the anomaly page is fully usable today.
