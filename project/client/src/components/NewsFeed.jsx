/**
 * Reusable news feed component supporting public general market news
 * (`variant="market"`) and authenticated watchlist company news
 * (`variant="watchlist"`).
 *
 * @module components/NewsFeed
 */

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { formatHeadlineTime } from "../utils/formatters";

const NEWS_CATEGORIES = [
    { value: "general", label: "General" },
    { value: "forex", label: "Forex" },
    { value: "crypto", label: "Crypto" },
    { value: "merger", label: "Mergers" }
];

/**
 * Renders either general market news or authenticated watchlist news.
 *
 * @param {Object} props - Component props.
 * @param {"market" | "watchlist"} [props.variant="market"] - Feed mode.
 * @param {number} [props.limit] - Max articles to request.
 * @returns {JSX.Element} News feed section.
 */
export function NewsFeed({ variant = "market", limit }) {
    const { authFetch } = useAuth();
    const isWatchlist = variant === "watchlist";
    const resolvedLimit = limit ?? (isWatchlist ? 12 : 8);

    const [category, setCategory] = useState("general");
    const [articles, setArticles] = useState([]);
    const [symbols, setSymbols] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadTick, setReloadTick] = useState(0);

    const triggerRefresh = useCallback(() => {
        setReloadTick((prev) => prev + 1);
    }, []);

    useEffect(() => {
        let active = true;

        async function fetchNews() {
            setLoading(true);
            setError("");

            try {
                const endpoint = isWatchlist ? "/api/news/watchlist" : "/api/news";
                const url = new URL(buildApiUrl(endpoint));
                url.searchParams.set("limit", String(resolvedLimit));

                if (!isWatchlist) {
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
                    setArticles(Array.isArray(data.news) ? data.news : []);
                    setSymbols(Array.isArray(data.symbols) ? data.symbols : []);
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
    }, [isWatchlist, category, resolvedLimit, authFetch, reloadTick]);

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

            {isWatchlist && symbols.length > 0 && (
                <p className="news-summary">Tracking: {symbols.join(", ")}</p>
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
                        ? "No recent company headlines found. Add symbols to your watchlist to track company news."
                        : "No headlines available for this category right now."}
                </p>
            )}

            {!loading && !error && articles.length > 0 && (
                <ul className="news-list">
                    {articles.map((article) => {
                        const formattedTime = formatHeadlineTime(article.datetime);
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
                                {article.summary && (
                                    <p className="news-summary">{article.summary}</p>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}