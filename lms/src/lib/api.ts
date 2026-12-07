import axios, { AxiosError } from 'axios';

/** Same envelope as the HR app: { success, data, meta }. */
export const unwrap = <T = any>(res: any): T => res?.data?.data ?? res?.data;

export const errMsg = (e: any, fallback = 'Something went wrong') => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || fallback;
};

/** Tells the API to keep the LMS refresh token in its own httpOnly cookie (never readable by scripts). */
export const APP_HEADERS = { 'x-wefik-app': 'lms' };

const api = axios.create({ baseURL: '/api/v1', headers: APP_HEADERS });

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
  // An older version kept the refresh token in localStorage: send it once, the API moves it into the cookie.
  const legacy = localStorage.getItem('lms.refreshToken');
  const before = localStorage.getItem('lms.accessToken');
  try {
    const res = await axios.post('/api/v1/auth/refresh', legacy ? { refreshToken: legacy } : {}, { headers: APP_HEADERS });
    const { accessToken } = unwrap(res);
    localStorage.setItem('lms.accessToken', accessToken);
    localStorage.removeItem('lms.refreshToken');
    return accessToken;
  } catch {
    // Another tab may have just used the single-use refresh token: take its new access token.
    const now = localStorage.getItem('lms.accessToken');
    return now && now !== before ? now : null;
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
    // The API refuses everything while a temporary password is still in use (it is changed in the HR portal).
    const msg = (error.response?.data as any)?.message;
    if (error.response?.status === 403 && typeof msg === 'string' && msg.startsWith('Change your temporary password')) {
      clearSession();
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) window.location.href = '/login?reason=password';
    }
    return Promise.reject(error);
  },
);

export function saveSession(data: { accessToken: string; refreshToken?: string; user?: any }) {
  localStorage.setItem('lms.accessToken', data.accessToken);
  localStorage.removeItem('lms.refreshToken'); // kept in an httpOnly cookie by the API
  if (data.user) localStorage.setItem('lms.user', JSON.stringify(data.user));
}

export function clearSession() {
  localStorage.removeItem('lms.accessToken');
  localStorage.removeItem('lms.refreshToken');
  localStorage.removeItem('lms.user');
}

export const hasSession = () => typeof window !== 'undefined' && !!localStorage.getItem('lms.accessToken');

export default api;

/** Fetch a file from our API with the token and save it (a bare link would not carry the token). */
export async function downloadFile(path: string, fileName: string) {
  const res = await api.get(path, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
