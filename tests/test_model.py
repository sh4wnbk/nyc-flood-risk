"""
Unit & data integrity tests for the NYC Flood Surge Risk model.
Run with: python -m unittest discover -s tests -v
No external dependencies — uses only stdlib.
"""

import json
import math
import os
import unittest

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_PATH = os.path.join(REPO_ROOT, "app", "flood_model.json")


def sigmoid(x: float) -> float:
    """Numerically stable sigmoid."""
    if x >= 0:
        return 1.0 / (1.0 + math.exp(-x))
    ex = math.exp(x)
    return ex / (1.0 + ex)


def predict_primary(model: dict, borough: str, rain_today: float, rain_yesterday: float) -> float:
    """Reproduce the ln(1+rain) sigmoid for 2C_log_both."""
    p = model["models"]["2C_log_both"]["parameters"]
    intercept = p["intercept"]
    b1 = p["rain_today"]
    b2 = p["rain_yesterday"]
    offset = p["borough_offsets"][borough]
    logit = intercept + b1 * math.log1p(rain_today) + b2 * math.log1p(rain_yesterday) + offset
    return sigmoid(logit)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

class TestModelLoads(unittest.TestCase):
    """flood_model.json exists and has the required top-level keys."""

    def setUp(self):
        with open(MODEL_PATH, encoding="utf-8") as f:
            self.model = json.load(f)

    def test_file_loads_as_json(self):
        self.assertIsInstance(self.model, dict)

    def test_contains_2C_log_both(self):
        self.assertIn("2C_log_both", self.model["models"],
                      "models.2C_log_both must be present")

    def test_contains_ui_verification_vectors(self):
        self.assertIn("ui_verification_vectors", self.model,
                      "ui_verification_vectors must be present")
        self.assertGreater(len(self.model["ui_verification_vectors"]), 0)


class TestSigmoidImplementation(unittest.TestCase):
    """ln(1+rain) sigmoid matches every ui_verification_vectors entry within 1e-5."""

    def setUp(self):
        with open(MODEL_PATH, encoding="utf-8") as f:
            self.model = json.load(f)

    def test_verification_vectors(self):
        vectors = self.model["ui_verification_vectors"]
        for v in vectors:
            with self.subTest(vector=v):
                pred = predict_primary(
                    self.model,
                    v["borough"],
                    v["rain_today"],
                    v["rain_yesterday"],
                )
                self.assertAlmostEqual(
                    pred, v["prob_primary"], delta=1e-5,
                    msg=(
                        f"Mismatch for {v['borough']} "
                        f"rain_today={v['rain_today']} rain_yesterday={v['rain_yesterday']}: "
                        f"computed={pred:.8f}, stored={v['prob_primary']:.8f}"
                    ),
                )


class TestMonotonicity(unittest.TestCase):
    """Increasing rain_today or rain_yesterday must strictly increase P(surge) in every borough."""

    BOROUGHS = ["MANHATTAN", "BRONX", "BROOKLYN", "QUEENS", "STATEN ISLAND"]
    RAIN_STEPS = [0.0, 0.5, 1.0, 2.0, 3.0]

    def setUp(self):
        with open(MODEL_PATH, encoding="utf-8") as f:
            self.model = json.load(f)

    def test_monotone_rain_today(self):
        for borough in self.BOROUGHS:
            probs = [predict_primary(self.model, borough, r, 0.0) for r in self.RAIN_STEPS]
            for i in range(len(probs) - 1):
                with self.subTest(borough=borough, step=i):
                    self.assertLess(
                        probs[i], probs[i + 1],
                        msg=f"{borough}: P not strictly increasing at rain_today step {i}→{i+1}",
                    )

    def test_monotone_rain_yesterday(self):
        for borough in self.BOROUGHS:
            probs = [predict_primary(self.model, borough, 0.0, r) for r in self.RAIN_STEPS]
            for i in range(len(probs) - 1):
                with self.subTest(borough=borough, step=i):
                    self.assertLess(
                        probs[i], probs[i + 1],
                        msg=f"{borough}: P not strictly increasing at rain_yesterday step {i}→{i+1}",
                    )


class TestBoroughOrdering(unittest.TestCase):
    """At 1.0" today / 0.0" yesterday: Queens > Brooklyn > Staten Island > Bronx > Manhattan."""

    EXPECTED_ORDER = ["QUEENS", "BROOKLYN", "STATEN ISLAND", "BRONX", "MANHATTAN"]

    def setUp(self):
        with open(MODEL_PATH, encoding="utf-8") as f:
            self.model = json.load(f)

    def test_ordering_at_1_inch(self):
        probs = {
            b: predict_primary(self.model, b, 1.0, 0.0)
            for b in self.EXPECTED_ORDER
        }
        ordered = sorted(probs, key=lambda b: probs[b], reverse=True)
        self.assertEqual(
            ordered, self.EXPECTED_ORDER,
            msg=(
                f"Expected order {self.EXPECTED_ORDER}, "
                f"got {ordered}. Probabilities: {probs}"
            ),
        )


if __name__ == "__main__":
    unittest.main()
