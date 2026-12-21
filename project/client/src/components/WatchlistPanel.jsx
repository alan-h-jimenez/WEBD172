/**
 * Watchlist parent component that manages watched ticker symbols and
 * coordinates the full-width live snapshot bar, ticker search panel,
 * and watchlist news feed.
 *
 * @module components/WatchlistPanel
 */

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { WatchlistTickerBar } from "./WatchlistTickerBar";
import { TickerSearchPanel } from "./TickerSearchPanel";
import { NewsFeed } from "./NewsFeed";

/**
 * Safely parses JSON from a `Response` without throwing on non-JSON bodies.
 *
 * @param {Response} response Fetch API response object.
 * @returns {Promise<Object>} Parsed JSON object or empty object.
 */
async function parseJsonSafe(response) {
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
        return {};
    }
    try {
        return await response.json();
    } catch {
        return {};
    }
}

/**
 * Normalizes watchlist items or API responses into deduplicated `{ symbol, exchange }` entries.
 *
 * @param {any} payload Raw array or response payload from watchlist endpoint.
 * @returns {{ symbol: string, exchange: string | null }[]}
 */
export function normalizeWatchlistItems(payload) {
    const rawList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.watchlist)
          ? payload.watchlist
          : Array.isArray(payload?.symbols)
            ? payload.symbols
            : [];

    const seen = new Set();
    const result = [];

    for (const item of rawList) {
        const rawSymbol = typeof item === "string" ? item : item?.symbol;
        const symbol = typeof rawSymbol === "string" ? rawSymbol.trim().toUpperCase() : "";

        if (!symbol || seen.has(symbol)) {
            continue;
        }

        const rawExchange = typeof item === "object" && item !== null ? item.exchange : null;
        const exchange =
            typeof rawExchange === "string" && rawExchange.trim()
                ? rawExchange.trim().toUpperCase()
                : null;

        seen.add(symbol);
        result.push({ symbol, exchange });
    }

    return result;
}

/**
 * Renders the watchlist workspace layout: full-width live ticker bar on top,
 * ticker search on the left, and watchlist news on the right.
 *
 * @returns {JSX.Element} Watchlist workspace section.
 */
export function WatchlistPanel() {
    const { authFetch } = useAuth();

    const [symbols, setSymbols] = useState([]);
    const [newsRefreshKey, setNewsRefreshKey] = useState(0);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const bumpNewsFeed = useCallback(() => {
        setNewsRefreshKey((prev) => prev + 1);
    }, []);

    const loadWatchlist = useCallback(
        async (signal) => {
            setLoading(true);
            setError("");

            try {
                const res = await authFetch(buildApiUrl("/api/users/watchlist"), { signal });
                const data = await parseJsonSafe(res);

                if (!res.ok) {
                    throw new Error(data.message || "Failed to load watchlist");
                }

                if (!signal?.aborted) {
                    setSymbols(normalizeWatchlistItems(data));
                }
            } catch (err) {
                if (!signal?.aborted && err?.name !== "AbortError" && err?.status !== 401) {
                    setError(err?.message || "Unable to load watchlist");
                }
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [authFetch]
    );

    useEffect(() => {
        const controller = new AbortController();
        loadWatchlist(controller.signal);
        return () => controller.abort();
    }, [loadWatchlist]);

    const resolveExchange = useCallback(
        async (symbol) => {
            const detailsUrl = new URL(buildApiUrl("/api/market/details"));
            detailsUrl.searchParams.set("symbol", symbol);

            const res = await authFetch(detailsUrl.toString());
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                throw new Error(data.message || `Failed to load market details for ${symbol}`);
            }

            return typeof data.exchange === "string" ? data.exchange.trim().toUpperCase() : "";
        },
        [authFetch]
    );

    const handleAddSymbol = useCallback(
        async (rawSymbol, fallbackExchange = "") => {
            const cleaned = (rawSymbol || "").trim().toUpperCase();
            if (!cleaned) return;

            const resolved = await resolveExchange(cleaned);
            const fallback =
                typeof fallbackExchange === "string"
                    ? fallbackExchange.trim().toUpperCase()
                    : "";
            const exchange = resolved || fallback;

            if (!exchange) {
                throw new Error(`Could not determine exchange for ${cleaned}`);
            }

            const res = await authFetch(buildApiUrl("/api/users/watchlist"), {
                method: "POST",
                body: JSON.stringify({
                    symbol: cleaned,
                    exchange
                })
            });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                throw new Error(data.message || `Could not add ${cleaned}`);
            }

            setError("");
            setSymbols((prev) =>
                prev.some((entry) => entry.symbol === cleaned)
                    ? prev
                    : [...prev, { symbol: cleaned, exchange }]
            );
            bumpNewsFeed();
        },
        [authFetch, bumpNewsFeed, resolveExchange]
    );

    const handleRemoveSymbol = useCallback(
        async (symbolToRemove) => {
            const targetSymbol =
                typeof symbolToRemove === "string"
                    ? symbolToRemove.trim().toUpperCase()
                    : (symbolToRemove?.symbol || "").trim().toUpperCase();

            if (!targetSymbol) return;

            try {
                const res = await authFetch(
                    buildApiUrl(`/api/users/watchlist/${encodeURIComponent(targetSymbol)}`),
                    { method: "DELETE" }
                );

                if (!res.ok) {
                    const data = await parseJsonSafe(res);
                    throw new Error(data.message || `Could not remove ${targetSymbol}`);
                }

                setError("");
                setSymbols((prev) => prev.filter((entry) => entry.symbol !== targetSymbol));
                bumpNewsFeed();
            } catch (err) {
                if (err?.status !== 401) {
                    setError(err?.message || `Unable to remove ${targetSymbol}`);
                }
                throw err;
            }
        },
        [authFetch, bumpNewsFeed]
    );

    return (
        <div className="watchlist-layout">
            <WatchlistTickerBar
                symbols={symbols}
                onRemoveSymbol={handleRemoveSymbol}
            />

            {loading && <p className="news-summary">Loading watchlist...</p>}

            {error && (
                <p className="error-text" role="alert">
                    {error}
                </p>
            )}

            <div className="guest-grid">
                <TickerSearchPanel
                    watchedSymbols={symbols}
                    onAddSymbol={handleAddSymbol}
                />

                <NewsFeed
                    variant="watchlist"
                    symbols={symbols}
                    limit={20}
                    refreshKey={newsRefreshKey}
                />
            </div>
        </div>
    );
}