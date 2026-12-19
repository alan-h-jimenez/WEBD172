/**
 * Displays a compact snapshot card for a single stock ticker:
 * symbol on top, current price below, percentage change underneath,
 * and dollar change at the bottom with green/red directional coloring.
 *
 * @module components/TickerSnapshotCard
 */

import React from "react";
import { formatSignedPercent, formatUsd } from "../utils/formatters";

/**
 * Formats a signed dollar delta such as `"+$14.87"` or `"-$3.20"`.
 *
 * @param {number | null | undefined} change - Dollar price delta.
 * @returns {string} Formatted signed dollar amount or `"—"`.
 */
function formatSignedUsd(change) {
    if (typeof change !== "number" || Number.isNaN(change)) {
        return "—";
    }
    const sign = change > 0 ? "+" : change < 0 ? "-" : "";
    return `${sign}${formatUsd(Math.abs(change))}`;
}

/**
 * Returns the CSS modifier class for positive, negative, or flat movement.
 *
 * @param {number | null | undefined} value - Numeric delta used to determine direction.
 * @returns {string} CSS class name.
 */
function getDeltaClass(value) {
    if (typeof value !== "number" || Number.isNaN(value) || value === 0) {
        return "ticker-card__delta--flat";
    }
    return value > 0
        ? "ticker-card__delta--positive"
        : "ticker-card__delta--negative";
}

/**
 * Renders a single ticker snapshot box.
 *
 * @param {Object} props - Component props.
 * @param {Object} props.snapshot - Normalized ticker snapshot payload.
 * @param {string} [props.fallbackSymbol] - Optional ticker symbol if omitted inside `snapshot`.
 * @param {(symbol: string) => void} [props.onSelect] - Optional click handler for selecting ticker.
 * @param {(symbol: string) => void} [props.onRemove] - Optional handler to remove ticker.
 * @returns {JSX.Element | null} Snapshot card element.
 */
export function TickerSnapshotCard({ snapshot, fallbackSymbol, onSelect, onRemove }) {
    if (!snapshot && !fallbackSymbol) {
        return null;
    }

    const symbol = (snapshot?.symbol || fallbackSymbol || "").toUpperCase();
    const price = snapshot?.price;
    const percentChange = snapshot?.percentChange;
    const change = snapshot?.change;

    const deltaSource =
        typeof percentChange === "number" && !Number.isNaN(percentChange)
            ? percentChange
            : change;
    const deltaClass = getDeltaClass(deltaSource);

    return (
        <article className="ticker-card" aria-label={`${symbol} snapshot`}>
            <div className="news-toolbar" style={{ marginBottom: 0 }}>
                {onSelect ? (
                    <button
                        type="button"
                        className="btn-pill"
                        onClick={() => onSelect(symbol)}
                    >
                        <span className="ticker-card__symbol">{symbol}</span>
                    </button>
                ) : (
                    <span className="ticker-card__symbol">{symbol}</span>
                )}

                {onRemove && (
                    <button
                        type="button"
                        className="btn-pill"
                        onClick={() => onRemove(symbol)}
                        aria-label={`Remove ${symbol} from watchlist`}
                    >
                        Remove
                    </button>
                )}
            </div>

            <div className="ticker-card__price">{formatUsd(price)}</div>

            <div className={`ticker-card__pct ${deltaClass}`}>
                {typeof percentChange === "number" && !Number.isNaN(percentChange)
                    ? formatSignedPercent(percentChange)
                    : "—"}
            </div>

            <div className={`ticker-card__change ${deltaClass}`}>
                {formatSignedUsd(change)}
            </div>
        </article>
    );
}