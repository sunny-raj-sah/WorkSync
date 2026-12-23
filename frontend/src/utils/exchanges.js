/**
 * A chat is a flat list of messages. An "exchange" is one question plus the answer to it.
 * The history panel lists exchanges so each one can be selected, deleted or downloaded on its own.
 */
export function groupExchanges(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role === 'user') out.push({ id: m.id, q: m, a: null, ids: [m.id] });
    else if (out.length && !out[out.length - 1].a) { const x = out[out.length - 1]; x.a = m; x.ids.push(m.id); }
    else out.push({ id: m.id, q: null, a: m, ids: [m.id] }); // answer whose question was removed
  }
  return out;
}

export const exchangeText = (x) => x.q?.text || x.a?.answer || x.a?.error || 'Answer';
