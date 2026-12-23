// Spreadsheet-safe CSV helpers.
const needsNeutralising = (s) => /^[=+@\t\r]/.test(s) || /^-[^\s]/.test(s); // stops formula injection in Excel/Sheets
const cell = (v) => {
  let s = String(v ?? '');
  if (needsNeutralising(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows) => rows.map((r) => r.map(cell).join(',')).join('\r\n');

export function downloadCsv(filename, rows) {
  const blob = new Blob([`\ufeff${toCsv(rows)}`], { type: 'text/csv;charset=utf-8' }); // BOM so Excel reads UTF-8
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

/** One row per message, so each question and answer is its own line in the sheet. */
export function chatsToRows(chats) {
  const rows = [['Chat', 'Project scope', 'Date and time', 'Sender', 'Type', 'Message', 'AI model']];
  for (const chat of chats) {
    for (const m of chat.messages) {
      if (m.role === 'user') rows.push([chat.title, m.scope || 'All projects', stamp(m.at), 'Project manager', 'Question', m.text, '']);
      else {
        const type = m.error ? 'Error' : m.aiAvailable === false ? 'Computed summary (AI unavailable)' : 'AI answer';
        rows.push([chat.title, m.scope || 'All projects', stamp(m.at), 'WorkSync AI', type, m.error || (m.answer || '').replace(/\*\*/g, ''), m.model || '']);
      }
    }
  }
  return rows;
}

export const slug = (s) => (s || 'chat').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'chat';
export const todayStamp = () => new Date().toISOString().slice(0, 10);
