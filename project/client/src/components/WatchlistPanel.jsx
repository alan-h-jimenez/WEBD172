/**
 * Watchlist management and live snapshot pricing panel for authenticated users.
 * Loads user watchlist items, fetches snapshot pricing, and supports adding
 * or removing symbols while notifying parent views of watchlist changes.
 *
 * @module components/WatchlistPanel
 */

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import {
    extractSnapshotMetrics,
    formatSignedPercent,
    formatUsd
} from "../utils/formatters";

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
 * Normalizes snapshot response payloads into a `{ [SYMBOL]: snapshotObject }` map.
 *
 * @param {any} payload - Response JSON from snapshots endpoint.
 * @returns {Object<string, Object>} Snapshot dictionary keyed by symbol.
 */
function parseSnapshotsMap(payload) {
    if (!payload || typeof payload !== "object") {
        return {};
    }
    if (payload.snapshots && typeof payload.snapshots === "object") {
        return payload.snapshots;
    }
    return payload;
}

/**
 * Renders the user's watchlist alongside snapshot pricing and add/remove controls.
 *
 * @param {Object} props - Component props.
 * @param {() => void} [props.onWatchlistChanged] - Callback fired after watchlist mutations.
 * @param {(symbol: string) => void} [props.onSelectSymbol] - Optional handler when selecting a ticker.
 * @returns {JSX.Element} Watchlist and snapshot section.
 */
export function WatchlistPanel({ onWatchlistChanged, onSelectSymbol }) {
    const { authFetch } = useAuth();

    const [symbols, setSymbols] = useState([]);
    const [snapshots, setSnapshots] = useState({});
    const [newSymbol, setNewSymbol] = useState("");

    const [loading, setLoading] = useState(true);
    const [refreshingSnapshots, setRefreshingSnapshots] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const fetchSnapshotsForSymbols = useCallback(
        async (symbolList, { isManualRefresh = false } = {}) => {
            if (!symbolList.length) {
                setSnapshots({});
                return;
            }

            if (isManualRefresh) {
                setRefreshingSnapshots(true);
            }

            try {
                const url = new URL(buildApiUrl("/api/market/snapshots"));
                url.searchParams.set("q", symbolList.join(","));

                const res = await authFetch(url.toString());
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(data.message || "Failed to load stock snapshots");
                }

                setSnapshots(parseSnapshotsMap(data));
            } catch (err) {
                if (err.status !== 401) {
                    setError(err.message || "Unable to load stock snapshots");
                }
            } finally {
                if (isManualRefresh) {
                    setRefreshingSnapshots(false);
                }
            }
        },
        [authFetch]
    );

    const loadWatchlistAndSnapshots = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const res = await authFetch(buildApiUrl("/api/users/watchlist"));
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || "Failed to load watchlist");
            }

            const nextSymbols = parseWatchlistSymbols(data);
            setSymbols(nextSymbols);
            await fetchSnapshotsForSymbols(nextSymbols);
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || "Unable to load watchlist");
            }
        } finally {
            setLoading(false);
        }
    }, [authFetch, fetchSnapshotsForSymbols]);

    useEffect(() => {
        loadWatchlistAndSnapshots();
    }, [loadWatchlistAndSnapshots]);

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
            await loadWatchlistAndSnapshots();
            onWatchlistChanged?.();
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || `Unable to add ${cleaned}`);
            }
        } finally {
            setSubmitting(false);
        }
    }

    async function handleRemoveSymbol(symbolToRemove) {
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

            const remaining = symbols.filter((s) => s !== symbolToRemove);
            setSymbols(remaining);
            setSnapshots((prev) => {
                const copy = { ...prev };
                delete copy[symbolToRemove];
                return copy;
            });
            onWatchlistChanged?.();
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || `Unable to remove ${symbolToRemove}`);
            }
        }
    }

    return (
        <section className="surface-card" aria-label="Watchlist and Snapshots">
            <div className="news-toolbar">
                <h2>Watchlist</h2>
                <button
                    type="button"
                    className="btn-pill"
                    onClick={() => fetchSnapshotsForSymbols(symbols, { isManualRefresh: true })}
                    disabled={loading || refreshingSnapshots || symbols.length === 0}
                >
                    {refreshingSnapshots ? "Updating..." : "Refresh Prices"}
                </button>
            </div>

            <form onSubmit={handleAddSymbol} className="news-toolbar">
                <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                    <label htmlFor="watchlist-symbol-input" className="news-summary">
                        Add Ticker Symbol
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
                    Your watchlist is empty. Add a ticker symbol above to view live snapshot
                    pricing and company news.
                </p>
            )}

            {!loading && symbols.length > 0 && (
                <ul className="news-list">
                    {symbols.map((symbol) => {
                        const metrics = extractSnapshotMetrics(snapshots[symbol]);
                        const pctText = formatSignedPercent(metrics.changePercent);
                        const isPositive =
                            typeof metrics.changePercent === "number" && metrics.changePercent > 0;
                        const isNegative =
                            typeof metrics.changePercent === "number" && metrics.changePercent < 0;

                        return (
                            <li key={symbol} className="news-item">
                                <div className="news-toolbar" style={{ marginBottom: "0.25rem" }}>
                                    <div>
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
                                    </div>

                                    <div className="category-pills">
                                        <span>{formatUsd(metrics.price)}</span>
                                        {pctText && (
                                            <span
                                                style={{
                                                    color: isPositive
                                                        ? "var(--accent-neon)"
                                                        : isNegative
                                                          ? "var(--danger-text)"
                                                          : "var(--text-muted)"
                                                }}
                                            >
                                                {pctText}
                                            </span>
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
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}