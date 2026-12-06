import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';

const api = axios.create({
  baseURL: '/api/v1',
});

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  // Only our own API gets the token: never an absolute or protocol-relative URL
  // ("https://…", "//host/…"), which axios would send to another site.
  const url = config.url ?? '';
  const isOwnApi = !/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^\s*[\\/]{2}/.test(url);
  if (token && isOwnApi) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let isRefreshing = false;
let failedQueue: Array<{ resolve: (token: string) => void; reject: (err: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as any;
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null;
      if (refreshToken) {
        try {
          const res = await axios.post('/api/v1/auth/refresh', { refreshToken });
          const { accessToken, refreshToken: newRefreshToken } = res.data.data;
          localStorage.setItem('accessToken', accessToken);
          if (newRefreshToken) localStorage.setItem('refreshToken', newRefreshToken);

          api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;

          processQueue(null, accessToken);
          isRefreshing = false;

          return api(originalRequest);
        } catch (refreshErr) {
          processQueue(refreshErr, null);
          isRefreshing = false;

          if (typeof window !== 'undefined') {
            localStorage.clear();
            window.location.href = '/login';
          }
          return Promise.reject(refreshErr);
        }
      } else {
        isRefreshing = false;
        if (typeof window !== 'undefined') {
          localStorage.clear();
          window.location.href = '/login';
        }
      }
    }

    // Global HTTP Error Toast notifications for all API errors
    if (error.response && typeof window !== 'undefined') {
      const status = error.response.status;
      const data = error.response.data as any;
      const rawMsg = data?.message || data?.error;
      const message = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;

      // Do NOT show Toast popups for 403 plan restriction / access errors.
      // Feature pages render the in-page <UpgradeGate /> component for plan restrictions.
      if (status >= 400 && status < 500 && status !== 401 && status !== 403) {
        const toastId = typeof message === 'string' ? message : 'client-error';
        toast.error(message || 'Action Failed', {
          id: toastId,
        });
      } else if (status >= 500) {
        toast.error('Server Error', {
          description: 'An unexpected error occurred on the server. Please try again later.',
          id: 'toast-500-server-error',
        });
      }
    }

    return Promise.reject(error);
  },
);

export default api;

export const authApi = {
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => api.post('/auth/reset-password', { token, password }),
};

