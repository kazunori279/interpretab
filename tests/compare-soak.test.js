import test from "node:test";
import assert from "node:assert/strict";
import { compare, distribution } from "./compare-soak.mjs";

const row = (index, overrides = {}) => ({
  index, original: `sentence ${index}`, pcmHash: `pcm-${index}`, glossaryTerm: null,
  run: { model: "old", source: "en", target: "ja", voice: "Samantha", direction: "mic",
    micMode: "conversation", judge: "judge", setupHash: "setup" },
  passed: true, error: null, audioBytes: 100, responseComplete: true, score: 8,
  firstAudioFromStreamStartSec: 2, firstResponseFromStreamEndSec: -1,
  firstResponseFromStreamStartSec: 1.5,
  ...overrides,
});

test("comparison retains failures and reports incomplete replay separately", () => {
  const result = compare([row(0), row(1), row(2)], [row(0, { score: 9 }),
    row(1, { error: "no response", audioBytes: 0, responseComplete: false,
      firstAudioFromStreamStartSec: null })]);
  assert.equal(result.completeReplay, false);
  assert.equal(result.matchedInputs, 2);
  assert.equal(result.candidate.errors, 1);
  assert.equal(result.candidate.missingAudio, 1);
  assert.equal(result.candidate.score.n, 1);
  assert.equal(result.pairedScoreDelta.mean, 1);
  assert.equal(result.candidate.firstResponseFromStreamEndSec.mean, -1);
  assert.equal(result.candidate.firstAudioFromStreamEndSec.mean, -0.5);
});

test("comparison rejects mismatched inputs, missing metadata, and mixed models", () => {
  for (const replacement of [{ original: "different" }, { pcmHash: "different" },
    { run: {} }, { index: 8 }, { glossaryTerm: "different" }]) {
    assert.throws(() => compare([row(0)], [row(0, replacement)]));
  }
  assert.throws(() => compare([row(0), row(1)], [row(0), row(1, {
    run: { ...row(0).run, model: "another" },
  })]));
});

test("latency statistics preserve zero and negatives and omit missing values", () => {
  assert.deepEqual(distribution([null, undefined, NaN]), { n: 0, mean: null, p50: null, p95: null });
  assert.deepEqual(distribution([-1, 0, 1, null]), { n: 3, mean: 0, p50: 0, p95: 1 });
});

test("transport diagnostics are labeled separately from model-only comparisons", () => {
  const result = compare([row(0)], [row(0, { run: { ...row(0).run, inputMode: "continuous" } })]);
  assert.equal(result.sameInputMode, false);
  assert.equal(result.baseline.inputMode, "legacy-pauses");
  assert.equal(result.candidate.inputMode, "continuous");
});

test("caption artifacts remain visible even when the semantic judge passes them", () => {
  const result = compare([row(0)], [row(0, { outputTranscription: "<no speech detected>こんにちは", score: 10 })]);
  assert.equal(result.candidate.passed, 1);
  assert.equal(result.candidate.captionArtifactTurns, 1);
});

test("glossary attempts include missing responses rather than inflating the hit rate", () => {
  const a = row(0, { glossaryTerm: "Kubernetes", glossarySpoken: true });
  const b = { ...a, error: "no response", glossarySpoken: null };
  const result = compare([a], [b]);
  assert.equal(result.candidate.glossaryAttempts, 1);
  assert.equal(result.candidate.glossaryChecked, 0);
  assert.equal(result.candidate.glossarySpoken, 0);
});
