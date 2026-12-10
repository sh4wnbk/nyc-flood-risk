from pathlib import Path
import pandas as pd
import requests

RAW_DIR = Path("data_raw")
RAW_DIR.mkdir(exist_ok=True)

HEADERS = {"User-Agent": "nyc-flood-risk-pai-project/1.0"}
BOROUGHS = ["BRONX", "BROOKLYN", "MANHATTAN", "QUEENS", "STATEN ISLAND"]
CUTOFF_END = "2026-12-01"
SURGE_THRESHOLD = 5

def fetch_noaa_prcp() -> pd.DataFrame:
    url = "https://www.ncei.noaa.gov/access/services/data/v1"
    params = {
        "dataset": "daily-summaries",
        "stations": "USW00094728",
        "startDate": "2014-12-31",
        "endDate": CUTOFF_END,
        "dataTypes": "PRCP",
        "units": "standard",
        "format": "csv",
    }
    print("Pulling NOAA Central Park daily rainfall (2014-12-31 to 2026-12-01)...")
    r = requests.get(url, params=params, headers=HEADERS, timeout=60)
    r.raise_for_status()
    raw_path = RAW_DIR / "noaa_central_park_raw.csv"
    raw_path.write_text(r.text, encoding="utf-8")

    df = pd.read_csv(raw_path)
    df = df[["DATE", "PRCP"]].rename(columns={"DATE": "date", "PRCP": "rain_today"})
    df["rain_today"] = pd.to_numeric(df["rain_today"], errors="coerce")

    full_dates = pd.DataFrame({"date": pd.date_range("2014-12-31", CUTOFF_END, freq="D").strftime("%Y-%m-%d")})
    df = full_dates.merge(df, on="date", how="left").sort_values("date")
    missing = int(df["rain_today"].isna().sum())
    if missing > 0:
        raise ValueError(f"Fail closed: {missing} days are missing NOAA PRCP values.")

    df["rain_yesterday"] = df["rain_today"].shift(1)
    return df[df["date"] >= "2015-01-01"].reset_index(drop=True)

def fetch_311_dataset(dataset_id: str, start_iso: str, end_iso: str) -> pd.DataFrame:
    url = f"https://data.cityofnewyork.us/resource/{dataset_id}.json"
    where = (
        f"created_date >= '{start_iso}' AND created_date < '{end_iso}' AND ("
        "(complaint_type = 'Sewer' AND descriptor = 'Street Flooding (SJ)') OR "
        "(complaint_type = 'Sewer Maintenance' AND descriptor = 'Flooding on Street'))"
    )
    rows = []
    offset = 0
    limit = 50000
    while True:
        params = {
            "$select": "unique_key,created_date,borough,complaint_type,descriptor",
            "$where": where,
            "$order": "created_date ASC, unique_key ASC",
            "$limit": limit,
            "$offset": offset,
        }
        r = requests.get(url, params=params, headers=HEADERS, timeout=90)
        r.raise_for_status()
        batch = r.json()
        rows.extend(batch)
        print(f"  {dataset_id}: fetched {len(batch)} rows (offset {offset})")
        if len(batch) < limit:
            break
        offset += limit
    return pd.DataFrame(rows)

def main() -> None:
    rain = fetch_noaa_prcp()

    print("Pulling NYC 311 Street Flooding records (2015-2019 from 76ig-c548)...")
    df_old = fetch_311_dataset("76ig-c548", "2015-01-01T00:00:00", "2020-01-01T00:00:00")

    print("Pulling NYC 311 Street Flooding records (2020-2026 from erm2-nwe9)...")
    df_new = fetch_311_dataset("erm2-nwe9", "2020-01-01T00:00:00", "2026-12-02T00:00:00")

    raw_311 = pd.concat([df_old, df_new], ignore_index=True)
    raw_311.to_csv(RAW_DIR / "nyc_311_street_flooding_raw.csv", index=False)

    before_dedup = len(raw_311)
    raw_311 = raw_311.drop_duplicates(subset=["unique_key"]).copy()
    raw_311["date"] = raw_311["created_date"].astype(str).str.slice(0, 10)
    raw_311["borough"] = raw_311["borough"].fillna("UNSPECIFIED").str.upper().str.strip()

    dropped_boro = int((~raw_311["borough"].isin(BOROUGHS)).sum())
    valid_311 = raw_311[raw_311["borough"].isin(BOROUGHS)].copy()

    daily_counts = (
        valid_311.groupby(["date", "borough"], as_index=False)["unique_key"]
        .count()
        .rename(columns={"unique_key": "reports"})
    )

    grid = pd.MultiIndex.from_product([rain["date"], BOROUGHS], names=["date", "borough"]).to_frame(index=False)
    panel = (
        grid.merge(rain, on="date", how="left")
        .merge(daily_counts, on=["date", "borough"], how="left")
    )
    panel["reports"] = panel["reports"].fillna(0).astype(int)
    panel["surge"] = (panel["reports"] >= SURGE_THRESHOLD).astype(int)

    train = panel[panel["date"] <= "2023-12-31"].copy()
    test = panel[panel["date"] >= "2024-01-01"].copy()

    train.to_csv(RAW_DIR / "train_2015_2023.csv", index=False)
    test.to_csv(RAW_DIR / "locked_test_2024_2026.csv", index=False)

    print("\n--- Pipeline Integrity Check (Locked Test Outcomes Hidden) ---")
    print(f"311 records fetched: {before_dedup} | unique: {len(raw_311)} | non-borough dropped: {dropped_boro}")
    print(f"Train rows (2015-01-01 to 2023-12-31): {len(train)} ({train['date'].nunique()} days x 5 boroughs)")
    print(f"Locked test rows (2024-01-01 to {CUTOFF_END}): {len(test)} ({test['date'].nunique()} days x 5 boroughs)")
    print("\nTrain-only label counts by complaint_type / descriptor:")
    train_raw = valid_311[valid_311["date"] <= "2023-12-31"]
    print(train_raw.groupby(["complaint_type", "descriptor"]).size().to_string())

if __name__ == "__main__":
    main()
