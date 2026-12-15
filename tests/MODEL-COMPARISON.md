# Evaluating Gemini 3.8 Live

The checked-in defaults are `gemini-3.1-flash-live-preview` for conversation and
`gemini-3.5-live-translate-preview` for simultaneous microphone/tab translation.
No production defaults have been changed by this evaluation setup.

Google's [3.8 migration guide](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-live)
describes migration from 3.1. This evaluation is limited to **two-way conversation**;
simultaneous translation stays on 3.5. The current conversation setup already omits
thinking configuration, proactive-audio configuration, and affective-dialog configuration,
which the migration guide calls out.

## 1. Check real audio in conversation mode

Use a local key file and fresh log paths. These commands spend real Gemini quota.

```sh
node tests/soak.mjs /tmp/key.txt --direction mic --mic-mode conversation --model gemini-3.8-live --duration 90 --log smoke-38.jsonl
```

## 2. Run a baseline and replay it against the candidate

```sh
node tests/soak.mjs /tmp/key.txt --direction mic --mic-mode conversation --model gemini-3.1-flash-live-preview --duration 3600 --log baseline-31.jsonl
node tests/soak.mjs /tmp/key.txt --direction mic --mic-mode conversation --model gemini-3.8-live --duration 7200 --replay baseline-31.jsonl --log candidate-38.jsonl
node tests/compare-soak.mjs baseline-31.jsonl candidate-38.jsonl > comparison-31-38.json
```

Replay ends when all baseline sentences have been sent or its duration limit is reached.
The larger limit allows a slower candidate to finish the corpus. Replay validates the
language pair, voice, mode, judge and setup (including glossary), and verifies that `say`
produced identical PCM before streaming each sentence. Use the same machine and installed
voice. Baseline generation errors need a fresh baseline, since they have no input to replay.

To overlap the runs, start the baseline first and wait until it writes a successful row.
Add `--follow-replay` to the candidate command. It consumes completed baseline rows as
they arrive and stops at the baseline's `.summary.json` marker. Use new paths so that a
previous summary cannot terminate a new run. Both sessions use quota concurrently; this
keeps their wall-clock conditions closer but is not an isolated load measurement.

`--continuous-input` is a separate transport diagnostic: it sends PCM silence during
idle periods, as a live microphone does. The legacy harness stops sending after two
seconds of trailing silence. Google's [automatic VAD guidance](https://ai.google.dev/gemini-api/docs/live-api/capabilities)
requires `audioStreamEnd` when a stream pauses for over a second; the legacy harness
does not send that event. An apparent timeout can therefore be a buffering artifact.
The comparison explicitly marks different input modes. Do not attribute improvements
from changing both model and input mode solely to the model.

Run the reverse language direction separately with `--source ja --target en --voice Kyoko`
on both commands. Also run `tests/conversation.mjs --model gemini-3.8-live` with the key
file as its first argument to exercise alternating speakers in a single session.

## 3. Interpret the evidence

The comparison reports matched input counts, pass/error counts, missing audio, incomplete
responses, glossary pronunciation hits, score distributions, audio latency p50/p95, and
paired candidate-minus-baseline score/audio latency deltas. Failures remain in the counts;
quality scores are conditional on successful scoring. Judge failures are errors, not proof
of a bad translation. Inspect the JSONL reasons before assigning blame.

New timing fields use PCM stream boundaries, including the existing one-second TTS padding
at each end. `firstResponseFromStreamEndSec` preserves negative values for simultaneous
output. `firstAudioFromStreamStartSec` measures audio separately from captions. Legacy
`firstResponseSec` and `turnCompleteSec` remain clamped for old report compatibility.
Completion measures transcript/turn completion, not completion of speaker playback.

Read both `.summary.json` files as well: elapsed duration, session failures and goAway
counts matter even when the matched-input comparison looks good. Replay omits sentence
generation delays and can finish earlier than the baseline. An hour-long baseline does
not imply an hour-long candidate run. Extend the experiment if either model has insufficient
duration or has not exercised session rollover. Repeat with model order reversed to check
time-of-day effects. Single-speaker synthetic speech and model-judged transcripts cannot
establish real microphone echo behavior, bidirectional routing, or spoken audio fidelity.

Do not promote on handshake success or average score alone. Review missing responses,
tail latency, glossary regressions and handover failures, and listen to representative
audio through the extension before choosing a default for all clients. Production rollout
and pricing changes are separate from these tests.
