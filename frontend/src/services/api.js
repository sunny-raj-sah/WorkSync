import axios from 'axios';

export const TOKEN_KEY = 'ws-token';
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 30000 });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (error) => {
    const body = error.response?.data?.error;
    const normalized = {
      status: error.response?.status || 0,
      code: body?.code || (error.response ? 'ERROR' : 'NETWORK'),
      message: body?.message || (error.response ? 'Something went wrong.' : 'Cannot reach the server. Check your connection and try again.'),
      fieldErrors: body?.details && typeof body.details === 'object' ? body.details : {},
      details: body?.details,
    };
    if (normalized.status === 401 && localStorage.getItem(TOKEN_KEY) && !error.config.url.includes('/auth/login')) {
      window.dispatchEvent(new Event('auth:expired'));
    }
    return Promise.reject(normalized);
  }
);

export const errMsg = (e) => e?.message || 'Something went wrong.';
export default api;
