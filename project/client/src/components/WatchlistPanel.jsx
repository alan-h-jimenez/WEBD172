/**
 * Watchlist parent component that manages watched ticker symbols and
 * coordinates the full-width live snapshot bar, symbol add/list controls,
 * and watchlist news feed.
 *
 * @module components/WatchlistPanel
 */

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { WatchlistTickerBar } from "./WatchlistTickerBar";
import { NewsFeed } from "./NewsFeed";

/**
 * Normalizes watchlist API responses into an array of uppercase symbol strings.
 *
 * @param {any} payload - Response JSON from watchlist endpoint.
 * @returns {string[]} Deduplicated uppercase ticker symbols.
 */
function parseWatchlistSymbols(payload) {
    const rawList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.watchlist)
          ? payload.watchlist
          : Array.isArray(payload?.symbols)
            ? payload.symbols
            : [];

    const symbols = rawList
        .map((item) => (typeof item === "string" ? item : item?.symbol))
        .map((sym) => (typeof sym === "string" ? sym.trim().toUpperCase() : ""))
        .filter(Boolean);

    return [...new Set(symbols)];
}

/**
 * Renders the watchlist workspace layout: full-width ticker strip on top,
 * symbol search/add & list on the left, and watchlist news on the right.
 *
 * @param {Object} props - Component props.
 * @param {(symbol: string) => void} [props.onSelectSymbol] - Optional ticker selection handler.
 * @returns {JSX.Element} Watchlist workspace section.
 */
export function WatchlistPanel({ onSelectSymbol }) {
    const { authFetch } = useAuth();

    const [symbols, setSymbols] = useState([]);
    const [newSymbol, setNewSymbol] = useState("");
    const [newsRefreshKey, setNewsRefreshKey] = useState(0);

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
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

    async function handleAddSymbol(e) {
        e.preventDefault();
        const cleaned = newSymbol.trim().toUpperCase();
        if (!cleaned || submitting) return;

        setSubmitting(true);
        setError("");

        try {
            const res = await authFetch(buildApiUrl("/api/watchlist"), {
                method: "POST",
                body: JSON.stringify({ symbol: cleaned })
            });
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || `Could not add ${cleaned}`);
            }

            setNewSymbol("");
            await loadWatchlist();
            bumpNewsFeed();
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || `Unable to add ${cleaned}`);
            }
        } finally {
            setSubmitting(false);
        }
    }

    const handleRemoveSymbol = useCallback(
        async (symbolToRemove) => {
            setError("");

            try {
                const res = await authFetch(
                    buildApiUrl(`/api/watchlist/${encodeURIComponent(symbolToRemove)}`),
                    { method: "DELETE" }
                );

                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.message || `Could not remove ${symbolToRemove}`);
                }

                setSymbols((prev) => prev.filter((s) => s !== symbolToRemove));
                bumpNewsFeed();
            } catch (err) {
                if (err.status !== 401) {
                    setError(err.message || `Unable to remove ${symbolToRemove}`);
                }
            }
        },
        [authFetch, bumpNewsFeed]
    );

    return (
        <div className="watchlist-layout">
            <WatchlistTickerBar
                symbols={symbols}
                onSelectSymbol={onSelectSymbol}
                onRemoveSymbol={handleRemoveSymbol}
            />

            <div className="guest-grid">
                <section className="surface-card" aria-label="Watchlist Symbols">
                    <div className="news-toolbar">
                        <h2>Watchlist</h2>
                    </div>

                    <form onSubmit={handleAddSymbol} className="news-toolbar">
                        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                            <label htmlFor="watchlist-symbol-input" className="news-summary">
                                Search or Add Ticker
                            </label>
                            <input
                                id="watchlist-symbol-input"
                                type="text"
                                placeholder="e.g. AAPL"
                                value={newSymbol}
                                onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
                                maxLength={10}
                            />
                        </div>
                        <button
                            type="submit"
                            className="btn-primary"
                            disabled={submitting || !newSymbol.trim()}
                        >
                            {submitting ? "Adding..." : "Add"}
                        </button>
                    </form>

                    {loading && <p className="news-summary">Loading watchlist...</p>}

                    {error && (
                        <p className="error-text" role="alert">
                            {error}
                        </p>
                    )}

                    {!loading && symbols.length === 0 && !error && (
                        <p className="news-summary">
                            Your watchlist is empty. Add a ticker symbol above to track live
                            snapshots and news.
                        </p>
                    )}

                    {!loading && symbols.length > 0 && (
                        <ul className="news-list">
                            {symbols.map((symbol) => (
                                <li key={symbol} className="news-item">
                                    <div className="news-toolbar" style={{ marginBottom: 0 }}>
                                        {onSelectSymbol ? (
                                            <button
                                                type="button"
                                                className="btn-pill"
                                                onClick={() => onSelectSymbol(symbol)}
                                            >
                                                <strong>{symbol}</strong>
                                            </button>
                                        ) : (
                                            <strong>{symbol}</strong>
                                        )}

                                        <button
                                            type="button"
                                            className="btn-pill"
                                            onClick={() => handleRemoveSymbol(symbol)}
                                            aria-label={`Remove ${symbol} from watchlist`}
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <NewsFeed
                    variant="watchlist"
                    limit={12}
                    refreshKey={newsRefreshKey}
                />
            </div>
        </div>
    );
}