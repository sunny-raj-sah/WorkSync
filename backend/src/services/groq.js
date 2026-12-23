import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

/**
 * Minimal server-side Groq client. The key never leaves the backend.
 * Maps provider failures to friendly AppErrors so callers can degrade gracefully.
 */
export async function groqChat({ system, user, json = false, temperature = 0.2, maxTokens = 1000 }) {
  if (!env.groqKey) throw new AppError(503, 'AI_NOT_CONFIGURED', 'AI assistant is not configured on this server.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.groqKey}` },
      body: JSON.stringify({
        model: env.groqModel,
        temperature,
        max_tokens: maxTokens,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (res.status === 429) throw new AppError(429, 'AI_RATE_LIMITED', 'The AI service is busy right now. Please try again in a minute.');
    if (res.status === 401 || res.status === 403) throw new AppError(503, 'AI_NOT_CONFIGURED', 'The AI provider rejected the server API key.');
    if (!res.ok) throw new AppError(502, 'AI_UNAVAILABLE', 'The AI service returned an error. Please try again later.');
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new AppError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an empty response.');
    return content;
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err.name === 'AbortError') throw new AppError(504, 'AI_TIMEOUT', 'The AI service took too long to respond.');
    throw new AppError(503, 'AI_UNAVAILABLE', 'Could not reach the AI service.');
  } finally {
    clearTimeout(timer);
  }
}
