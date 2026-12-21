/**
 * Full-width snapshot strip that polls `/api/market/snapshots` every second
 * for the current watchlist symbols and renders a `TickerSnapshotCard` per ticker.
 *
 * @module components/WatchlistTickerBar
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { TickerSnapshotCard } from "./TickerSnapshotCard";

const POLL_INTERVAL_MS = 1000;

/**
 * Normalizes watchlist items into `{ symbol, exchange }` entries.
 *
 * @param {any[]} items Raw items from parent component.
 * @returns {{ symbol: string, exchange: string | null }[]}
 */
function normalizeWatchlistItems(items) {
    if (!Array.isArray(items)) {
        return [];
    }

    const seen = new Set();
    const result = [];

    for (const item of items) {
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
 * Normalizes snapshot response payloads into a `{ [SYMBOL]: snapshotObject }` map.
 *
 * @param {any} payload Response JSON from snapshots endpoint.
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
 * Renders live `TickerSnapshotCard` items across the full width and updates every second.
 *
 * @param {Object} props Component props.
 * @param {{ symbol: string, exchange?: string | null }[] | string[]} props.symbols
 *   Watchlist entries in the watchlist.
 * @param {(symbol: string) => void} [props.onRemoveSymbol] Optional ticker removal handler.
 * @returns {JSX.Element} Full-width live snapshot strip.
 */
export function WatchlistTickerBar({ symbols = [], onRemoveSymbol }) {
    const { authFetch } = useAuth();

    const [snapshots, setSnapshots] = useState({});
    const [pollError, setPollError] = useState("");
    const [isInitialLoad, setIsInitialLoad] = useState(false);

    const inFlightRef = useRef(false);
    const activeItemsRef = useRef([]);

    const fetchSnapshots = useCallback(
        async (targetItems, showInitialSpinner = false) => {
            const symbolNames = targetItems.map((entry) => entry.symbol);

            if (!symbolNames.length) {
                setSnapshots({});
                setPollError("");
                setIsInitialLoad(false);
                return;
            }

            if (inFlightRef.current) {
                return;
            }

            inFlightRef.current = true;
            if (showInitialSpinner) {
                setIsInitialLoad(true);
            }

            try {
                const url = new URL(buildApiUrl("/api/market/snapshots"));
                url.searchParams.set("q", symbolNames.join(","));

                const res = await authFetch(url.toString());
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(data.message || "Failed to load ticker snapshots");
                }

                const map = parseSnapshotsMap(data);
                setSnapshots((prev) => {
                    const next = {};
                    for (const entry of activeItemsRef.current) {
                        const sym = entry.symbol;
                        next[sym] = map[sym] ?? prev[sym] ?? {
                            symbol: sym,
                            exchange: entry.exchange
                        };
                    }
                    return next;
                });
                setPollError("");
            } catch (err) {
                if (err.status !== 401) {
                    setPollError(err.message || "Unable to refresh ticker snapshots");
                }
            } finally {
                inFlightRef.current = false;
                if (showInitialSpinner) {
                    setIsInitialLoad(false);
                }
            }
        },
        [authFetch]
    );

    useEffect(() => {
        const normalizedItems = normalizeWatchlistItems(symbols);
        activeItemsRef.current = normalizedItems;

        if (!normalizedItems.length) {
            setSnapshots({});
            setPollError("");
            setIsInitialLoad(false);
            return;
        }

        fetchSnapshots(normalizedItems, true);

        const intervalId = window.setInterval(() => {
            fetchSnapshots(activeItemsRef.current, false);
        }, POLL_INTERVAL_MS);

        return () => {
            window.clearInterval(intervalId);
        };
    }, [symbols, fetchSnapshots]);

    const normalizedItems = normalizeWatchlistItems(symbols);

    return (
        <section
            className="surface-card watchlist-ticker-bar"
            aria-label="Live Watchlist Snapshots"
        >
            <div className="news-toolbar">
                <h2>Live Snapshots</h2>
                <span className="news-summary">Updates every 1s</span>
            </div>

            {isInitialLoad && normalizedItems.length > 0 && (
                <p className="news-summary">Loading snapshot prices...</p>
            )}

            {pollError && (
                <p className="error-text" role="alert">
                    {pollError}
                </p>
            )}

            {normalizedItems.length === 0 ? (
                <p className="news-summary">
                    No tickers in your watchlist yet. Add a symbol below to see live cards here.
                </p>
            ) : (
                <div className="watchlist-ticker-grid">
                    {normalizedItems.map((item) => (
                        <TickerSnapshotCard
                            key={item.symbol}
                            symbol={item.symbol}
                            exchange={item.exchange}
                            ticker={item}
                            snapshot={snapshots[item.symbol]}
                            fallbackSymbol={item.symbol}
                            onRemove={onRemoveSymbol}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}