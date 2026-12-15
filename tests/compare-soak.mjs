/** Compare matching soak inputs; usage: node tests/compare-soak.mjs old.jsonl new.jsonl */
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export function distribution(values) {
  const xs = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!xs.length) return { n: 0, mean: null, p50: null, p95: null };
  const percentile = p => xs[Math.max(0, Math.ceil(p * xs.length) - 1)];
  return { n: xs.length, mean: xs.reduce((a, b) => a + b, 0) / xs.length,
    p50: percentile(0.5), p95: percentile(0.95) };
}

export function compare(baseline, candidate) {
  if (!baseline.length || !candidate.length) throw new Error("Both runs must contain results");
  const metadata = ["source", "target", "voice", "direction", "micMode", "judge", "setupHash"];
  for (const rows of [baseline, candidate]) {
    if (rows.some((r, i) => r.index !== i || !r.run?.model ||
      r.run.model !== rows[0].run.model ||
      r.run.inputMode !== rows[0].run.inputMode ||
      metadata.some(k => !r.run[k] || r.run[k] !== baseline[0].run?.[k]))) {
      throw new Error("Run metadata differs, is missing, or contains mixed runs");
    }
  }
  const n = Math.min(baseline.length, candidate.length);
  for (let i = 0; i < n; i++) {
    const a = baseline[i], b = candidate[i];
    if (a.original !== b.original || !a.pcmHash || a.pcmHash !== b.pcmHash ||
        a.glossaryTerm !== b.glossaryTerm) throw new Error(`Inputs differ at iteration ${i}`);
  }
  const summarize = rows => ({
    model: rows[0].run.model,
    inputMode: rows[0].run.inputMode || "legacy-pauses",
    iterations: rows.length,
    passed: rows.filter(r => !r.error && r.passed).length,
    errors: rows.filter(r => r.error).length,
    missingAudio: rows.filter(r => !r.audioBytes).length,
    incomplete: rows.filter(r => !r.responseComplete).length,
    captionArtifactTurns: rows.filter(r => /<no speech\b|<\/no>/i.test(r.outputTranscription || "")).length,
    handoverTurns: rows.filter(r => r.cutover).length,
    glossarySpoken: rows.filter(r => r.glossarySpoken === true).length,
    glossaryAttempts: rows.filter(r => r.glossaryTerm).length,
    glossaryChecked: rows.filter(r => r.glossarySpoken !== null && r.glossarySpoken !== undefined).length,
    score: distribution(rows.filter(r => !r.error).map(r => r.score)),
    firstAudioFromStreamStartSec: distribution(rows.map(r => r.firstAudioFromStreamStartSec)),
    firstAudioFromStreamEndSec: distribution(rows.map(r =>
      [r.firstAudioFromStreamStartSec, r.firstResponseFromStreamStartSec, r.firstResponseFromStreamEndSec]
        .every(Number.isFinite)
        ? r.firstAudioFromStreamStartSec - r.firstResponseFromStreamStartSec + r.firstResponseFromStreamEndSec
        : null)),
    firstResponseFromStreamEndSec: distribution(rows.map(r => r.firstResponseFromStreamEndSec)),
    completionAfterStreamEndSec: distribution(rows.map(r => r.turnCompleteSec)),
  });
  const a = baseline.slice(0, n), b = candidate.slice(0, n);
  return {
    matchedInputs: n, baselineTotal: baseline.length, candidateTotal: candidate.length,
    completeReplay: baseline.length === candidate.length,
    sameInputMode: (baseline[0].run.inputMode || "legacy-pauses") ===
      (candidate[0].run.inputMode || "legacy-pauses"),
    baseline: summarize(a), candidate: summarize(b),
    pairedScoreDelta: distribution(a.flatMap((r, i) =>
      !r.error && !b[i].error ? [b[i].score - r.score] : [])),
    pairedFirstAudioDeltaSec: distribution(a.flatMap((r, i) =>
      Number.isFinite(r.firstAudioFromStreamStartSec) && Number.isFinite(b[i].firstAudioFromStreamStartSec)
        ? [b[i].firstAudioFromStreamStartSec - r.firstAudioFromStreamStartSec] : [])),
    pairedFirstAudioOnPassingTurnsDeltaSec: distribution(a.flatMap((r, i) =>
      r.passed && b[i].passed && !r.error && !b[i].error &&
      Number.isFinite(r.firstAudioFromStreamStartSec) && Number.isFinite(b[i].firstAudioFromStreamStartSec)
        ? [b[i].firstAudioFromStreamStartSec - r.firstAudioFromStreamStartSec] : [])),
    notes: "Matched inputs only. Negative latency delta is faster; positive score delta is better. " +
      "Timing includes TTS padding; these are stream boundaries, not detected speech boundaries. " +
      "Judge scores are estimates. Inspect both .summary.json files for elapsed time and session failures; " +
      "an incomplete replay or short run cannot establish soak stability. " +
      "If sameInputMode is false, this is a transport diagnostic, not a model-only comparison.",
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = process.argv.slice(2);
  if (paths.length !== 2) throw new Error("usage: node tests/compare-soak.mjs baseline.jsonl candidate.jsonl");
  const read = path => fs.readFileSync(path, "utf8").trim().split("\n").map(JSON.parse);
  console.log(JSON.stringify(compare(...paths.map(read)), null, 2));
}
