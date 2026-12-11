/**
 * Unit tests for the Central Park live-rain helper logic used in App.tsx.
 * Tests clampRain(), response parsing, clamping for >4.0", and error handling.
 * No live network calls — all fetch interactions are mocked.
 *
 * Run with: node --test tests/central_park_rain.test.mjs
 */

import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// ── Pure helper (duplicated here so tests have no import-time side-effects) ──

/** Clamp v to [0, 4] and round to one decimal place (slider step=0.1). */
function clampRain(v) {
  return Math.round(Math.min(4.0, Math.max(0.0, v)) * 10) / 10;
}

/**
 * Minimal async replica of the fetch-then-parse logic from App.tsx.
 * Returns { yesterday, today } on success; throws on error.
 */
async function parseCpResponse(mockFetch, url) {
  const r = await mockFetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = await r.json();
  const sums = data?.daily?.precipitation_sum;
  if (!Array.isArray(sums) || sums.length < 2) {
    throw new Error('Unexpected response shape');
  }
  return {
    yesterday: clampRain(sums[0] ?? 0),
    today:     clampRain(sums[1] ?? 0),
  };
}

// ── Helper: build a mock fetch that returns a JSON payload ──────────────────

function mockFetchOk(payload) {
  return async (_url) => ({
    ok: true,
    json: async () => payload,
  });
}

function mockFetchHttpError(status) {
  return async (_url) => ({
    ok: false,
    status,
    json: async () => ({}),
  });
}

function mockFetchNetworkError(message) {
  return async (_url) => { throw new Error(message); };
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('clampRain()', () => {
  it('passes through a normal value unchanged', () => {
    assert.equal(clampRain(1.3), 1.3);
  });

  it('rounds to one decimal place', () => {
    assert.equal(clampRain(0.549), 0.5);
    assert.equal(clampRain(0.550), 0.6);
  });

  it('clamps values below 0 to 0.0', () => {
    assert.equal(clampRain(-0.5), 0.0);
  });

  it('clamps values above 4 to 4.0', () => {
    assert.equal(clampRain(5.0),  4.0);
    assert.equal(clampRain(4.01), 4.0);
    assert.equal(clampRain(4.0),  4.0);
  });

  it('handles null/undefined-like 0 substitution', () => {
    assert.equal(clampRain(0), 0.0);
  });
});

describe('parseCpResponse() — normal parsing', () => {
  it('maps precipitation_sum[0] → yesterday, [1] → today', async () => {
    const payload = { daily: { precipitation_sum: [0.42, 1.78] } };
    const result = await parseCpResponse(mockFetchOk(payload), 'https://example.com');
    assert.equal(result.yesterday, 0.4);
    assert.equal(result.today,     1.8);
  });

  it('rounds correctly from float API values', async () => {
    const payload = { daily: { precipitation_sum: [0.0, 0.0] } };
    const result = await parseCpResponse(mockFetchOk(payload), 'https://example.com');
    assert.equal(result.yesterday, 0.0);
    assert.equal(result.today,     0.0);
  });
});

describe('parseCpResponse() — clamping values above 4.0"', () => {
  it('clamps yesterday > 4.0 to 4.0', async () => {
    const payload = { daily: { precipitation_sum: [6.2, 1.5] } };
    const result = await parseCpResponse(mockFetchOk(payload), 'https://example.com');
    assert.equal(result.yesterday, 4.0);
    assert.equal(result.today,     1.5);
  });

  it('clamps today > 4.0 to 4.0', async () => {
    const payload = { daily: { precipitation_sum: [0.5, 9.9] } };
    const result = await parseCpResponse(mockFetchOk(payload), 'https://example.com');
    assert.equal(result.yesterday, 0.5);
    assert.equal(result.today,     4.0);
  });

  it('clamps both values when both exceed 4.0', async () => {
    const payload = { daily: { precipitation_sum: [4.1, 10.0] } };
    const result = await parseCpResponse(mockFetchOk(payload), 'https://example.com');
    assert.equal(result.yesterday, 4.0);
    assert.equal(result.today,     4.0);
  });
});

describe('parseCpResponse() — error handling (no live network calls)', () => {
  it('throws on HTTP error status', async () => {
    await assert.rejects(
      () => parseCpResponse(mockFetchHttpError(503), 'https://example.com'),
      /HTTP 503/,
    );
  });

  it('throws on network-level error', async () => {
    await assert.rejects(
      () => parseCpResponse(mockFetchNetworkError('Failed to fetch'), 'https://example.com'),
      /Failed to fetch/,
    );
  });

  it('throws when daily.precipitation_sum is missing', async () => {
    const payload = { daily: {} };
    await assert.rejects(
      () => parseCpResponse(mockFetchOk(payload), 'https://example.com'),
      /Unexpected response shape/,
    );
  });

  it('throws when precipitation_sum has fewer than 2 elements', async () => {
    const payload = { daily: { precipitation_sum: [1.0] } };
    await assert.rejects(
      () => parseCpResponse(mockFetchOk(payload), 'https://example.com'),
      /Unexpected response shape/,
    );
  });

  it('throws when daily key is entirely absent', async () => {
    const payload = {};
    await assert.rejects(
      () => parseCpResponse(mockFetchOk(payload), 'https://example.com'),
      /Unexpected response shape/,
    );
  });
});
