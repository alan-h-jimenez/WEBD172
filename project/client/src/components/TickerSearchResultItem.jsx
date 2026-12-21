/**
 * Individual search result row displaying a matching ticker symbol,
 * company description, and an Add action button.
 *
 * @module components/TickerSearchResultItem
 */

import React from "react";

/**
 * Renders a single ticker search result item.
 *
 * @param {Object} props - Component props.
 * @param {Object} props.item - Search result entry (`symbol`, `displaySymbol`, `description`).
 * @param {boolean} props.isWatched - Whether the symbol is already in the user's watchlist.
 * @param {boolean} props.isAdding - Whether this symbol is currently being added.
 * @param {(symbol: string, fallbackExchange?: string) => Promise<void> | void} props.onAdd - Add callback.
 * @returns {JSX.Element | null} Search result list item.
 */
export function TickerSearchResultItem({ item, isWatched, isAdding, onAdd }) {
    const symbol = (item?.displaySymbol || item?.symbol || "")
        .trim()
        .toUpperCase();

    if (!symbol) {
        return null;
    }

    const companyName = item?.description || "Common Stock";
    const fallbackExchange = typeof item?.exchange === "string" ? item.exchange.trim().toUpperCase() : "";

    return (
        <li className="news-item">
            <div className="news-toolbar" style={{ marginBottom: 0 }}>
                <div>
                    <strong>{symbol}</strong>
                    <p className="news-summary" style={{ margin: "0.2rem 0 0" }}>
                        {companyName}
                    </p>
                </div>

                <button
                    type="button"
                    className="btn-pill"
                    onClick={() => onAdd?.(symbol, fallbackExchange)}
                    disabled={isWatched || isAdding}
                >
                    {isWatched ? "Added" : isAdding ? "Adding..." : "Add"}
                </button>
            </div>
        </li>
    );
}