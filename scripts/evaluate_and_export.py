import json
import sys
from pathlib import Path
import numpy as np
import pandas as pd
from scipy.special import expit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fit_and_validate import (
    BOROUGHS,
    VAL_YEARS,
    eval_predictions,
    fit_mle_logistic,
    predict_prob,
)

TRAIN_PATH = Path("data_raw/train_2015_2023.csv")
TEST_PATH = Path("data_raw/locked_test_2024_2026.csv")
OUT_PATH = Path("app/flood_model.json")

LADDER = [
    ("base_rate", "Base rate only (no weather or borough)"),
    ("2A_rain_only", "Today's rain only"),
    ("2B_rain_borough", "Today's rain + borough"),
    ("2C_linear", "Today's + yesterday's rain + borough (linear)"),
    ("2C_log_both", "Log(1 + rain) today & yesterday + borough (primary)"),
]


def round_metrics(m: dict) -> dict:
    return {
        "total_log10": round(m["total_log10"], 2),
        "mean_log10": round(m["mean_log10"], 5),
        "avg_gap": round(m["avg_gap"], 5),
        "brier": round(m["brier"], 5),
        "verdict": m["verdict"],
        "bins": [
            {
                "bin": b["bin"],
                "n": int(b["n"]),
                "pred": round(b["pred"], 4),
                "obs": round(b["obs"], 4),
                "gap": round(b["gap"], 4),
            }
            for b in m["bins"]
        ],
    }


def extract_params(w: np.ndarray, names: list[str], spec: str) -> dict:
    m = dict(zip(names, [float(v) for v in w]))
    rain_today_key = "ln1p_rain_today" if spec == "2C_log_both" else "rain_today"
    rain_yest_key = "ln1p_rain_yesterday" if spec == "2C_log_both" else "rain_yesterday"
    return {
        "intercept": round(m["intercept"], 6),
        "rain_today": round(m[rain_today_key], 6),
        "rain_yesterday": round(m[rain_yest_key], 6),
        "borough_offsets": {
            "MANHATTAN": 0.0,
            "BRONX": round(m["borough_bronx"], 6),
            "BROOKLYN": round(m["borough_brooklyn"], 6),
            "QUEENS": round(m["borough_queens"], 6),
            "STATEN ISLAND": round(m["borough_staten_island"], 6),
        },
    }


def predict_from_json_params(params: dict, rain_today: float, rain_yest: float, borough: str, transform: str) -> float:
    rt = float(np.log1p(rain_today)) if transform == "ln1p" else float(rain_today)
    ry = float(np.log1p(rain_yest)) if transform == "ln1p" else float(rain_yest)
    z = (
        params["intercept"]
        + params["rain_today"] * rt
        + params["rain_yesterday"] * ry
        + params["borough_offsets"][borough]
    )
    return float(expit(z))


def main() -> None:
    train_df = pd.read_csv(TRAIN_PATH)
    test_df = pd.read_csv(TEST_PATH)
    train_df["year"] = train_df["date"].str.slice(0, 4).astype(int)

    assert len(train_df) == 16435, f"Unexpected train rows: {len(train_df)}"
    assert len(test_df) == 5330, f"Unexpected test rows: {len(test_df)}"
    assert train_df["date"].max() <= "2023-12-31", "Train/test leakage detected."
    assert test_df["date"].min() >= "2024-01-01", "Train/test leakage detected."

    y_test = test_df["surge"].to_numpy(dtype=float)

    ladder_out = []
    detailed_models = {}
    test_preds_by_spec = {}

    for spec, label in LADDER:
        # 1. Expanding-window validation (2019-2023)
        y_val_all, p_val_all = [], []
        for yr in VAL_YEARS:
            tr = train_df[train_df["year"] < yr]
            va = train_df[train_df["year"] == yr]
            w_val, _ = fit_mle_logistic(tr, spec)
            y_val_all.append(va["surge"].to_numpy(dtype=float))
            p_val_all.append(predict_prob(va, spec, w_val))
        val_m = eval_predictions(np.concatenate(y_val_all), np.concatenate(p_val_all))

        # 2. Full train (2015-2023) -> One-shot locked test (2024-2026)
        w_full, names = fit_mle_logistic(train_df, spec)
        p_test = predict_prob(test_df, spec, w_full)
        test_m = eval_predictions(y_test, p_test)
        test_preds_by_spec[spec] = p_test

        # Fail-closed checks
        assert np.all((p_test >= 0.0) & (p_test <= 1.0)), f"Probabilities out of bounds for {spec}"
        assert sum(b["n"] for b in test_m["bins"]) == len(test_df), f"Bin count mismatch for {spec}"

        ladder_out.append({
            "id": spec,
            "label": label,
            "is_primary": spec == "2C_log_both",
            "val_log10": round(val_m["total_log10"], 2),
            "val_avg_gap": round(val_m["avg_gap"], 5),
            "test_log10": round(test_m["total_log10"], 2),
            "test_mean_log10": round(test_m["mean_log10"], 5),
            "test_avg_gap": round(test_m["avg_gap"], 5),
            "test_brier": round(test_m["brier"], 5),
            "test_verdict": test_m["verdict"],
        })

        if spec in ("2C_log_both", "2C_linear"):
            transform = "ln1p" if spec == "2C_log_both" else "linear"
            params = extract_params(w_full, names, spec)

            # Verify JSON parameter dict reproduces exact Python predictions
            reconstructed = np.array([
                predict_from_json_params(params, rt, ry, b, transform)
                for rt, ry, b in zip(test_df["rain_today"], test_df["rain_yesterday"], test_df["borough"])
            ])
            assert np.allclose(reconstructed, p_test, atol=1e-5), f"Param export mismatch for {spec}"

            if spec == "2C_log_both":
                latex = (
                    r"P(\text{surge}) = \sigma\!\left("
                    r"\beta_0 + \beta_1 \ln(1 + R_t) + \beta_2 \ln(1 + R_{t-1}) + \gamma_{\text{borough}}"
                    r"\right)"
                )
                plain = "sigmoid(intercept + b1 * ln(1 + rain_today) + b2 * ln(1 + rain_yesterday) + borough_offset)"
            else:
                latex = (
                    r"P(\text{surge}) = \sigma\!\left("
                    r"\beta_0 + \beta_1 R_t + \beta_2 R_{t-1} + \gamma_{\text{borough}}"
                    r"\right)"
                )
                plain = "sigmoid(intercept + b1 * rain_today + b2 * rain_yesterday + borough_offset)"

            detailed_models[spec] = {
                "id": spec,
                "label": label,
                "rain_transform": transform,
                "latex_formula": latex,
                "plain_formula": plain,
                "parameters": params,
                "validation_2019_2023": round_metrics(val_m),
                "locked_test_2024_2026": round_metrics(test_m),
            }

    # Preregistered before-looking guesses check (using primary model 2C_log_both)
    p_params = detailed_models["2C_log_both"]["parameters"]
    at_2in_dry_prev = {
        b: round(predict_from_json_params(p_params, 2.0, 0.0, b, "ln1p"), 4)
        for b in BOROUGHS
    }
    boroughs_over_50 = [b for b, prob in at_2in_dry_prev.items() if prob > 0.50]
    claim1_supported = len(boroughs_over_50) >= 1

    at_1in_dry_prev = {
        b: round(predict_from_json_params(p_params, 1.0, 0.0, b, "ln1p"), 4)
        for b in BOROUGHS
    }
    claim2_supported = (
        p_params["borough_offsets"]["QUEENS"] > p_params["borough_offsets"]["MANHATTAN"]
        and p_params["borough_offsets"]["BROOKLYN"] > p_params["borough_offsets"]["MANHATTAN"]
    )

    test_heavy_days = test_df[test_df["rain_today"] >= 2.0]
    heavy_day_count = int(test_heavy_days["date"].nunique())
    heavy_surge_rate = float(test_heavy_days["surge"].mean()) if len(test_heavy_days) > 0 else None

    preregistered_guesses = [
        {
            "id": "rainfall_claim",
            "confidence_pct": 70,
            "claim": "2 inches of same-day rain produces >50% probability of a 311 flood-report surge in at least one borough.",
            "supported": claim1_supported,
            "model_check": (
                f"With 2.0 in today and 0.0 in yesterday, {len(boroughs_over_50)} of 5 boroughs exceed 50%: "
                + ", ".join(f"{b.title()} ({at_2in_dry_prev[b]*100:.1f}%)" for b in BOROUGHS)
                + "."
            ),
            "test_set_check": (
                f"In 2024-2026, {heavy_day_count} days had >=2.0 in of rain, with an observed borough-day surge rate of "
                f"{heavy_surge_rate*100:.1f}%."
                if heavy_surge_rate is not None
                else "No days in 2024-2026 reached 2.0 in at Central Park."
            ),
        },
        {
            "id": "borough_claim",
            "confidence_pct": 65,
            "claim": "Queens and Brooklyn have higher surge probabilities than Manhattan at the same rainfall.",
            "supported": claim2_supported,
            "model_check": (
                f"Both offsets are strongly positive vs. Manhattan (0.00): Queens {p_params['borough_offsets']['QUEENS']:+.2f}, "
                f"Brooklyn {p_params['borough_offsets']['BROOKLYN']:+.2f}. At 1.0 in today (0.0 in yesterday): "
                f"Queens {at_1in_dry_prev['QUEENS']*100:.1f}%, Brooklyn {at_1in_dry_prev['BROOKLYN']*100:.1f}%, "
                f"Manhattan {at_1in_dry_prev['MANHATTAN']*100:.1f}%."
            ),
            "test_set_check": (
                f"Locked 2024-2026 observed surge rates: "
                f"Queens {test_df[test_df['borough']=='QUEENS']['surge'].mean()*100:.2f}%, "
                f"Brooklyn {test_df[test_df['borough']=='BROOKLYN']['surge'].mean()*100:.2f}%, "
                f"Manhattan {test_df[test_df['borough']=='MANHATTAN']['surge'].mean()*100:.2f}%."
            ),
        },
    ]

    # Per-borough summary (train vs locked test)
    test_with_preds = test_df.copy()
    test_with_preds["pred_primary"] = test_preds_by_spec["2C_log_both"]
    test_with_preds["pred_linear"] = test_preds_by_spec["2C_linear"]

    borough_summary = []
    for b in BOROUGHS:
        tr_b = train_df[train_df["borough"] == b]
        te_b = test_with_preds[test_with_preds["borough"] == b]
        borough_summary.append({
            "borough": b,
            "train_surges": int(tr_b["surge"].sum()),
            "train_rate": round(float(tr_b["surge"].mean()), 4),
            "test_surges": int(te_b["surge"].sum()),
            "test_rate": round(float(te_b["surge"].mean()), 4),
            "test_pred_primary": round(float(te_b["pred_primary"].mean()), 4),
            "test_pred_linear": round(float(te_b["pred_linear"].mean()), 4),
        })

    # Top 8 wettest days in the locked 2024-2026 test set for tangible audit examples
    daily_rain_test = (
        test_with_preds[["date", "rain_today", "rain_yesterday"]]
        .drop_duplicates()
        .sort_values(["rain_today", "rain_yesterday"], ascending=False)
        .head(8)
    )
    notable_storms = []
    for _, row in daily_rain_test.iterrows():
        day_rows = test_with_preds[test_with_preds["date"] == row["date"]].set_index("borough")
        notable_storms.append({
            "date": row["date"],
            "rain_today": round(float(row["rain_today"]), 2),
            "rain_yesterday": round(float(row["rain_yesterday"]), 2),
            "boroughs": [
                {
                    "borough": b,
                    "reports": int(day_rows.loc[b, "reports"]),
                    "surge": bool(day_rows.loc[b, "surge"]),
                    "pred_primary": round(float(day_rows.loc[b, "pred_primary"]), 4),
                    "pred_linear": round(float(day_rows.loc[b, "pred_linear"]), 4),
                }
                for b in BOROUGHS
            ],
        })

    # Precomputed verification vectors for UI sanity checks
    ui_vectors = [
        {
            "rain_today": rt,
            "rain_yesterday": ry,
            "borough": b,
            "prob_primary": round(predict_from_json_params(p_params, rt, ry, b, "ln1p"), 6),
            "prob_linear": round(
                predict_from_json_params(detailed_models["2C_linear"]["parameters"], rt, ry, b, "linear"), 6
            ),
        }
        for rt, ry, b in [
            (0.0, 0.0, "MANHATTAN"),
            (1.0, 0.0, "QUEENS"),
            (2.0, 0.5, "BROOKLYN"),
        ]
    ]

    payload = {
        "metadata": {
            "title": "NYC 311 Street Flooding Surge Risk",
            "target_definition": "311 flood-report surge: 5 or more unique street-flooding service requests in one borough on one calendar day.",
            "surge_threshold": 5,
            "train_period": "2015-01-01 to 2023-12-31",
            "test_period": "2024-01-01 to 2026-12-01",
            "cutoff_date": "2026-12-01",
            "train_rows": int(len(train_df)),
            "train_days": int(train_df["date"].nunique()),
            "train_surges": int(train_df["surge"].sum()),
            "train_surge_rate": round(float(train_df["surge"].mean()), 4),
            "test_rows": int(len(test_df)),
            "test_days": int(test_df["date"].nunique()),
            "test_surges": int(test_df["surge"].sum()),
            "test_surge_rate": round(float(test_df["surge"].mean()), 4),
            "sources": [
                {
                    "name": "NOAA NCEI Daily Summaries (Central Park, Station USW00094728)",
                    "url": "https://www.ncei.noaa.gov/access/services/data/v1",
                },
                {
                    "name": "NYC Open Data 311 Service Requests (2010-2019 Archive: 76ig-c548)",
                    "url": "https://data.cityofnewyork.us/resource/76ig-c548.json",
                },
                {
                    "name": "NYC Open Data 311 Service Requests (2020-Present: erm2-nwe9)",
                    "url": "https://data.cityofnewyork.us/resource/erm2-nwe9.json",
                },
            ],
            "qualifying_311_labels": [
                "Sewer / Street Flooding (SJ)",
                "Sewer Maintenance / Flooding on Street",
            ],
            "caveats": [
                "Target measures public 311 flood-report surges, which reflect both physical street flooding and resident reporting behavior.",
                "Central Park (USW00094728) is used as a single-station citywide rainfall proxy; localized cloudbursts in outer boroughs can differ.",
                "57 service requests without a valid NYC borough were excluded during preprocessing.",
            ],
        },
        "primary_model_id": "2C_log_both",
        "comparison_model_id": "2C_linear",
        "preregistered_guesses": preregistered_guesses,
        "models": detailed_models,
        "model_ladder": ladder_out,
        "borough_summary": borough_summary,
        "notable_test_storms": notable_storms,
        "ui_verification_vectors": ui_vectors,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(payload, indent=2, allow_nan=False)
    assert len(serialized.encode("utf-8")) < 100_000, "Exported JSON exceeded 100 KB cap."
    OUT_PATH.write_text(serialized, encoding="utf-8")

    print("=== LOCKED TEST SET RESULTS (2024-01-01 to 2026-12-01, OPENED ONCE) ===")
    print(f"Locked test rows: {len(test_df)} | Surges: {int(test_df['surge'].sum())} ({test_df['surge'].mean()*100:.2f}%)\n")
    header = f"{'Model':<16} {'Test Score':>12} {'Mean log10':>12} {'Avg Gap':>10} {'Brier':>9} {'Status':>15}"
    print(header)
    print("-" * len(header))
    for row in ladder_out:
        tag = "*" if row["is_primary"] else " "
        print(
            f"{tag}{row['id']:<15} {row['test_log10']:>12.2f} {row['test_mean_log10']:>12.5f} "
            f"{row['test_avg_gap']*100:>9.2f}% {row['test_brier']:>9.5f} {row['test_verdict']:>15}"
        )

    print("\n=== Primary Model (2C_log_both) Locked Test Calibration Bins ===")
    for b in detailed_models["2C_log_both"]["locked_test_2024_2026"]["bins"]:
        print(
            f"  {b['bin']:<8} n={b['n']:<5} pred={b['pred']*100:5.1f}% "
            f"obs={b['obs']*100:5.1f}% gap={b['gap']*100:+5.1f}%"
        )

    print("\n=== Preregistered Before-Looking Guesses ===")
    for g in preregistered_guesses:
        status = "SUPPORTED" if g["supported"] else "NOT SUPPORTED"
        print(f"- [{status}] ({g['confidence_pct']}% conf): {g['claim']}")
        print(f"  Model: {g['model_check']}")
        print(f"  Test:  {g['test_set_check']}")

    print(f"\nExported single source of truth to {OUT_PATH} ({len(serialized.encode('utf-8'))/1024:.1f} KB).")


if __name__ == "__main__":
    main()
