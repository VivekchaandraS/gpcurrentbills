"""
GP-EnergyX — PHASE 1
Random Forest regression: predict next month's KWH (or bill amount).

Run:  python train_random_forest.py [--target kwh|bill]
Out:  gp_energyx_random_forest.pkl
      actual_vs_predicted.png
      ../src/data/ml-forecast.json
"""

from __future__ import annotations

import argparse
import json
import os

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from data_prep import load_panel

HERE = os.path.dirname(os.path.abspath(__file__))
JSON_OUT = os.path.join(HERE, "..", "src", "data", "ml-forecast.json")

FEATURES = [
    "kwh", "kvah", "bill", "arrears", "due", "load", "pf", "rmd",
    "units_per_kw", "is_ww", "month_index", "gp_avg_kwh", "mandal_avg_kwh",
]


def build_supervised(df: pd.DataFrame, target: str) -> pd.DataFrame:
    """Step 4-6: chronological panel -> features at month t, target at t+1."""
    months = sorted(df["month_key"].unique())
    rows = []

    for i in range(len(months) - 1):
        cur = df[df["month_key"] == months[i]].copy()
        nxt = df[df["month_key"] == months[i + 1]][["scno", target]].rename(
            columns={target: "y"}
        )

        cur["units_per_kw"] = np.where(cur["load"] > 0, cur["kwh"] / cur["load"], 0)
        cur["is_ww"] = (cur["sub_cat"].str.upper() == "WW").astype(int)
        cur["month_index"] = i
        cur["gp_avg_kwh"] = cur.groupby("gp")["kwh"].transform("mean")
        cur["mandal_avg_kwh"] = cur.groupby("mandal")["kwh"].transform("mean")

        merged = cur.merge(nxt, on="scno", how="inner")
        merged["transition"] = i
        rows.append(merged)

    panel = pd.concat(rows, ignore_index=True)
    print(f"Supervised rows: {len(panel)} across {len(rows)} month transitions")
    return panel


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", default="kwh", choices=["kwh", "bill"])
    args = ap.parse_args()

    df = load_panel()
    panel = build_supervised(df, args.target)

    # Step 7 — chronological split: last transition is the test set
    last = panel["transition"].max()
    train = panel[panel["transition"] < last]
    test = panel[panel["transition"] == last]

    if train.empty:  # only one transition available
        print("Only one month transition — falling back to a 75/25 service split.")
        cut = int(len(panel) * 0.75)
        train, test = panel.iloc[:cut], panel.iloc[cut:]

    X_train, y_train = train[FEATURES], train["y"]
    X_test, y_test = test[FEATURES], test["y"]
    print(f"Train: {len(X_train)}  Test: {len(X_test)}")

    # Step 8 — train
    model = RandomForestRegressor(
        n_estimators=400,
        max_depth=None,
        min_samples_leaf=2,
        n_jobs=-1,
        random_state=42,
    )
    model.fit(X_train, y_train)

    # Step 9 — predict
    y_pred = model.predict(X_test)
    baseline = X_test["kwh"] if args.target == "kwh" else X_test["bill"]

    # Step 10 — evaluate
    metrics = {
        "target": args.target,
        "mae": float(mean_absolute_error(y_test, y_pred)),
        "rmse": float(np.sqrt(mean_squared_error(y_test, y_pred))),
        "r2": float(r2_score(y_test, y_pred)),
        "baseline_mae": float(mean_absolute_error(y_test, baseline)),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
    }
    print(json.dumps(metrics, indent=2))

    # Step 11 — feature importance
    importance = (
        pd.Series(model.feature_importances_, index=FEATURES)
        .sort_values(ascending=False)
    )
    print("\nFeature importance:\n", importance)

    # Step 12 — visualise
    fig, axes = plt.subplots(1, 2, figsize=(14, 5))
    axes[0].scatter(y_test, y_pred, s=8, alpha=0.5)
    lim = [0, max(float(y_test.max()), float(y_pred.max()))]
    axes[0].plot(lim, lim, "r--", lw=1)
    axes[0].set_xlabel(f"Actual {args.target}")
    axes[0].set_ylabel(f"Predicted {args.target}")
    axes[0].set_title("Actual vs Predicted")
    importance.iloc[::-1].plot.barh(ax=axes[1])
    axes[1].set_title("Feature importance")
    fig.tight_layout()
    fig.savefig(os.path.join(HERE, "actual_vs_predicted.png"), dpi=120)
    print("Saved actual_vs_predicted.png")

    # Next-month forecast from the latest month
    latest_key = df["month_key"].max()
    latest = df[df["month_key"] == latest_key].copy()
    latest["units_per_kw"] = np.where(latest["load"] > 0, latest["kwh"] / latest["load"], 0)
    latest["is_ww"] = (latest["sub_cat"].str.upper() == "WW").astype(int)
    latest["month_index"] = panel["transition"].max() + 1
    latest["gp_avg_kwh"] = latest.groupby("gp")["kwh"].transform("mean")
    latest["mandal_avg_kwh"] = latest.groupby("mandal")["kwh"].transform("mean")
    latest["predicted"] = model.predict(latest[FEATURES])

    gp_forecast = (
        latest.groupby("gp")
        .agg(current=(args.target, "sum"), predicted=("predicted", "sum"), services=("scno", "count"))
        .reset_index()
        .sort_values("predicted", ascending=False)
    )

    os.makedirs(os.path.dirname(JSON_OUT), exist_ok=True)
    with open(JSON_OUT, "w") as f:
        json.dump(
            {
                "metrics": metrics,
                "featureImportance": [
                    {"feature": k, "importance": float(v)} for k, v in importance.items()
                ],
                "gpForecast": gp_forecast.to_dict(orient="records"),
                "serviceForecast": latest[
                    ["scno", "name", "gp", "mandal", "sub_cat", args.target, "predicted"]
                ].to_dict(orient="records"),
            },
            f,
            indent=2,
            default=float,
        )
    print(f"Wrote {JSON_OUT}")

    # Step 13 — save the model
    path = os.path.join(HERE, "gp_energyx_random_forest.pkl")
    joblib.dump(model, path)
    print(f"Model saved to {path}")


if __name__ == "__main__":
    main()
