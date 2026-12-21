/**
 * Shared Alpaca market clock helper for fetching US equity market status
 * (`GET /v2/clock`) with timeout protection, short-lived caching, and
 * consistent error normalization.
 *
 * @module services/alpacaMarketStatus
 */

const REQUEST_TIMEOUT_MS = 6000;
const CLOCK_CACHE_TTL_MS = 30000;
const DEFAULT_BASE_URL = "https://paper-api.alpaca.markets";

let cachedClock = null;
let cachedAtMs = 0;
let inFlightClockPromise = null;

/**
 * Resolves the Alpaca trading API base URL and credentials from environment
 * variables, supporting both paper and live trading endpoints.
 *
 * @returns {{ baseUrl: string, apiKey: string, apiSecret: string }}
 */
function getAlpacaCredentials() {
    const apiKey = process.env.ALPACA_API_KEY || process.env.APCA_API_KEY_ID || "";
    const apiSecret =
        process.env.ALPACA_API_SECRET ||
        process.env.ALPACA_SECRET_KEY ||
        process.env.APCA_API_SECRET_KEY ||
        "";

    if (!apiKey || !apiSecret) {
        const err = new Error("Missing Alpaca API credentials");
        err.status = 500;
        throw err;
    }

    const rawBaseUrl =
        process.env.ALPACA_TRADING_BASE_URL ||
        process.env.ALPACA_CLOCK_BASE_URL ||
        DEFAULT_BASE_URL;

    return {
        baseUrl: rawBaseUrl.replace(/\/+$/, ""),
        apiKey,
        apiSecret
    };
}

/**
 * Executes an Alpaca clock request with an `AbortController` timeout and
 * maps HTTP/timeout failures into status-annotated errors.
 *
 * @param {URL} url Full Alpaca `/v2/clock` URL.
 * @param {{ apiKey: string, apiSecret: string }} creds Alpaca auth headers.
 * @returns {Promise<Object>} Parsed clock JSON payload.
 */
async function fetchAlpacaClockJson(url, { apiKey, apiSecret }) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                Accept: "application/json",
                "APCA-API-KEY-ID": apiKey,
                "APCA-API-SECRET-KEY": apiSecret
            }
        });

        if (!response.ok) {
            const err = new Error(
                `Alpaca market clock request failed with status ${response.status}`
            );
            err.status = response.status >= 500 ? 502 : response.status;
            throw err;
        }

        return await response.json();
    } catch (error) {
        if (error.name === "AbortError") {
            const timeoutErr = new Error("Alpaca market clock request timed out");
            timeoutErr.status = 504;
            throw timeoutErr;
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}

/**
 * Normalizes Alpaca's `/v2/clock` payload into a predictable shape.
 *
 * @param {Object} raw Clock object returned by Alpaca.
 * @returns {{
 *   isOpen: boolean,
 *   timestamp: string | null,
 *   nextOpen: string | null,
 *   nextClose: string | null
 * }}
 */
function normalizeMarketClock(raw = {}) {
    return {
        isOpen: Boolean(raw.is_open),
        timestamp: typeof raw.timestamp === "string" ? raw.timestamp : null,
        nextOpen: typeof raw.next_open === "string" ? raw.next_open : null,
        nextClose: typeof raw.next_close === "string" ? raw.next_close : null
    };
}

/**
 * Fetches current Alpaca market clock status, deduplicating concurrent calls
 * and caching responses for a short TTL.
 *
 * @param {Object} [options]
 * @param {boolean} [options.forceRefresh=false] Bypass the in-memory cache.
 * @returns {Promise<{
 *   isOpen: boolean,
 *   timestamp: string | null,
 *   nextOpen: string | null,
 *   nextClose: string | null
 * }>}
 */
async function getMarketClock({ forceRefresh = false } = {}) {
    const now = Date.now();
    if (!forceRefresh && cachedClock && now - cachedAtMs < CLOCK_CACHE_TTL_MS) {
        return cachedClock;
    }

    if (!forceRefresh && inFlightClockPromise) {
        return inFlightClockPromise;
    }

    const creds = getAlpacaCredentials();
    const url = new URL(`${creds.baseUrl}/v2/clock`);

    inFlightClockPromise = (async () => {
        const raw = await fetchAlpacaClockJson(url, creds);
        const normalized = normalizeMarketClock(raw);
        cachedClock = normalized;
        cachedAtMs = Date.now();
        return normalized;
    })();

    try {
        return await inFlightClockPromise;
    } finally {
        inFlightClockPromise = null;
    }
}

/**
 * Clears cached clock state (for tests).
 */
function resetMarketClockCache() {
    cachedClock = null;
    cachedAtMs = 0;
    inFlightClockPromise = null;
}

module.exports = {
    getMarketClock,
    resetMarketClockCache
};