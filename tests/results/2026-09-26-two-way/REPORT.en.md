# Two-way conversation mode: Gemini 3.1 vs. 3.8

Test date: September 26, 2026 (Japan time). Status: complete.

Models compared: `gemini-3.1-flash-live-preview` and `gemini-3.8-live`. The simultaneous translation model (3.5) and production defaults remain unchanged.

**Recommendation: do not make 3.8 the default for all clients’ two-way conversations with the current configuration.** Connections and short alternating conversations worked, but the longer matched-input tests showed lower translation pass rates and higher tail latency. These results assess the current client integration, not the model’s capabilities in isolation.

## Test conditions

- Used the production conversation configuration and `SessionLoop`: English to Japanese, macOS Samantha speech synthesis, a 101-entry glossary, and a glossary term in every third input.
- Replayed the 3.1 input sentences on 3.8. Verified matching text, audio PCM SHA-256 hashes, languages, voice, configuration, glossary, and judging model.
- Used `gemini-2.5-flash-lite` for automated scoring. Pass rates include all attempts; mean scores include only attempts that could be scored.
- Tested both the existing input pattern and continuous input that sends silent PCM during idle periods. The long soak tests did not use the duplex gate. Multiple sessions ran concurrently, so this was not an isolated-load benchmark.

## Continuous-input comparison

336 identical input sentences. Full replay completed: yes.

| Metric | 3.1 | 3.8 |
|---|---:|---:|
| Passed | 328/336 (97.6%) | 261/336 (77.7%) |
| Mean score / 10 | 9.704 | 8.530 |
| Errors | 1 | 0 |
| Missing audio | 1 | 0 |
| Incomplete responses | 1 | 0 |
| Turns with a “no speech” marker in captions | 0 | 7 |
| First audio after input streaming ends: p50, seconds | -0.024 | 0.081 |
| First audio after input streaming ends: p95, seconds | 0.590 | 1.025 |
| Transcript matches to the configured glossary pronunciation | 60/112 | 88/112 |

For the 256 inputs that passed on both models, the median paired difference in time from input streaming **start** to first audio (3.8 minus 3.1) was **+0.277 seconds**. A positive value means 3.8 was slower.

The latency figures in the table use the **end** of input PCM streaming as their reference. Inputs include one second of trailing silence; negative values mean response audio arrived before input streaming ended. An incomplete translation can also arrive quickly, so latency and quality must be considered separately. Attempts with no response audio are excluded from the latency distribution.

## Existing soak input pattern

336 identical input sentences. Full replay completed: yes.

| Metric | 3.1 | 3.8 |
|---|---:|---:|
| Passed | 330/336 (98.2%) | 311/336 (92.6%) |
| Mean score / 10 | 9.804 | 9.588 |
| Errors | 0 | 6 |
| Missing audio | 0 | 6 |
| Incomplete responses | 0 | 6 |
| Turns with a “no speech” marker in captions | 0 | 0 |
| First audio after input streaming ends: p50, seconds | 0.067 | 0.152 |
| First audio after input streaming ends: p95, seconds | 0.168 | 1.083 |
| Transcript matches to the configured glossary pronunciation | 72/112 | 96/112 |

The existing harness sends two seconds of silence after each utterance, then stops sending audio. The [official VAD documentation](https://ai.google.dev/gemini-api/docs/live-api/capabilities) instructs clients to send `audioStreamEnd` to flush cached audio when streaming pauses for more than one second. The existing harness does not send that notification. Missing responses under this condition therefore cannot be attributed solely to a model defect.

## Translation examples

The Japanese output transcripts are preserved verbatim below.

Input #1: Mountains shape landscapes and influence cultures across diverse geographical regions.

- 3.1: 山は多様な地域の景観を形作り、文化に影響を与えています
- 3.8: ヌーサイトランド山さまざまな地理的地域にわたる文化を考察します。

Input #8: Regular exercise and a balanced diet are key to maintaining good health and preventing illness.

- 3.1: 定期的な運動とバランスの取れた食事は、良好な健康を維持するための鍵です。
- 3.8: &lt;no speech detected&gt;健康を維持し、病気を予防するための鍵です。

Input #18: The new app uses Firestore to efficiently store and retrieve user data in real-time.

- 3.1: 新しいアプリは、Firestoreを使ってユーザーのデータをリアルタイムで効率よく保存、取得しています。
- 3.8: リアルタイムでユーザーデータを取得するため、

## Session stability

| Run | Duration, seconds | Connections ready/opened | Connection failures | goAway notifications | Server disconnects |
|---|---:|---:|---:|---:|---:|
| baseline-31 | 4212 | 8/8 | 0 | 7 | 0 |
| candidate-38 | 4217 | 2/2 | 0 | 1 | 0 |
| continuous-31 | 3994 | 8/8 | 0 | 9 | 0 |
| continuous-38 | 3945 | 2/2 | 0 | 1 | 0 |

The `goAway` column counts notifications. A connection may receive multiple notifications, so this is not necessarily the number of session handovers. In these runs, 3.1 received renewal requests approximately every nine minutes. For 3.8, the first request arrived at 57 minutes 10 seconds under both input conditions.

## Alternating conversation and wire behavior

A separate conversation test replayed the same 12 utterances—six English and six Japanese—with the microphone duplex gate and playback waiting behavior modeled. Neither model ignored an utterance or responded in the source language instead of translating. Mean scores were 9.83 for 3.1 and 9.42 for 3.8. This was a short functional check, not a one-hour bidirectional conversation soak.

The 3.8 wire check confirmed 24 kHz PCM output. `generationComplete` and `turnComplete` arrived separately, approximately five seconds apart in the observed sample. The existing client treats both as an internal `turnComplete` event, so turn-boundary behavior requires further investigation.

## Assessment and limitations

3.8 achieved more transcript matches to the configured glossary pronunciations, but overall sentence quality was lower. We do not recommend making 3.8 the default for all clients’ two-way conversations with the current settings. Connections and short alternating conversations worked, while the longer matched-input tests exposed omissions, broken word order, and unwanted caption markers.

These findings apply to this client configuration, synthetic speech, and language pair. They are not a general benchmark of 3.8. The long soak used successive one-way inputs without reproducing the microphone duplex gate or playback waiting behavior; those were covered only by the short conversation test. Scoring assessed model-generated output transcripts, not independent listening evaluations of the output audio. Automated judging can also overlook omissions, so representative examples were reviewed.

Before switching defaults, investigate 3.8 turn boundaries and the client’s completion-event handling, verify bidirectional audio, captions, and echo suppression in the actual browser, then repeat the comparison with identical inputs.

## Files

- `comparison-continuous.json` / `comparison-legacy.json`: matched-input statistics and differences.
- `*.jsonl`: inputs, recognition results, translations, latency, and scoring reasons.
- `*.summary.json` / `*.report`: duration and session statistics.
- `conversation-31.report` / `conversation-38.report`: the same 12-utterance alternating conversation.
- `wire-38.console.log`: audio format and event ordering; session-resumption handles have been removed.

Starting code revision: `77cf1cc85eb4c291caa6aa936ac0e1c31efd88d1`. Comparison harness changes are in the working tree.

All 248 unit tests, including the comparison tooling tests, passed. Syntax checks and `git diff --check` also passed (see `unit-tests.log`).
