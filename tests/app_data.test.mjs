/**
 * Data integrity tests for app/flood_model.json and app/nyc_map.json.
 * Run with: node --test tests/app_data.test.mjs
 * Uses only Node.js built-in modules (node:test, node:assert, node:fs, node:path).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const BOROUGHS = ["MANHATTAN", "BRONX", "BROOKLYN", "QUEENS", "STATEN ISLAND"];

// ---------------------------------------------------------------------------
// Load fixtures once
// ---------------------------------------------------------------------------

const floodModel = JSON.parse(
  readFileSync(join(ROOT, "app", "flood_model.json"), "utf8")
);
const nycMap = JSON.parse(
  readFileSync(join(ROOT, "app", "nyc_map.json"), "utf8")
);

// ---------------------------------------------------------------------------
// flood_model.json
// ---------------------------------------------------------------------------

describe("flood_model.json", () => {
  it("contains all 5 NYC boroughs in borough_summary", () => {
    const names = floodModel.borough_summary.map((b) => b.borough);
    for (const borough of BOROUGHS) {
      assert.ok(
        names.includes(borough),
        `borough_summary missing ${borough}`
      );
    }
  });

  it("contains 2C_log_both model", () => {
    assert.ok(
      floodModel.models["2C_log_both"],
      "models.2C_log_both must be present"
    );
  });

  it("contains ui_verification_vectors with at least 1 entry", () => {
    assert.ok(Array.isArray(floodModel.ui_verification_vectors));
    assert.ok(
      floodModel.ui_verification_vectors.length > 0,
      "ui_verification_vectors must be non-empty"
    );
  });

  it("every verification vector has required fields with numeric values", () => {
    for (const v of floodModel.ui_verification_vectors) {
      assert.ok(typeof v.rain_today === "number", "rain_today must be a number");
      assert.ok(typeof v.rain_yesterday === "number", "rain_yesterday must be a number");
      assert.ok(typeof v.borough === "string", "borough must be a string");
      assert.ok(typeof v.prob_primary === "number", "prob_primary must be a number");
      assert.ok(v.prob_primary >= 0 && v.prob_primary <= 1,
        `prob_primary out of [0,1]: ${v.prob_primary}`);
    }
  });
});

// ---------------------------------------------------------------------------
// nyc_map.json
// ---------------------------------------------------------------------------

describe("nyc_map.json", () => {
  it("contains all 5 NYC boroughs", () => {
    for (const borough of BOROUGHS) {
      assert.ok(
        nycMap.boroughs[borough],
        `nyc_map.json missing borough: ${borough}`
      );
    }
  });

  it("every borough has a non-empty SVG path string", () => {
    for (const borough of BOROUGHS) {
      const path = nycMap.boroughs[borough]?.path;
      assert.ok(typeof path === "string" && path.length > 10,
        `${borough} path is missing or too short`);
    }
  });

  it("station coordinates are valid numbers within SVG viewBox", () => {
    const { station, width, height } = nycMap;
    assert.ok(typeof station === "object", "station must be an object");
    assert.ok(typeof station.x === "number", "station.x must be a number");
    assert.ok(typeof station.y === "number", "station.y must be a number");
    assert.ok(station.x > 0 && station.x < width,
      `station.x=${station.x} outside [0, ${width}]`);
    assert.ok(station.y > 0 && station.y < height,
      `station.y=${station.y} outside [0, ${height}]`);
  });
});

// ---------------------------------------------------------------------------
// thumbnail/thumbnail.svg
// ---------------------------------------------------------------------------

describe("thumbnail/thumbnail.svg", () => {
  it("file exists", () => {
    const p = join(ROOT, "thumbnail", "thumbnail.svg");
    assert.ok(existsSync(p), "thumbnail/thumbnail.svg does not exist");
  });

  it("is 1280x720", () => {
    const svg = readFileSync(join(ROOT, "thumbnail", "thumbnail.svg"), "utf8");
    assert.ok(
      /width="1280"/.test(svg),
      "thumbnail.svg must have width=\"1280\""
    );
    assert.ok(
      /height="720"/.test(svg),
      "thumbnail.svg must have height=\"720\""
    );
  });
});
