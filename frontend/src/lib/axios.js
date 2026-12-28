import axios from "axios";
import toast from "react-hot-toast";

const BASE_URL =
  import.meta.env.MODE === "development"
    ? "http://localhost:5001/api"
    : import.meta.env.VITE_API_URL;

const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
});

let onTokenRefreshed = () => {};
let onSessionExpired = () => {};
let refreshPromise = null;

export const setupInterceptor = (getToken, handleRefreshed, handleExpired) => {
  onTokenRefreshed = handleRefreshed;
  onSessionExpired = handleExpired;

  api.interceptors.request.use((config) => {
    const token = getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (!error.response) {
      // Request never reached the server — no internet, DNS failure, or backend fully down
      if (!navigator.onLine) {
        toast.error("You're offline. Reconnect and try again.");
      } else {
        toast.error("Couldn't reach the server. Please try again shortly.");
      }
      return Promise.reject(error);
    }

    const original = error.config;
    // only the message protectRoute sends for a bad or expired access token
    const tokenExpired =
      error.response.status === 401 &&
      error.response.data?.message === "Not authorized, token invalid";

    if (!tokenExpired || original._retried) return Promise.reject(error);
    original._retried = true;

    try {
      // requests that fail together share one refresh call
      refreshPromise ??= api.get("/auth/refresh").finally(() => {
        refreshPromise = null;
      });
      const { data } = await refreshPromise;
      onTokenRefreshed(data.accessToken);
    } catch (refreshError) {
      if (refreshError.response?.status === 401) onSessionExpired();
      return Promise.reject(error);
    }

    return api(original);
  },
);

export default api;
