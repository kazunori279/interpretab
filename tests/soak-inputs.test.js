import test from "node:test";
import assert from "node:assert/strict";
import { parseReplay, validateReplay } from "./soak-inputs.mjs";

const run = { model: "old", source: "en", target: "ja", voice: "Samantha", direction: "mic",
  micMode: "conversation", judge: "judge", setupHash: "setup" };
const row = { index: 0, original: "Hello", pcmHash: "pcm", run, glossaryTerm: null };

test("following a baseline ignores an incomplete final write", () => {
  assert.deepEqual(parseReplay('{"index":0}\n{"inde', { follow: true }), [{ index: 0 }]);
  assert.deepEqual(parseReplay('{"inde', { follow: true }), []);
  assert.deepEqual(parseReplay('{"index":0}'), [{ index: 0 }]);
});

test("replay permits a different candidate model but requires the same experiment", () => {
  assert.deepEqual(validateReplay([row], { ...run, model: "new" }, []), [row]);
  assert.throws(() => validateReplay([row], { ...run, setupHash: "changed" }, []));
  assert.throws(() => validateReplay([{ ...row, glossaryTerm: "unknown" }], run, []));
  assert.throws(() => validateReplay([{ ...row, pcmHash: null }], run, []));
});

test("following rejects overwritten or truncated baseline data", () => {
  assert.throws(() => validateReplay([{ ...row, original: "changed" }], run, [], [row]));
  assert.throws(() => validateReplay([row], run, [], [row, { ...row, index: 1 }]));
  assert.throws(() => validateReplay([row, { ...row, index: 1, run: { ...run, model: "mixed" } }], run, []));
});
