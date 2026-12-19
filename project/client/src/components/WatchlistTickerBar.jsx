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
 * Renders live `TickerSnapshotCard` items across the full width and updates every second.
 *
 * @param {Object} props - Component props.
 * @param {string[]} props.symbols - Uppercase ticker symbols in the watchlist.
 * @param {(symbol: string) => void} [props.onSelectSymbol] - Optional ticker selection handler.
 * @param {(symbol: string) => void} [props.onRemoveSymbol] - Optional ticker removal handler.
 * @returns {JSX.Element} Full-width live snapshot strip.
 */
export function WatchlistTickerBar({ symbols, onSelectSymbol, onRemoveSymbol }) {
    const { authFetch } = useAuth();

    const [snapshots, setSnapshots] = useState({});
    const [pollError, setPollError] = useState("");
    const [isInitialLoad, setIsInitialLoad] = useState(false);

    const inFlightRef = useRef(false);
    const activeSymbolsRef = useRef(symbols);
    activeSymbolsRef.current = symbols;

    const fetchSnapshots = useCallback(
        async (targetSymbols, showInitialSpinner = false) => {
            if (!targetSymbols.length) {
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
                url.searchParams.set("q", targetSymbols.join(","));

                const res = await authFetch(url.toString());
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(data.message || "Failed to load ticker snapshots");
                }

                const map = parseSnapshotsMap(data);
                setSnapshots((prev) => {
                    const next = {};
                    for (const sym of activeSymbolsRef.current) {
                        next[sym] = map[sym] ?? prev[sym] ?? { symbol: sym };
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
        if (!symbols.length) {
            setSnapshots({});
            setPollError("");
            setIsInitialLoad(false);
            return;
        }

        fetchSnapshots(symbols, true);

        const intervalId = window.setInterval(() => {
            fetchSnapshots(activeSymbolsRef.current, false);
        }, POLL_INTERVAL_MS);

        return () => {
            window.clearInterval(intervalId);
        };
    }, [symbols, fetchSnapshots]);

    return (
        <section
            className="surface-card watchlist-ticker-bar"
            aria-label="Live Watchlist Snapshots"
        >
            <div className="news-toolbar">
                <h2>Live Snapshots</h2>
                <span className="news-summary">Updates every 1s</span>
            </div>

            {isInitialLoad && symbols.length > 0 && (
                <p className="news-summary">Loading snapshot prices...</p>
            )}

            {pollError && (
                <p className="error-text" role="alert">
                    {pollError}
                </p>
            )}

            {symbols.length === 0 ? (
                <p className="news-summary">
                    No tickers in your watchlist yet. Add a symbol below to see live cards here.
                </p>
            ) : (
                <div className="watchlist-ticker-grid">
                    {symbols.map((symbol) => (
                        <TickerSnapshotCard
                            key={symbol}
                            snapshot={snapshots[symbol]}
                            fallbackSymbol={symbol}
                            onSelect={onSelectSymbol}
                            onRemove={onRemoveSymbol}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}