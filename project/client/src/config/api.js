/**
 * Shared client configuration for backend API requests across different
 * client and server origins (e.g., separate Vite dev port or deployed API host).
 *
 * @module config/api
 */

const RAW_API_BASE_URL = "http://localhost:3000";

/**
 * Normalized base URL for the backend server with no trailing slash.
 * Example: "http://localhost:5000" or "https://api.yourdomain.com"
 *
 * @type {string}
 */
export const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, "");

/**
 * Joins `API_BASE_URL` with a relative API path such as `"/api/news"`.
 *
 * @param {string} path - API path starting with `/` or relative segment.
 * @returns {string} Full request URL targeting the backend server.
 */
export function buildApiUrl(path) {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${API_BASE_URL}${normalizedPath}`;
}