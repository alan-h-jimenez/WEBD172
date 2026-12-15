// services/stockSearchService.js
function isCleanUsTicker(item) {
    if (!item || !item.symbol) return false;

    // Exclude foreign/exchange-suffixed or colon-prefixed symbols
    if (item.symbol.includes(":")) return false;
    if (item.symbol.includes(".") && !/^[A-Z]+\.[AB]$/.test(item.symbol)) {
        return false;
    }

    return true;
}

async function searchUsStocks(query) {
    const apiKey = process.env.FINNHUB_API_KEY;
    if (!apiKey) {
        const err = new Error("Missing FINNHUB_API_KEY");
        err.status = 500;
        throw err;
    }

    const trimmed = String(query || "").trim();
    if (!trimmed) {
        return [];
    }

    const url = new URL("https://finnhub.io/api/v1/search");
    url.searchParams.set("q", trimmed);
    url.searchParams.set("exchange", "US");
    url.searchParams.set("token", apiKey);

    const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
        const err = new Error(`Finnhub search failed with status ${response.status}`);
        err.status = response.status;
        throw err;
    }

    const data = await response.json();
    const rawResults = Array.isArray(data.result) ? data.result : [];

    return rawResults
        .filter(isCleanUsTicker)
        .slice(0, 15)
        .map((item) => ({
            symbol: item.symbol,
            name: item.description,
            type: item.type || "Stock"
        }));
}

module.exports = { searchUsStocks };