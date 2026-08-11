// Day 6/Axios integration: central API client that auto-attaches the JWT
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If a request that WE believed was authenticated (i.e. we attached a
// Bearer token) comes back 401, the token is expired/invalid server-side.
// Rather than showing a confusing "No token provided" banner mid-workflow,
// clear the stale session and send the user back to login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const sentAuthHeader = Boolean(error.config?.headers?.Authorization);

    if (status === 401 && sentAuthHeader) {
      localStorage.removeItem("user");
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default api;
