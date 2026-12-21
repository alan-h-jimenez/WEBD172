/**
 * Shared Finnhub news helper for fetching general market headlines
 * (`GET /api/v1/news`) with timeout protection and consistent
 * article normalization.
 *
 * @module services/finnhubNewsService
 */

const REQUEST_TIMEOUT_MS = 6000;

/**
 * Executes a single Finnhub URL request with an `AbortController` timeout
 * and maps HTTP/timeout failures into status-annotated errors.
 *
 * @param {URL} url Full Finnhub request URL including `token`.
 * @param {string} label Context label used in error messages.
 * @returns {Promise<any>} Parsed JSON response body from Finnhub.
 */
async function fetchFinnhubJson(url, label) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) {
            const err = new Error(`${label} request failed with status ${response.status}`);
            err.status = response.status >= 500 ? 502 : response.status;
            throw err;
        }
        return await response.json();
    } catch (error) {
        if (error.name === "AbortError") {
            const timeoutErr = new Error(`${label} request timed out`);
            timeoutErr.status = 504;
            throw timeoutErr;
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}

/**
 * Normalizes a raw Finnhub article into a consistent shape for the front end.
 *
 * @param {Object} item Raw article object from Finnhub.
 * @param {Object} [meta] Additional metadata such as `category` or `symbol`.
 * @returns {Object} Normalized article object.
 */
function normalizeArticle(item, { category = "", symbol = "" } = {}) {
    return {
        id: item.id ?? `${symbol || category}-${item.datetime || ""}-${item.headline || ""}`,
        symbol: symbol || item.related || "",
        category: item.category || category,
        headline: item.headline || "",
        summary: item.summary || "",
        source: item.source || "Finnhub",
        url: item.url || "",
        image: item.image || "",
        datetime: item.datetime ? item.datetime * 1000 : null
    };
}

/**
 * Fetches general market news from Finnhub (`GET /api/v1/news`).
 *
 * @param {Object} [options] Query options.
 * @param {string} [options.category="general"] Finnhub news category.
 * @param {number} [options.limit=8] Maximum number of articles to return.
 * @returns {Promise<Array<Object>>} Normalized general news articles.
 */
async function getGeneralMarketNews({ category = "general", limit = 8 } = {}) {
    const apiKey = process.env.FINNHUB_API_KEY;
    if (!apiKey) {
        const err = new Error("Missing FINNHUB_API_KEY");
        err.status = 500;
        throw err;
    }

    const url = new URL("https://finnhub.io/api/v1/news");
    url.searchParams.set("category", category);
    url.searchParams.set("token", apiKey);

    const rawArticles = await fetchFinnhubJson(url, "Finnhub news");
    const items = Array.isArray(rawArticles) ? rawArticles.slice(0, limit) : [];

    return items.map((item) => normalizeArticle(item, { category }));
}

module.exports = {
    getGeneralMarketNews
};