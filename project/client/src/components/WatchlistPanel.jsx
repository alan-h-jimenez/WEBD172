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
 * Normalizes watchlist API responses into deduplicated { symbol, exchange } objects.
 *
 * @param {any} payload Response JSON from watchlist endpoint.
 * @returns {{ symbol: string, exchange: string | null }[]}
 */
function parseWatchlistSymbols(payload) {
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

    const loadWatchlist = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const res = await authFetch(buildApiUrl("/api/users/watchlist"));
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || "Failed to load watchlist");
            }

            setSymbols(parseWatchlistSymbols(data));
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || "Unable to load watchlist");
            }
        } finally {
            setLoading(false);
        }
    }, [authFetch]);

    useEffect(() => {
        loadWatchlist();
    }, [loadWatchlist]);

    const resolveExchange = useCallback(
        async (symbol) => {
            const detailsUrl = new URL(buildApiUrl("/api/market/details"));
            detailsUrl.searchParams.set("symbol", symbol);

            const res = await authFetch(detailsUrl.toString());
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || `Failed to load market details for ${symbol}`);
            }

            const exchange = data.exchange;
            if (!exchange) {
                throw new Error(`Exchange unavailable for ${symbol}`);
            }

            return exchange;
        },
        [authFetch]
    );

    const handleAddSymbol = useCallback(
        async (rawSymbol, fallbackExchange = "") => {
            const cleaned = (rawSymbol || "").trim().toUpperCase();
            if (!cleaned) return;

            setError("");

            const exchange =
                (await resolveExchange(cleaned)) ||
                (typeof fallbackExchange === "string"
                    ? fallbackExchange.trim().toUpperCase()
                    : "");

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
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || `Could not add ${cleaned}`);
            }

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

            setError("");

            try {
                const res = await authFetch(
                    buildApiUrl(`/api/users/watchlist/${encodeURIComponent(targetSymbol)}`),
                    { method: "DELETE" }
                );

                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.message || `Could not remove ${targetSymbol}`);
                }

                setSymbols((prev) => prev.filter((entry) => entry.symbol !== targetSymbol));
                bumpNewsFeed();
            } catch (err) {
                if (err.status !== 401) {
                    setError(err.message || `Unable to remove ${targetSymbol}`);
                }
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