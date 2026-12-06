import axios, { AxiosError } from 'axios';

/** Same envelope as the HR app: { success, data, meta }. */
export const unwrap = <T = any>(res: any): T => res?.data?.data ?? res?.data;

export const errMsg = (e: any, fallback = 'Something went wrong') => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || fallback;
};

const api = axios.create({ baseURL: '/api/v1' });

api.interceptors.request.use((config) => {
  // Only ever attach the token to our own relative API paths.
  const url = config.url ?? '';
  const relative = !/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^\s*[\\/]{2}/.test(url);
  const token = typeof window !== 'undefined' ? localStorage.getItem('lms.accessToken') : null;
  if (token && relative) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string | null> | null = null;

async function refresh(): Promise<string | null> {
  const rt = localStorage.getItem('lms.refreshToken');
  if (!rt) return null;
  try {
    const res = await axios.post('/api/v1/auth/refresh', { refreshToken: rt });
    const { accessToken, refreshToken } = unwrap(res);
    localStorage.setItem('lms.accessToken', accessToken);
    if (refreshToken) localStorage.setItem('lms.refreshToken', refreshToken);
    return accessToken;
  } catch {
    return null;
  }
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as any;
    if (error.response?.status === 401 && original && !original._retry && !original.url?.includes('/auth/')) {
      original._retry = true;
      refreshing = refreshing ?? refresh().finally(() => (refreshing = null));
      const token = await refreshing;
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
      clearSession();
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);

export function saveSession(data: { accessToken: string; refreshToken: string; user?: any }) {
  localStorage.setItem('lms.accessToken', data.accessToken);
  localStorage.setItem('lms.refreshToken', data.refreshToken);
  if (data.user) localStorage.setItem('lms.user', JSON.stringify(data.user));
}

export function clearSession() {
  localStorage.removeItem('lms.accessToken');
  localStorage.removeItem('lms.refreshToken');
  localStorage.removeItem('lms.user');
}

export const hasSession = () => typeof window !== 'undefined' && !!localStorage.getItem('lms.accessToken');

export default api;
