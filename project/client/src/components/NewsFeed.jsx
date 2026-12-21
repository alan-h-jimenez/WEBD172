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
 * Safely parses JSON from a `Response` without throwing on non-JSON bodies.
 *
 * @param {Response} response - Fetch API response object.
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
 * Validates that an external article URL uses `http:` or `https:`.
 *
 * @param {string | null | undefined} rawUrl - Candidate article URL.
 * @returns {string} Safe URL string, or empty string if invalid/disallowed.
 */
function getSafeArticleUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") {
        return "";
    }
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === "http:" || parsed.protocol === "https:"
            ? parsed.toString()
            : "";
    } catch {
        return "";
    }
}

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

    function toggleExpanded(articleKey) {
        setExpandedIds((prev) => ({
            ...prev,
            [articleKey]: !prev[articleKey]
        }));
    }

    useEffect(() => {
        const controller = new AbortController();

        async function fetchNews() {
            setLoading(true);
            setError("");
            setArticles([]);
            setActiveSymbols([]);
            setFallbackToGeneral(false);
            setExpandedIds({});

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

                const fetchOptions = { signal: controller.signal };
                const response = isWatchlist
                    ? await authFetch(url.toString(), fetchOptions)
                    : await fetch(url.toString(), fetchOptions);

                const data = await parseJsonSafe(response);
                if (!response.ok) {
                    throw new Error(data.message || "Failed to load news headlines");
                }

                if (!controller.signal.aborted) {
                    const fallbackSymbols =
                        isWatchlist && symbolsQueryKey ? symbolsQueryKey.split(",") : [];
                    const responseSymbols = Array.isArray(data.symbols)
                        ? normalizeSymbols(data.symbols)
                        : fallbackSymbols;

                    setArticles(Array.isArray(data.news) ? data.news : []);
                    setActiveSymbols(isWatchlist ? responseSymbols : []);
                    setFallbackToGeneral(
                        isWatchlist
                            ? Boolean(data.fallbackToGeneral) || responseSymbols.length === 0
                            : false
                    );
                }
            } catch (err) {
                if (
                    !controller.signal.aborted &&
                    err.name !== "AbortError" &&
                    err.status !== 401
                ) {
                    setError(err.message || "Unable to load news headlines");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchNews();
        return () => {
            controller.abort();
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
                    {articles.map((article, idx) => {
                        const articleKey =
                            article.id ??
                            `${article.symbol || "mkt"}-${article.url || article.headline}-${idx}`;
                        const safeUrl = getSafeArticleUrl(article.url);
                        const formattedTime = formatHeadlineTime(article.datetime);
                        const cleanSummary = formatNewsSummary(article.summary);
                        const isLong = cleanSummary.length > SUMMARY_PREVIEW_LIMIT;
                        const isExpanded = Boolean(expandedIds[articleKey]);
                        const displaySummary =
                            isLong && !isExpanded
                                ? `${cleanSummary.slice(0, SUMMARY_PREVIEW_LIMIT).trimEnd()}...`
                                : cleanSummary;

                        return (
                            <li key={articleKey} className="news-item">
                                <div className="news-meta">
                                    {isWatchlist && article.symbol && (
                                        <strong>{article.symbol}</strong>
                                    )}
                                    <span>{article.source}</span>
                                    {formattedTime && <span>{formattedTime}</span>}
                                </div>
                                <h3 className="news-headline">
                                    {safeUrl ? (
                                        <a
                                            href={safeUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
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
                                        onClick={() => toggleExpanded(articleKey)}
                                        aria-expanded={isExpanded}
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