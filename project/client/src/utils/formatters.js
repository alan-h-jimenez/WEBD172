/**
 * Shared formatting helpers for displaying dates, prices, and market changes.
 *
 * @module utils/formatters
 */

/**
 * Formats a millisecond epoch timestamp (or Date/ISO value) into a short
 * local month/day and time string for news headlines.
 *
 * @param {number | string | Date | null | undefined} timestamp - Epoch ms or date input.
 * @returns {string} Formatted local date/time string, or an empty string if invalid/missing.
 */
export function formatHeadlineTime(timestamp) {
    if (timestamp === null || timestamp === undefined || timestamp === "") {
        return "";
    }

    const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

/**
 * Extracts normalized price and daily change metrics from an Alpaca stock snapshot.
 *
 * @param {Object | null | undefined} snapshot - Alpaca snapshot object for a single ticker.
 * @returns {{ price: number | null, change: number | null, changePercent: number | null }}
 */
export function extractSnapshotMetrics(snapshot) {
    if (!snapshot || typeof snapshot !== "object") {
        return { price: null, change: null, changePercent: null };
    }

    const latestTradePrice =
        snapshot.latestTrade?.p ??
        snapshot.LatestTrade?.Price ??
        snapshot.latestTrade?.price ??
        null;

    const dailyBarClose =
        snapshot.dailyBar?.c ??
        snapshot.DailyBar?.Close ??
        snapshot.dailyBar?.close ??
        null;

    const prevClose =
        snapshot.prevDailyBar?.c ??
        snapshot.PrevDailyBar?.Close ??
        snapshot.prevDailyBar?.close ??
        null;

    const price =
        typeof latestTradePrice === "number"
            ? latestTradePrice
            : typeof dailyBarClose === "number"
              ? dailyBarClose
              : null;

    if (typeof price !== "number" || typeof prevClose !== "number" || prevClose === 0) {
        return { price, change: null, changePercent: null };
    }

    const change = price - prevClose;
    const changePercent = (change / prevClose) * 100;

    return { price, change, changePercent };
}

/**
 * Formats a numeric USD price.
 *
 * @param {number | null | undefined} value - Dollar value.
 * @returns {string} Formatted price string or `"—"`.
 */
export function formatUsd(value) {
    if (typeof value !== "number" || Number.isNaN(value)) {
        return "—";
    }
    return value.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

/**
 * Formats a signed percentage change such as `"+1.42%"` or `"-0.85%"`.
 *
 * @param {number | null | undefined} pct - Percentage delta.
 * @returns {string} Formatted percentage string or `""`.
 */
export function formatSignedPercent(pct) {
    if (typeof pct !== "number" || Number.isNaN(pct)) {
        return "";
    }
    const sign = pct > 0 ? "+" : "";
    return `${sign}${pct.toFixed(2)}%`;
}

/**
 * Normalizes a note document so `id` is consistently available alongside
 * uppercase `symbol`, `title`, `body`, and timestamps.
 *
 * @param {Object | null | undefined} note - Raw note object from API.
 * @returns {Object | null} Normalized note object.
 */
export function normalizeNote(note) {
    if (!note || typeof note !== "object") {
        return null;
    }

    const id = note.id ?? note._id ?? "";
    const symbol = typeof note.symbol === "string" ? note.symbol.trim().toUpperCase() : "";
    const rawBody = note.body ?? note.content ?? note.text ?? note.note ?? "";

    return {
        ...note,
        id: String(id),
        symbol,
        title: typeof note.title === "string" ? note.title : "",
        body: typeof rawBody === "string" ? rawBody : String(rawBody || ""),
        updatedAt: note.updatedAt || note.createdAt || null
    };
}

/**
 * Converts HTML news summaries (such as Forex market wrap-ups containing
 * `<ul>`, `<li>`, `<p>`, and `<a>` tags) into clean readable text.
 *
 * @param {string | null | undefined} htmlOrText - Raw summary string.
 * @returns {string} Clean plain-text summary with normalized whitespace.
 */
export function formatNewsSummary(htmlOrText) {
    if (!htmlOrText || typeof htmlOrText !== "string") {
        return "";
    }

    const trimmed = htmlOrText.trim();
    if (!trimmed) {
        return "";
    }

    if (typeof DOMParser === "undefined") {
        return trimmed.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, "text/html");

    doc.querySelectorAll("script, style").forEach((el) => el.remove());

    doc.querySelectorAll("li").forEach((li) => {
        const text = (li.textContent || "").replace(/\s+/g, " ").trim();
        if (text) {
            li.textContent = `• ${text}\n`;
        }
    });

    doc.querySelectorAll("p, h1, h2, h3, h4, h5, h6, br").forEach((el) => {
        if (el.tagName === "BR") {
            el.replaceWith("\n");
        } else {
            el.append("\n");
        }
    });

    const rawText = doc.body?.textContent || "";
    return rawText
        .replace(/\r/g, "")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
}