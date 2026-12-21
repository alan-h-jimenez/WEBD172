/**
 * Reusable news feed component supporting public general market news
 * (`variant="market"`) and authenticated watchlist/general news
 * (`variant="watchlist"`).
 *
 * @module components/NewsFeed
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { formatHeadlineTime, formatNewsSummary } from "../utils/formatters";

const NEWS_CATEGORIES = [
    { value: "general", label: "General" },
    { value: "forex", label: "Forex" },
    { value: "crypto", label: "Crypto" },
    { value: "merger", label: "Mergers" }
];

const SUMMARY_PREVIEW_LIMIT = 280;

/**
 * Normalizes a symbol list into deduplicated uppercase ticker strings.
 *
 * @param {(string | { symbol?: string, exchange?: string | null })[]} [symbolsInput]
 *   Raw symbol list from parent component.
 * @returns {string[]} Clean uppercase symbols.
 */
function normalizeSymbols(symbolsInput) {
    if (!Array.isArray(symbolsInput)) {
        return [];
    }

    const cleaned = symbolsInput
        .map((item) => {
            const rawSymbol = typeof item === "string" ? item : item?.symbol;
            return typeof rawSymbol === "string" ? rawSymbol.trim().toUpperCase() : "";
        })
        .filter(Boolean);

    return [...new Set(cleaned)];
}

/**
 * Renders either general market news or authenticated watchlist news.
 *
 * @param {Object} props Component props.
 * @param {"market" | "watchlist"} [props.variant="market"] Feed mode.
 * @param {(string | { symbol?: string, exchange?: string | null })[]} [props.symbols=[]]
 *   Watched ticker symbols or objects passed from parent.
 * @param {number} [props.limit] Max articles to request.
 * @param {number} [props.refreshKey=0] External trigger to reload watchlist news.
 * @returns {JSX.Element} News feed section.
 */
export function NewsFeed({
    variant = "market",
    symbols = [],
    limit,
    refreshKey = 0
}) {
    const { authFetch } = useAuth();
    const isWatchlist = variant === "watchlist";
    const resolvedLimit = limit ?? (isWatchlist ? 20 : 8);

    const normalizedSymbols = useMemo(() => normalizeSymbols(symbols), [symbols]);
    const symbolsQueryKey = normalizedSymbols.join(",");

    const [category, setCategory] = useState("general");
    const [articles, setArticles] = useState([]);
    const [activeSymbols, setActiveSymbols] = useState([]);
    const [fallbackToGeneral, setFallbackToGeneral] = useState(false);
    const [expandedIds, setExpandedIds] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadTick, setReloadTick] = useState(0);

    const triggerRefresh = useCallback(() => {
        setReloadTick((prev) => prev + 1);
    }, []);

    function toggleExpanded(articleId) {
        setExpandedIds((prev) => ({
            ...prev,
            [articleId]: !prev[articleId]
        }));
    }

    useEffect(() => {
        let active = true;
        const fallbackSymbols = symbolsQueryKey ? symbolsQueryKey.split(",") : [];

        async function fetchNews() {
            setLoading(true);
            setError("");

            try {
                const endpoint = isWatchlist ? "/api/news/watchlist" : "/api/news";
                const url = new URL(buildApiUrl(endpoint));
                url.searchParams.set("limit", String(resolvedLimit));

                if (isWatchlist) {
                    if (symbolsQueryKey) {
                        url.searchParams.set("q", symbolsQueryKey);
                    }
                } else {
                    url.searchParams.set("category", category);
                }

                const response = isWatchlist
                    ? await authFetch(url.toString())
                    : await fetch(url.toString());

                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.message || "Failed to load news headlines");
                }

                if (active) {
                    const responseSymbols = Array.isArray(data.symbols)
                        ? normalizeSymbols(data.symbols)
                        : fallbackSymbols;
                    setArticles(Array.isArray(data.news) ? data.news : []);
                    setActiveSymbols(responseSymbols);
                    setFallbackToGeneral(
                        Boolean(data.fallbackToGeneral) || responseSymbols.length === 0
                    );
                    setExpandedIds({});
                }
            } catch (err) {
                if (active && err.status !== 401) {
                    setError(err.message || "Unable to load news headlines");
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        fetchNews();
        return () => {
            active = false;
        };
    }, [
        isWatchlist,
        symbolsQueryKey,
        category,
        resolvedLimit,
        authFetch,
        reloadTick,
        refreshKey
    ]);

    const headingText = isWatchlist ? "Watchlist News" : "Market News";

    return (
        <section className="surface-card" aria-label={headingText}>
            <div className="news-toolbar">
                <h2>{headingText}</h2>

                {isWatchlist ? (
                    <button
                        type="button"
                        className="btn-pill"
                        onClick={triggerRefresh}
                        disabled={loading}
                    >
                        {loading ? "Refreshing..." : "Refresh News"}
                    </button>
                ) : (
                    <div className="category-pills" role="group" aria-label="News category">
                        {NEWS_CATEGORIES.map((item) => (
                            <button
                                key={item.value}
                                type="button"
                                className="btn-pill"
                                onClick={() => setCategory(item.value)}
                                aria-pressed={category === item.value}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {isWatchlist && activeSymbols.length > 0 && (
                <p className="news-summary">Tracking: {activeSymbols.join(", ")}</p>
            )}

            {isWatchlist && !loading && activeSymbols.length === 0 && (
                <p className="news-summary">
                    {fallbackToGeneral
                        ? "Showing general market news. Add symbols to your watchlist to filter by ticker."
                        : "Add symbols to your watchlist to track company news."}
                </p>
            )}

            {loading && (
                <p>
                    {isWatchlist
                        ? "Loading watchlist news..."
                        : `Loading ${category} market news...`}
                </p>
            )}

            {!loading && error && (
                <p className="error-text" role="alert">
                    {error}
                </p>
            )}

            {!loading && !error && articles.length === 0 && (
                <p className="news-summary">
                    {isWatchlist
                        ? "No recent headlines found for this window."
                        : "No headlines available for this category right now."}
                </p>
            )}

            {!loading && !error && articles.length > 0 && (
                <ul className="news-list">
                    {articles.map((article) => {
                        const formattedTime = formatHeadlineTime(article.datetime);
                        const cleanSummary = formatNewsSummary(article.summary);
                        const isLong = cleanSummary.length > SUMMARY_PREVIEW_LIMIT;
                        const isExpanded = Boolean(expandedIds[article.id]);
                        const displaySummary =
                            isLong && !isExpanded
                                ? `${cleanSummary.slice(0, SUMMARY_PREVIEW_LIMIT).trimEnd()}...`
                                : cleanSummary;

                        return (
                            <li key={article.id} className="news-item">
                                <div className="news-meta">
                                    {isWatchlist && article.symbol && (
                                        <strong>{article.symbol}</strong>
                                    )}
                                    <span>{article.source}</span>
                                    {formattedTime && <span>{formattedTime}</span>}
                                </div>
                                <h3 className="news-headline">
                                    {article.url ? (
                                        <a
                                            href={article.url}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            {article.headline}
                                        </a>
                                    ) : (
                                        article.headline
                                    )}
                                </h3>
                                {displaySummary && (
                                    <p className="news-summary news-summary--formatted">
                                        {displaySummary}
                                    </p>
                                )}
                                {isLong && (
                                    <button
                                        type="button"
                                        className="btn-pill"
                                        style={{ marginTop: "0.5rem" }}
                                        onClick={() => toggleExpanded(article.id)}
                                    >
                                        {isExpanded ? "Show less" : "Show more"}
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}