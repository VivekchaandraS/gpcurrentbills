# GP-EnergyX machine learning scripts

Standalone scikit-learn training, independent of the dashboard.

## Setup

```bash
cd ml
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

## Data

Put the monthly Excel files in `ml/data/`, one file per billing month, e.g.

```
ml/data/GP_BBA_01_2026.xlsx
ml/data/GP_BBA_02_2026.xlsx
...
ml/data/GRAMPANCHAYAT_BBA_08_2026.xlsx
```

The month is read from the `BILL_MONTH` column, so file names only need to be unique.

## Run

```bash
python data_prep.py                # inspect, clean, build the chronological panel -> data/panel.parquet
python train_random_forest.py      # Phase 1 -> gp_energyx_random_forest.pkl
python train_isolation_forest.py   # Phase 2 -> gp_energyx_isolation_forest.pkl
```

Both training scripts also write JSON results into `../src/data/` so the dashboard
can display the scikit-learn output next to its live in-browser models.
