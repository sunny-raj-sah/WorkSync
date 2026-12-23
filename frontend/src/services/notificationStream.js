import api, { TOKEN_KEY } from './api.js';

const BASE = import.meta.env.VITE_API_URL || '/api';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseFrame(frame) {
  let event = 'message'; const data = [];
  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).trim());
  }
  if (!data.length) return null; // comment / heartbeat
  try { return { event, data: JSON.parse(data.join('\n')) }; } catch { return null; }
}

/**
 * Real-time notifications. Two transports:
 *  - "stream" (default): Server-Sent Events over fetch, so the JWT travels in a header (never in the URL).
 *    Reconnects with back-off.
 *  - "poll": asks the API for anything newer every `pollMs`. Used on serverless hosting (Vercel), which cannot
 *    keep a connection open. The stream also falls back to polling by itself if the server says it is unsupported.
 * Returns a function that stops everything.
 */
export function connectNotifications({ onNotification, onStatus, onReady, mode = 'stream', getSince = () => undefined, pollMs = 15000 }) {
  let stopped = false;
  let controller;
  let pollTimer = null;

  const startPolling = () => {
    if (pollTimer || stopped) return;
    onStatus('polling');
    pollTimer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return; // do not poll background tabs
      try {
        const since = getSince();
        const { data } = await api.get('/notifications', { params: { limit: 30, ...(since ? { since } : {}) } });
        [...data.notifications].reverse().forEach(onNotification); // oldest first
      } catch { /* offline or API asleep: try again next tick */ }
    }, pollMs);
  };

  if (mode === 'poll') { startPolling(); return () => { stopped = true; clearInterval(pollTimer); }; }

  (async () => {
    let delay = 1000;
    while (!stopped) {
      controller = new AbortController();
      try {
        onStatus('connecting');
        const res = await fetch(`${BASE}/notifications/stream`, {
          headers: { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}`, Accept: 'text/event-stream' }, signal: controller.signal,
        });
        if (res.status === 401) { window.dispatchEvent(new Event('auth:expired')); return; }
        if (res.status === 501 || res.status === 404) { startPolling(); return; } // serverless host: no streaming
        if (!res.ok || !res.body) throw new Error('stream failed');
        onStatus('live'); delay = 1000;
        const reader = res.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
          let i;
          while ((i = buffer.indexOf('\n\n')) >= 0) {
            const frame = parseFrame(buffer.slice(0, i)); buffer = buffer.slice(i + 2);
            if (frame?.event === 'notification') onNotification(frame.data);
            else if (frame?.event === 'ready') onReady();
          }
        }
      } catch { if (stopped) return; }
      if (stopped) return;
      onStatus('reconnecting');
      await sleep(delay); delay = Math.min(delay * 2, 30000);
    }
  })();
  return () => { stopped = true; controller?.abort(); clearInterval(pollTimer); };
}
