"""
GP-EnergyX — Step 2 to Step 4
Load the monthly Excel files, inspect them, clean them and build a
chronological monthly panel (one row per service per month).

Run:  python data_prep.py
Out:  data/panel.parquet  (and data/panel.csv)
"""

from __future__ import annotations

import glob
import os
import re

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(HERE, "data")

# Source column -> clean name
COLUMN_MAP = {
    "SCNO": "scno",
    "USCNO": "uscno",
    "CIRCLE": "circle",
    "DIVISION": "division",
    "SUBDIVISION": "subdivision",
    "SECTION": "section",
    "MANDAL": "mandal",
    "GRAMPANCHAYAT": "gp",
    "GRAM_PANCHAYAT": "gp",
    "NAME": "name",
    "ADDRESS": "address",
    "BILL_MONTH": "bill_month",
    "BILLMONTH": "bill_month",
    "CAT": "cat",
    "SUB_CAT": "sub_cat",
    "SUBCAT": "sub_cat",
    "LOAD": "load",
    "PHASE": "phase",
    "METER_STATUS": "meter_status",
    "KWH": "kwh",
    "KVAH": "kvah",
    "RMD": "rmd",
    "PF": "pf",
    "BILL": "bill",
    "CURRENT_DEMAND": "bill",
    "ARREARS": "arrears",
    "TOTAL": "total",
    "DUE": "due",
    "EC_CHARGE": "ec_charge",
    "FIX_CHARGE": "fix_charge",
    "LP_SURCHARGE": "lp_surcharge",
}

NUMERIC = [
    "load", "phase", "kwh", "kvah", "rmd", "pf", "bill",
    "arrears", "total", "due", "ec_charge", "fix_charge", "lp_surcharge",
]

MONTH_ORDER = {
    m: i + 1
    for i, m in enumerate(
        ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
    )
}


def normalise_columns(df: pd.DataFrame) -> pd.DataFrame:
    renamed = {}
    for col in df.columns:
        key = re.sub(r"[^A-Z0-9]+", "_", str(col).strip().upper()).strip("_")
        renamed[col] = COLUMN_MAP.get(key, key.lower())
    return df.rename(columns=renamed)


def month_key(value: str) -> int:
    """'JUL/26' -> 202607 so months sort chronologically."""
    s = str(value).upper().strip()
    m = re.match(r"([A-Z]{3})\D*(\d{2,4})", s)
    if not m:
        return 0
    mon = MONTH_ORDER.get(m.group(1), 0)
    year = int(m.group(2))
    if year < 100:
        year += 2000
    return year * 100 + mon


def load_all() -> pd.DataFrame:
    files = sorted(glob.glob(os.path.join(DATA_DIR, "*.xlsx")))
    if not files:
        raise SystemExit(f"No Excel files found in {DATA_DIR}")

    frames = []
    for path in files:
        df = pd.read_excel(path)
        print(f"\n=== {os.path.basename(path)} ===")
        print("rows, columns:", df.shape)
        df = normalise_columns(df)
        print("columns:", list(df.columns))
        print(df.dtypes)
        print(df.head(3))
        frames.append(df)

    return pd.concat(frames, ignore_index=True)


def clean(df: pd.DataFrame) -> pd.DataFrame:
    before = len(df)

    # correct data types
    for col in NUMERIC:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    for col in ["scno", "gp", "mandal", "sub_cat", "bill_month", "name"]:
        if col in df.columns:
            df[col] = df[col].astype(str).str.strip()

    # duplicates: one record per service per month
    df = df.drop_duplicates(subset=["scno", "bill_month"], keep="last")

    # invalid numeric values
    for col in ["kwh", "kvah", "bill", "arrears", "total", "due", "load", "rmd"]:
        if col in df.columns:
            df.loc[df[col] < 0, col] = np.nan
    if "pf" in df.columns:
        df.loc[(df["pf"] < 0) | (df["pf"] > 1.2), "pf"] = np.nan

    # missing values
    df[NUMERIC] = df[[c for c in NUMERIC if c in df.columns]].fillna(0)
    df = df.dropna(subset=["scno", "bill_month"])

    df["month_key"] = df["bill_month"].map(month_key)
    df = df[df["month_key"] > 0]
    df = df.sort_values(["month_key", "scno"]).reset_index(drop=True)

    print(f"\nCleaned: {before} -> {len(df)} rows")
    print("Months in chronological order:", df["bill_month"].unique().tolist())
    print("Missing values remaining:\n", df.isna().sum()[lambda s: s > 0])
    return df


def build_panel() -> pd.DataFrame:
    df = clean(load_all())
    os.makedirs(DATA_DIR, exist_ok=True)
    out = os.path.join(DATA_DIR, "panel.parquet")
    try:
        df.to_parquet(out, index=False)
    except Exception:  # pyarrow missing
        out = os.path.join(DATA_DIR, "panel.csv")
        df.to_csv(out, index=False)
    df.to_csv(os.path.join(DATA_DIR, "panel.csv"), index=False)
    print(f"\nPanel written to {out}  ({len(df)} rows)")
    return df


def load_panel() -> pd.DataFrame:
    pq = os.path.join(DATA_DIR, "panel.parquet")
    csv = os.path.join(DATA_DIR, "panel.csv")
    if os.path.exists(pq):
        return pd.read_parquet(pq)
    if os.path.exists(csv):
        return pd.read_csv(csv, dtype={"scno": str})
    return build_panel()


if __name__ == "__main__":
    build_panel()
