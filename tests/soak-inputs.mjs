/** Read only completed records when following a running baseline. */
export function parseReplay(text, { follow = false } = {}) {
  const complete = follow ? text.slice(0, text.lastIndexOf("\n") + 1) : text;
  return complete.split("\n").filter(line => line.trim()).map(JSON.parse);
}

export function validateReplay(rows, run, glossary, previous = []) {
  if (!rows.length) throw new Error("Replay requires at least one completed baseline row");
  if (rows.length < previous.length) throw new Error("Replay source was truncated");
  const keys = ["source", "target", "voice", "direction", "micMode", "judge", "setupHash"];
  for (const [i, row] of rows.entries()) {
    if (row.index !== i || !row.original?.trim() || !row.pcmHash || !row.run?.model ||
        row.run.model !== rows[0].run.model || keys.some(k => row.run?.[k] !== run[k]) ||
        (row.glossaryTerm && !glossary.some(e => e.source === row.glossaryTerm))) {
      throw new Error(`Replay input or metadata differs at row ${i}`);
    }
    if (previous[i] && JSON.stringify(previous[i]) !== JSON.stringify(row)) {
      throw new Error(`Replay source changed at row ${i}`);
    }
  }
  return rows;
}
