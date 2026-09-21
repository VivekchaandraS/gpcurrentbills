"""
GP-EnergyX — PHASE 2
Isolation Forest: unsupervised electricity anomaly detection.

Run:  python train_isolation_forest.py [--contamination 0.05]
Out:  gp_energyx_isolation_forest.pkl
      anomaly_plots.png
      ../src/data/ml-anomalies.json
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
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from data_prep import load_panel

HERE = os.path.dirname(os.path.abspath(__file__))
JSON_OUT = os.path.join(HERE, "..", "src", "data", "ml-anomalies.json")

FEATURES = ["kwh", "kvah", "load", "pf", "rmd", "bill", "arrears", "units_per_kw"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--contamination", type=float, default=0.05)
    args = ap.parse_args()

    df = load_panel()

    # Step 1-2 — latest month, feature selection and cleaning
    latest_key = df["month_key"].max()
    data = df[df["month_key"] == latest_key].copy()
    data["units_per_kw"] = np.where(data["load"] > 0, data["kwh"] / data["load"], 0)

    for col in FEATURES:
        data[col] = pd.to_numeric(data[col], errors="coerce")
    data = data.dropna(subset=FEATURES)
    data = data[(data[["kwh", "kvah", "bill", "arrears", "load"]] >= 0).all(axis=1)]
    print(f"Scoring {len(data)} services for {data['bill_month'].iloc[0]}")

    # log-compress the heavy-tailed money/energy columns, then standardise
    X = data[FEATURES].copy()
    for col in ["kwh", "kvah", "load", "rmd", "bill", "arrears", "units_per_kw"]:
        X[col] = np.log1p(X[col].clip(lower=0))
    X = StandardScaler().fit_transform(X)

    # Step 3 — fit
    model = IsolationForest(
        n_estimators=300,
        max_samples=256,
        contamination=args.contamination,
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X)

    data["label"] = np.where(model.predict(X) == -1, "Unusual", "Normal")
    raw = model.score_samples(X)  # higher = more normal
    lo, hi = raw.min(), raw.max()
    data["anomaly_score"] = (hi - raw) / (hi - lo if hi > lo else 1)  # 0..1, higher = unusual

    ranked = data.sort_values("anomaly_score", ascending=False)[
        ["gp", "mandal", "scno", "name", "sub_cat", "kwh", "bill", "pf", "load", "anomaly_score", "label"]
    ]
    print(f"\nFlagged unusual: {(data['label'] == 'Unusual').sum()}")
    print(ranked.head(20).to_string(index=False))

    # Visualise
    fig, axes = plt.subplots(1, 2, figsize=(14, 5))
    axes[0].hist(data["anomaly_score"], bins=40)
    axes[0].set_title("Anomaly score distribution")
    axes[0].set_xlabel("score (higher = more unusual)")

    normal = data[data["label"] == "Normal"]
    unusual = data[data["label"] == "Unusual"]
    axes[1].scatter(normal["kwh"], normal["bill"], s=8, alpha=0.4, label="Normal")
    axes[1].scatter(unusual["kwh"], unusual["bill"], s=18, color="red", label="Unusual")
    axes[1].set_xlabel("KWH")
    axes[1].set_ylabel("Bill amount")
    axes[1].set_title("KWH vs Bill")
    axes[1].legend()
    fig.tight_layout()
    fig.savefig(os.path.join(HERE, "anomaly_plots.png"), dpi=120)
    print("Saved anomaly_plots.png")

    os.makedirs(os.path.dirname(JSON_OUT), exist_ok=True)
    with open(JSON_OUT, "w") as f:
        json.dump(
            {
                "month": str(data["bill_month"].iloc[0]),
                "contamination": args.contamination,
                "scored": int(len(data)),
                "unusual": int((data["label"] == "Unusual").sum()),
                "ranking": ranked.to_dict(orient="records"),
            },
            f,
            indent=2,
            default=float,
        )
    print(f"Wrote {JSON_OUT}")

    path = os.path.join(HERE, "gp_energyx_isolation_forest.pkl")
    joblib.dump(model, path)
    print(f"Model saved to {path}")


if __name__ == "__main__":
    main()
