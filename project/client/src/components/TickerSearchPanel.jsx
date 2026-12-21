/**
 * Symbol search panel that queries `/api/market/search`, provides a Clear
 * action to reset the query and results, and renders `TickerSearchResultItem`
 * rows for each matching symbol.
 *
 * @module components/TickerSearchPanel
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { TickerSearchResultItem } from "./TickerSearchResultItem";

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
 * Normalizes search API response payloads into an array of result items.
 *
 * @param {any} payload - JSON response from symbol search endpoint.
 * @returns {Object[]} Array of search result entries.
 */
function parseSearchResults(payload) {
    if (!payload || typeof payload !== "object") {
        return [];
    }
    return Array.isArray(payload.results) ? payload.results : [];
}

/**
 * Renders a ticker search form with Search and Clear buttons alongside
 * `TickerSearchResultItem` entries.
 *
 * @param {Object} props - Component props.
 * @param {(string | { symbol?: string })[]} [props.watchedSymbols=[]] - Symbols already in the watchlist.
 * @param {(symbol: string, fallbackExchange?: string) => Promise<void> | void} props.onAddSymbol - Watchlist add callback.
 * @returns {JSX.Element} Ticker search section element.
 */
export function TickerSearchPanel({ watchedSymbols = [], onAddSymbol }) {
    const { authFetch } = useAuth();

    const [query, setQuery] = useState("");
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [addingSymbol, setAddingSymbol] = useState("");
    const [error, setError] = useState("");

    const searchControllerRef = useRef(null);

    const watchedSet = useMemo(() => {
        const set = new Set();
        for (const entry of watchedSymbols) {
            const raw = typeof entry === "string" ? entry : entry?.symbol;
            if (typeof raw === "string" && raw.trim()) {
                set.add(raw.trim().toUpperCase());
            }
        }
        return set;
    }, [watchedSymbols]);

    useEffect(() => {
        return () => {
            if (searchControllerRef.current) {
                searchControllerRef.current.abort();
            }
        };
    }, []);

    function handleClear() {
        if (searchControllerRef.current) {
            searchControllerRef.current.abort();
        }
        setQuery("");
        setResults([]);
        setHasSearched(false);
        setSearching(false);
        setError("");
    }

    async function handleSearchSubmit(e) {
        e.preventDefault();
        const trimmed = query.trim();
        if (!trimmed || searching) return;

        if (searchControllerRef.current) {
            searchControllerRef.current.abort();
        }
        const controller = new AbortController();
        searchControllerRef.current = controller;

        setSearching(true);
        setHasSearched(true);
        setError("");

        try {
            const url = new URL(buildApiUrl("/api/market/search"));
            url.searchParams.set("q", trimmed);

            const res = await authFetch(url.toString(), { signal: controller.signal });
            const data = await parseJsonSafe(res);

            if (!res.ok) {
                throw new Error(data.message || "Failed to search tickers");
            }

            if (!controller.signal.aborted) {
                setResults(parseSearchResults(data));
            }
        } catch (err) {
            if (!controller.signal.aborted && err?.name !== "AbortError" && err?.status !== 401) {
                setError(err?.message || "Unable to search tickers");
                setResults([]);
            }
        } finally {
            if (!controller.signal.aborted) {
                setSearching(false);
            }
        }
    }

    async function handleAddClick(symbol, fallbackExchange = "") {
        if (!symbol || !onAddSymbol || addingSymbol) return;

        setAddingSymbol(symbol);
        setError("");

        try {
            await onAddSymbol(symbol, fallbackExchange);
        } catch (err) {
            if (err?.status !== 401) {
                setError(err?.message || `Unable to add ${symbol}`);
            }
        } finally {
            setAddingSymbol("");
        }
    }

    const canClear = Boolean(query || results.length > 0 || hasSearched || error);

    return (
        <section className="surface-card" aria-label="Search Tickers">
            <div className="news-toolbar">
                <h2>Search Tickers</h2>
            </div>

            <label htmlFor="ticker-search-input" className="news-summary">
                Symbol or Company Name
            </label>
            <form onSubmit={handleSearchSubmit} className="news-toolbar">
                <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                    
                    <input
                        id="ticker-search-input"
                        type="text"
                        placeholder="e.g. BAC or Bank of America"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        maxLength={40}
                    />
                </div>
                <div className="category-pills">
                    <button
                        type="submit"
                        className="btn-primary"
                        disabled={searching || !query.trim()}
                    >
                        {searching ? "Searching..." : "Search"}
                    </button>
                    <button
                        type="button"
                        className="btn-pill"
                        onClick={handleClear}
                        disabled={searching || !canClear}
                    >
                        Clear
                    </button>
                </div>
            </form>

            {error && (
                <p className="error-text" role="alert">
                    {error}
                </p>
            )}

            {searching && <p className="news-summary">Searching market symbols...</p>}

            {!searching && hasSearched && results.length === 0 && !error && (
                <p className="news-summary">No matching symbols found for "{query.trim()}".</p>
            )}

            {!searching && results.length > 0 && (
                <ul className="news-list">
                    {results.map((item, idx) => {
                        const symbol = (item?.displaySymbol || item?.symbol || "")
                            .trim()
                            .toUpperCase();
                        if (!symbol) return null;

                        return (
                            <TickerSearchResultItem
                                key={`${symbol}-${idx}`}
                                item={item}
                                isWatched={watchedSet.has(symbol)}
                                isAdding={addingSymbol === symbol}
                                onAdd={handleAddClick}
                            />
                        );
                    })}
                </ul>
            )}
        </section>
    );
}