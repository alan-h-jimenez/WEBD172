/**
 * Full-width snapshot strip that checks `/api/market/clock`, polls
 * `/api/market/snapshots` while the market is open, and renders a
 * `TickerSnapshotCard` per ticker.
 *
 * @module components/WatchlistTickerBar
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { normalizeWatchlistItems } from "./WatchlistPanel";
import { TickerSnapshotCard } from "./TickerSnapshotCard";

const POLL_INTERVAL_MS = 1000;
const CLOCK_REFRESH_INTERVAL_MS = 60000;
const CLOSING_SOON_WINDOW_MS = 60 * 60 * 1000;
const MAX_WAKE_TIMEOUT_MS = 15 * 60 * 1000;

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

function parseSnapshotsMap(payload) {
    if (!payload || typeof payload !== "object") {
        return {};
    }
    if (payload.snapshots && typeof payload.snapshots === "object") {
        return payload.snapshots;
    }
    return payload;
}

function normalizeClockPayload(payload) {
    const raw = payload?.clock && typeof payload.clock === "object" ? payload.clock : payload;
    if (!raw || typeof raw !== "object") {
        return null;
    }
    return {
        isOpen: Boolean(raw.isOpen ?? raw.is_open),
        timestamp: raw.timestamp || null,
        nextOpen: raw.nextOpen ?? raw.next_open ?? null,
        nextClose: raw.nextClose ?? raw.next_close ?? null
    };
}

function formatMarketTime(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short"
    }).format(date);
}

function getClosingSoonLabel(nextCloseIso, nowMs) {
    if (!nextCloseIso) return "";
    const closeMs = new Date(nextCloseIso).getTime();
    if (Number.isNaN(closeMs)) return "";

    const remainingMs = closeMs - nowMs;
    if (remainingMs <= 0 || remainingMs > CLOSING_SOON_WINDOW_MS) {
        return "";
    }

    const minutesLeft = Math.max(1, Math.ceil(remainingMs / 60000));
    return minutesLeft === 1 ? "Closing in 1m" : `Closing in ${minutesLeft}m`;
}

/**
 * Renders live `TickerSnapshotCard` items across the full width with
 * clock-aware polling and status indicators.
 *
 * @param {Object} props Component props.
 * @param {{ symbol: string, exchange?: string | null }[] | string[]} props.symbols
 *   Watchlist entries in the watchlist.
 * @param {(symbol: string) => Promise<void> | void} [props.onRemoveSymbol]
 *   Optional ticker removal handler.
 * @returns {JSX.Element} Full-width live snapshot strip.
 */
export function WatchlistTickerBar({ symbols = [], onRemoveSymbol }) {
    const { authFetch } = useAuth();

    const [snapshots, setSnapshots] = useState({});
    const [clock, setClock] = useState(null);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [pollError, setPollError] = useState("");
    const [isInitialLoad, setIsInitialLoad] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const activeControllerRef = useRef(null);
    const clockControllerRef = useRef(null);
    const activeItemsRef = useRef([]);
    const isMarketOpenRef = useRef(true);

    const normalizedItems = useMemo(() => normalizeWatchlistItems(symbols), [symbols]);

    const fetchSnapshots = useCallback(
        async (targetItems, { showInitialSpinner = false, showManualSpinner = false } = {}) => {
            const symbolNames = targetItems.map((entry) => entry.symbol);

            if (!symbolNames.length) {
                setSnapshots({});
                setPollError("");
                setIsInitialLoad(false);
                return;
            }

            if (activeControllerRef.current) {
                activeControllerRef.current.abort();
            }

            const controller = new AbortController();
            activeControllerRef.current = controller;

            if (showInitialSpinner) {
                setIsInitialLoad(true);
            }
            if (showManualSpinner) {
                setIsRefreshing(true);
            }

            try {
                const url = new URL(buildApiUrl("/api/market/snapshots"));
                url.searchParams.set("q", symbolNames.join(","));

                const res = await authFetch(url.toString(), { signal: controller.signal });
                const data = await parseJsonSafe(res);

                if (!res.ok) {
                    throw new Error(data.message || "Failed to load ticker snapshots");
                }

                if (controller.signal.aborted) {
                    return;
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
                if (
                    !controller.signal.aborted &&
                    err?.name !== "AbortError" &&
                    err?.status !== 401
                ) {
                    setPollError(err?.message || "Unable to refresh ticker snapshots");
                }
            } finally {
                if (!controller.signal.aborted) {
                    if (showInitialSpinner) setIsInitialLoad(false);
                    if (showManualSpinner) setIsRefreshing(false);
                }
            }
        },
        [authFetch]
    );

    const fetchClock = useCallback(
        async ({ forceRefresh = false } = {}) => {
            if (clockControllerRef.current) {
                clockControllerRef.current.abort();
            }

            const controller = new AbortController();
            clockControllerRef.current = controller;

            try {
                const url = new URL(buildApiUrl("/api/market/clock"));
                if (forceRefresh) {
                    url.searchParams.set("refresh", "true");
                }

                const res = await authFetch(url.toString(), { signal: controller.signal });
                const data = await parseJsonSafe(res);

                if (!res.ok || controller.signal.aborted) {
                    return null;
                }

                const normalized = normalizeClockPayload(data);
                if (normalized && !controller.signal.aborted) {
                    isMarketOpenRef.current = normalized.isOpen;
                    setClock(normalized);
                    setNowMs(Date.now());
                }
                return normalized;
            } catch (err) {
                if (err?.name !== "AbortError" && err?.status !== 401) {
                    // Keep existing clock state on transient errors
                }
                return null;
            }
        },
        [authFetch]
    );

    // Initial + clock-driven polling lifecycle
    useEffect(() => {
        activeItemsRef.current = normalizedItems;

        if (!normalizedItems.length) {
            setSnapshots({});
            setPollError("");
            setIsInitialLoad(false);
            return;
        }

        let cancelled = false;
        let pollIntervalId = null;
        let clockIntervalId = null;
        let wakeTimeoutId = null;

        const clearTimers = () => {
            if (pollIntervalId) window.clearInterval(pollIntervalId);
            if (clockIntervalId) window.clearInterval(clockIntervalId);
            if (wakeTimeoutId) window.clearTimeout(wakeTimeoutId);
            pollIntervalId = null;
            clockIntervalId = null;
            wakeTimeoutId = null;
        };

        const scheduleClosedWakeup = (nextOpenIso) => {
            if (wakeTimeoutId) window.clearTimeout(wakeTimeoutId);
            const openMs = nextOpenIso ? new Date(nextOpenIso).getTime() : NaN;
            const delayMs = Number.isNaN(openMs)
                ? MAX_WAKE_TIMEOUT_MS
                : Math.min(Math.max(openMs - Date.now() + 1000, 5000), MAX_WAKE_TIMEOUT_MS);

            wakeTimeoutId = window.setTimeout(async () => {
                if (cancelled || document.hidden) return;
                const updated = await fetchClock({ forceRefresh: true });
                if (!cancelled && updated?.isOpen) {
                    fetchSnapshots(activeItemsRef.current, { showInitialSpinner: false });
                    startOpenPolling();
                } else if (!cancelled) {
                    scheduleClosedWakeup(updated?.nextOpen);
                }
            }, delayMs);
        };

        const startOpenPolling = () => {
            clearTimers();
            pollIntervalId = window.setInterval(() => {
                if (!document.hidden && isMarketOpenRef.current) {
                    fetchSnapshots(activeItemsRef.current, { showInitialSpinner: false });
                }
            }, POLL_INTERVAL_MS);

            clockIntervalId = window.setInterval(async () => {
                if (document.hidden) return;
                const updated = await fetchClock();
                if (!cancelled && updated && !updated.isOpen) {
                    startClosedMode(updated.nextOpen);
                }
            }, CLOCK_REFRESH_INTERVAL_MS);
        };

        const startClosedMode = (nextOpenIso) => {
            clearTimers();
            scheduleClosedWakeup(nextOpenIso);
        };

        async function bootstrap() {
            if (!document.hidden) {
                await fetchSnapshots(normalizedItems, { showInitialSpinner: true });
            }
            const initialClock = await fetchClock();
            if (cancelled) return;

            if (initialClock === null || initialClock.isOpen) {
                startOpenPolling();
            } else {
                startClosedMode(initialClock.nextOpen);
            }
        }

        bootstrap();

        function handleVisibilityChange() {
            if (document.hidden) return;
            setNowMs(Date.now());
            fetchClock().then((updated) => {
                if (cancelled) return;
                const open = updated ? updated.isOpen : isMarketOpenRef.current;
                if (open) {
                    fetchSnapshots(activeItemsRef.current, { showInitialSpinner: false });
                    startOpenPolling();
                } else {
                    startClosedMode(updated?.nextOpen ?? clock?.nextOpen);
                }
            });
        }

        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
            cancelled = true;
            clearTimers();
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            if (activeControllerRef.current) {
                activeControllerRef.current.abort();
            }
            if (clockControllerRef.current) {
                clockControllerRef.current.abort();
            }
        };
    }, [normalizedItems, fetchSnapshots, fetchClock]);

    // Tick local clock once per minute while open so "Closing in Xm" stays accurate
    useEffect(() => {
        if (!clock?.isOpen) return;
        const minuteId = window.setInterval(() => {
            setNowMs(Date.now());
        }, 60000);
        return () => window.clearInterval(minuteId);
    }, [clock?.isOpen]);

    const isMarketOpen = clock ? clock.isOpen : true;
    const closingSoonLabel = isMarketOpen ? getClosingSoonLabel(clock?.nextClose, nowMs) : "";
    const nextOpenFormatted = formatMarketTime(clock?.nextOpen);

    const statusLabel = !clock
        ? "Updates every 1s"
        : isMarketOpen
          ? closingSoonLabel
              ? `Updates every 1s · ${closingSoonLabel}`
              : "Updates every 1s"
          : nextOpenFormatted
            ? `Market closed · Opens ${nextOpenFormatted}`
            : "Market closed";

    return (
        <section
            className="surface-card watchlist-ticker-bar"
            aria-label="Live Watchlist Snapshots"
        >
            <div className="news-toolbar">
                <h2>Live Snapshots</h2>
                <div className="category-pills">
                    {closingSoonLabel && (
                        <span className="btn-pill" aria-pressed="true">
                            {closingSoonLabel}
                        </span>
                    )}
                    <span className="news-summary">{statusLabel}</span>
                    {isMarketOpen && normalizedItems.length > 0 && (
                        <button
                            type="button"
                            className="btn-pill"
                            onClick={() =>
                                fetchSnapshots(activeItemsRef.current, { showManualSpinner: true })
                            }
                            disabled={isRefreshing || isInitialLoad}
                        >
                            {isRefreshing ? "Refreshing..." : "Refresh"}
                        </button>
                    )}
                </div>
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
                            snapshot={snapshots[item.symbol]}
                            onRemove={onRemoveSymbol}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}