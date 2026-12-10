from pathlib import Path
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import expit

TRAIN_PATH = Path("data_raw/train_2015_2023.csv")
BOROUGHS = ["MANHATTAN", "BRONX", "BROOKLYN", "QUEENS", "STATEN ISLAND"]  # Manhattan = reference
VAL_YEARS = [2019, 2020, 2021, 2022, 2023]

def build_matrix(df: pd.DataFrame, spec: str) -> tuple[np.ndarray, list[str], list[int]]:
    n = len(df)
    r_today = df["rain_today"].to_numpy(dtype=float)
    r_yest = df["rain_yesterday"].to_numpy(dtype=float)
    assert np.all(r_today >= 0) and np.all(r_yest >= 0), "Fail closed: negative rainfall."

    cols = [np.ones(n)]
    names = ["intercept"]
    cont_idx = []

    if spec in ("2A_rain_only", "2B_rain_borough", "2C_linear"):
        cols.append(r_today)
        names.append("rain_today")
        cont_idx.append(len(cols) - 1)
    elif spec in ("2C_log_today", "2C_log_both"):
        cols.append(np.log1p(r_today))
        names.append("ln1p_rain_today")
        cont_idx.append(len(cols) - 1)

    if spec in ("2C_linear", "2C_log_today"):
        cols.append(r_yest)
        names.append("rain_yesterday")
        cont_idx.append(len(cols) - 1)
    elif spec == "2C_log_both":
        cols.append(np.log1p(r_yest))
        names.append("ln1p_rain_yesterday")
        cont_idx.append(len(cols) - 1)

    if spec in ("2B_rain_borough", "2C_linear", "2C_log_today", "2C_log_both"):
        for b in BOROUGHS[1:]:
            cols.append((df["borough"] == b).to_numpy(dtype=float))
            names.append(f"borough_{b.lower().replace(' ', '_')}")

    return np.column_stack(cols), names, cont_idx

def fit_mle_logistic(df: pd.DataFrame, spec: str) -> tuple[np.ndarray, list[str]]:
    X, names, cont_idx = build_matrix(df, spec)
    y = df["surge"].to_numpy(dtype=float)
    n = float(len(y))

    X_std = X.copy()
    means, stds = {}, {}
    for idx in cont_idx:
        mu = float(X[:, idx].mean())
        sd = float(X[:, idx].std())
        sd = sd if sd > 0 else 1.0
        means[idx], stds[idx] = mu, sd
        X_std[:, idx] = (X[:, idx] - mu) / sd

    def mean_nll(w: np.ndarray) -> float:
        z = X_std @ w
        return float(np.mean(np.logaddexp(0.0, z) - y * z))

    w = np.zeros(X.shape[1], dtype=float)
    for _ in range(50):
        pr = expit(X_std @ w)
        g = (X_std.T @ (pr - y)) / n
        if float(np.max(np.abs(g))) < 1e-11:
            break
        H = (X_std.T @ (X_std * (pr * (1.0 - pr))[:, None])) / n
        step = np.linalg.solve(H, g)
        f0 = mean_nll(w)
        alpha = 1.0
        while alpha > 1e-8 and mean_nll(w - alpha * step) > f0 - 1e-4 * alpha * float(g @ step):
            alpha *= 0.5
        w = w - alpha * step

    max_g = float(np.max(np.abs((X_std.T @ (expit(X_std @ w) - y)) / n)))
    if max_g > 1e-9:
        raise RuntimeError(f"MLE failed to converge for {spec}: max_mean_grad={max_g:.2e}")

    w_raw = w.copy()
    for idx in cont_idx:
        w_raw[idx] = w[idx] / stds[idx]
        w_raw[0] -= w[idx] * (means[idx] / stds[idx])

    assert np.allclose(expit(X @ w_raw), expit(X_std @ w), atol=1e-9)
    return w_raw, names

def predict_prob(df: pd.DataFrame, spec: str, w_raw: np.ndarray) -> np.ndarray:
    X, _, _ = build_matrix(df, spec)
    return expit(X @ w_raw)

def eval_predictions(y: np.ndarray, p: np.ndarray) -> dict:
    p_clip = np.clip(p, 1e-12, 1.0 - 1e-12)
    ll_10 = np.where(y == 1, np.log10(p_clip), np.log10(1.0 - p_clip))
    edges = [0.0, 0.05, 0.15, 0.30, 0.50, 0.70, 1.01]
    bins, weighted_gap, signed_gap = [], 0.0, 0.0
    for lo, hi in zip(edges[:-1], edges[1:]):
        mask = (p >= lo) & (p < hi)
        cnt = int(mask.sum())
        if cnt == 0:
            continue
        pred_mean = float(p[mask].mean())
        obs_rate = float(y[mask].mean())
        gap = pred_mean - obs_rate
        weighted_gap += (cnt / len(y)) * abs(gap)
        signed_gap += (cnt / len(y)) * gap
        bins.append({
            "bin": f"{int(lo*100)}-{min(int(hi*100), 100)}%",
            "n": cnt,
            "pred": pred_mean,
            "obs": obs_rate,
            "gap": gap,
        })

    if weighted_gap < 0.01:
        verdict = "calibrated"
    elif signed_gap > 0:
        verdict = "overconfident"
    else:
        verdict = "underconfident"

    return {
        "total_log10": float(np.sum(ll_10)),
        "mean_log10": float(np.mean(ll_10)),
        "avg_gap": weighted_gap,
        "brier": float(np.mean((p - y) ** 2)),
        "verdict": verdict,
        "bins": bins,
    }

def main() -> None:
    df = pd.read_csv(TRAIN_PATH)
    df["year"] = df["date"].str.slice(0, 4).astype(int)

    specs = ["base_rate", "2A_rain_only", "2B_rain_borough", "2C_linear", "2C_log_today", "2C_log_both"]
    val_results = {}

    print("=== Expanding-Window Validation (Val Years: 2019-2023) ===")
    header = f"{'Model':<16} {'Score (log10)':>14} {'Mean log10':>12} {'Avg Gap':>10} {'Brier':>9} {'Status':>15}"
    print(header)
    print("-" * len(header))

    for spec in specs:
        y_all, p_all = [], []
        for yr in VAL_YEARS:
            tr = df[df["year"] < yr]
            va = df[df["year"] == yr]
            w, _ = fit_mle_logistic(tr, spec)
            y_all.append(va["surge"].to_numpy(dtype=float))
            p_all.append(predict_prob(va, spec, w))
        m = eval_predictions(np.concatenate(y_all), np.concatenate(p_all))
        val_results[spec] = m
        print(
            f"{spec:<16} {m['total_log10']:>14.2f} {m['mean_log10']:>12.5f} "
            f"{m['avg_gap']*100:>9.2f}% {m['brier']:>9.5f} {m['verdict']:>15}"
        )

    for spec in ("2C_linear", "2C_log_today", "2C_log_both"):
        w, names = fit_mle_logistic(df, spec)
        print(f"\n[{spec}] Full-Train (2015-2023) Parameters:")
        for n, v in zip(names, w):
            print(f"  {n:<22}: {v:+.4f}")
        print("  Validation calibration bins:")
        for b in val_results[spec]["bins"]:
            print(
                f"    {b['bin']:<8} n={b['n']:<5} pred={b['pred']*100:5.1f}% "
                f"obs={b['obs']*100:5.1f}% gap={b['gap']*100:+5.1f}%"
            )

if __name__ == "__main__":
    main()
