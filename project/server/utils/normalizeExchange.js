/**
 * Normalizes Finnhub `profile2` exchange strings into concise exchange labels.
 *
 * @param {string} rawExchange - Raw `exchange` value returned by Finnhub `/stock/profile2`.
 * @returns {string} Normalized uppercase exchange identifier (e.g., `"NASDAQ"` or `"NYSE"`).
 */
function normalizeExchange(rawExchange) {
    if (!rawExchange || typeof rawExchange !== "string") {
        return "UNKNOWN";
    }

    const upper = rawExchange.trim().toUpperCase();

    if (upper.startsWith("NASDAQ")) {
        return "NASDAQ";
    }
    if (upper.startsWith("NEW YORK STOCK EXCHANGE") || upper.startsWith("NYSE")) {
        return "NYSE";
    }

    // Fallback: take the segment before any slash or parenthesis
    return upper.split(/[/(]/)[0].trim();
}

module.exports = normalizeExchange;