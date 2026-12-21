/**
 * Alpaca Market Data news helper for fetching articles from
 * `GET https://data.alpaca.markets/v1beta1/news` with timeout protection
 * and consistent article normalization.
 *
 * @module services/alpacaNewsService
 */

const ALPACA_NEWS_URL = "https://data.alpaca.markets/v1beta1/news";
const REQUEST_TIMEOUT_MS = 6000;
const DEFAULT_DAYS_BACK = 30;
const DEFAULT_LIMIT = 20;

/**
 * Formats a `Date` instance as a `YYYY-MM-DD` UTC date string.
 *
 * @param {Date} date Date object to format.
 * @returns {string} Date formatted as `YYYY-MM-DD`.
 */
function formatIsoDate(date) {
    return date.toISOString().slice(0, 10);
}

/**
 * Formats a `Date` instance or date/timestamp string as an RFC-3339 string.
 * If a `YYYY-MM-DD` string is given, uses end-of-day UTC (`23:59:59.999Z`)
 * so that date-only bounds include the full day.
 *
 * @param {Date|string} [endInput] End date or timestamp.
 * @param {Date} fallbackNow Reference current `Date`.
 * @returns {string} RFC-3339 formatted timestamp.
 */
function resolveEndRfc3339(endInput, fallbackNow) {
    if (!endInput) {
        return fallbackNow.toISOString();
    }

    if (endInput instanceof Date) {
        return Number.isNaN(endInput.getTime())
            ? fallbackNow.toISOString()
            : endInput.toISOString();
    }

    const trimmed = String(endInput).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return `${trimmed}T23:59:59.999Z`;
    }

    const parsedMs = Date.parse(trimmed);
    return Number.isNaN(parsedMs) ? fallbackNow.toISOString() : new Date(parsedMs).toISOString();
}

/**
 * Normalizes a symbol input (array or comma-separated string) into a clean
 * comma-separated uppercase ticker string.
 *
 * @param {string[]|string} [symbols] Ticker symbols from the client or route.
 * @returns {string} Comma-separated uppercase symbols, or empty string if none.
 */
function normalizeSymbolsParam(symbols) {
    if (!symbols) {
        return "";
    }

    const list = Array.isArray(symbols) ? symbols : String(symbols).split(",");
    const unique = [
        ...new Set(
            list
                .map((s) => String(s).trim().toUpperCase())
                .filter(Boolean)
        )
    ];

    return unique.join(",");
}

/**
 * Picks a usable image URL from Alpaca's `images` array (`{ size, url }`).
 *
 * @param {Array<Object>} [images] Alpaca image entries.
 * @returns {string} Best matching image URL or empty string.
 */
function extractImageUrl(images) {
    if (!Array.isArray(images) || images.length === 0) {
        return "";
    }

    const preferred =
        images.find((img) => img && img.size === "small" && img.url) ||
        images.find((img) => img && img.size === "thumb" && img.url) ||
        images.find((img) => img && img.url);

    return preferred ? preferred.url : "";
}

/**
 * Parses an RFC-3339 timestamp string into epoch milliseconds.
 *
 * @param {string} [isoString] Timestamp such as `created_at` or `updated_at`.
 * @returns {number|null} Epoch milliseconds or `null` if invalid/missing.
 */
function parseTimestampMs(isoString) {
    if (!isoString) {
        return null;
    }
    const ms = Date.parse(isoString);
    return Number.isNaN(ms) ? null : ms;
}

/**
 * Executes a single Alpaca request with an `AbortController` timeout
 * and maps HTTP/timeout failures into status-annotated errors.
 *
 * @param {URL} url Full Alpaca request URL.
 * @param {Object} headers Authentication and content headers.
 * @returns {Promise<any>} Parsed JSON response body.
 */
async function fetchAlpacaJson(url, headers) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(url, {
            headers,
            signal: controller.signal
        });

        if (!response.ok) {
            const err = new Error(`Alpaca news request failed with status ${response.status}`);
            err.status = response.status >= 500 ? 502 : response.status;
            throw err;
        }

        return await response.json();
    } catch (error) {
        if (error.name === "AbortError") {
            const timeoutErr = new Error("Alpaca news request timed out");
            timeoutErr.status = 504;
            throw timeoutErr;
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}

/**
 * Normalizes a raw Alpaca news item into a consistent article shape.
 *
 * @param {Object} item Raw article object from Alpaca's `news` array.
 * @param {string} [fallbackSymbol] Fallback ticker when `item.symbols` is empty.
 * @returns {Object} Normalized article object.
 */
function normalizeAlpacaArticle(item, fallbackSymbol = "") {
    const symbols = Array.isArray(item.symbols)
        ? item.symbols.map((s) => String(s).toUpperCase())
        : [];
    const primarySymbol = symbols[0] || fallbackSymbol || "";
    const timestamp = item.created_at || item.updated_at || "";

    return {
        id: item.id ?? `${primarySymbol}-${timestamp}-${item.headline || ""}`,
        symbol: primarySymbol,
        symbols,
        category: "market",
        headline: item.headline || "",
        summary: item.summary || "",
        source: item.source || "Alpaca",
        url: item.url || "",
        image: extractImageUrl(item.images),
        datetime: parseTimestampMs(timestamp)
    };
}

/**
 * Fetches news articles from Alpaca (`GET /v1beta1/news`).
 * When `symbols` is omitted or empty, omits the `symbols` query parameter
 * so Alpaca returns general market news across the date window.
 *
 * @param {Object} [options] Query options.
 * @param {string[]|string} [options.symbols] Tickers as array or comma-separated string.
 * @param {string} [options.start] Start date (`YYYY-MM-DD`); defaults to 30 days ago.
 * @param {Date|string} [options.end] End timestamp/date; defaults to current RFC-3339 time.
 * @param {number} [options.limit=20] Max articles to request/return (no pagination).
 * @returns {Promise<Array<Object>>} Normalized news articles.
 */
async function getAlpacaNews({
    symbols = "",
    start,
    end,
    limit = DEFAULT_LIMIT
} = {}) {
    const apiKey = process.env.ALPACA_API_KEY;
    const apiSecret = process.env.ALPACA_API_SECRET;

    if (!apiKey || !apiSecret) {
        const err = new Error("Missing ALPACA_API_KEY or ALPACA_API_SECRET");
        err.status = 500;
        throw err;
    }

    const now = new Date();
    const resolvedStart =
        start ||
        formatIsoDate(new Date(now.getTime() - DEFAULT_DAYS_BACK * 24 * 60 * 60 * 1000));
    const resolvedEnd = resolveEndRfc3339(end, now);
    const safeLimit = Math.min(Math.max(Number(limit) || DEFAULT_LIMIT, 1), 50);

    const url = new URL(ALPACA_NEWS_URL);
    url.searchParams.set("start", resolvedStart);
    url.searchParams.set("end", resolvedEnd);
    url.searchParams.set("limit", String(safeLimit));
    url.searchParams.set("sort", "desc");

    const normalizedSymbols = normalizeSymbolsParam(symbols);
    if (normalizedSymbols) {
        url.searchParams.set("symbols", normalizedSymbols);
    }

    const data = await fetchAlpacaJson(url, {
        "APCA-API-KEY-ID": apiKey,
        "APCA-API-SECRET-KEY": apiSecret,
        Accept: "application/json"
    });

    const rawArticles = Array.isArray(data?.news) ? data.news : [];
    const fallbackSymbol = normalizedSymbols.split(",")[0] || "";

    return rawArticles
        .slice(0, safeLimit)
        .map((item) => normalizeAlpacaArticle(item, fallbackSymbol));
}

module.exports = {
    getAlpacaNews
};