/**
 * Displays a compact clickable snapshot card for a single stock ticker and
 * opens a two-part modal showing detailed Alpaca snapshot metrics on top
 * and per-ticker notes below (with Remove ticker and Add Note actions).
 *
 * @module components/TickerSnapshotCard
 */

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { formatSignedPercent, formatUsd } from "../utils/formatters";

const GRID_STYLE = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "0.75rem",
    marginTop: "0.75rem"
};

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

function getApiErrorMessage(data, fallback) {
    if (Array.isArray(data?.errors) && data.errors.length > 0) {
        return data.errors.map((err) => err.msg).filter(Boolean).join(", ") || fallback;
    }
    return data?.message || fallback;
}

function getNoteId(note) {
    return note?.id ?? note?._id ?? null;
}

function formatSignedUsd(change) {
    if (typeof change !== "number" || Number.isNaN(change)) {
        return "—";
    }
    const sign = change > 0 ? "+" : change < 0 ? "-" : "";
    return `${sign}${formatUsd(Math.abs(change))}`;
}

function formatCount(count) {
    if (typeof count !== "number" || Number.isNaN(count)) {
        return "—";
    }
    return Math.round(count).toLocaleString();
}

function formatTimestamp(value) {
    if (!value) {
        return "—";
    }
    const date = typeof value === "number" ? new Date(value) : new Date(String(value));
    if (Number.isNaN(date.getTime())) {
        return "—";
    }
    return date.toLocaleString();
}

function getDeltaClass(value) {
    if (typeof value !== "number" || Number.isNaN(value) || value === 0) {
        return "ticker-card__delta--flat";
    }
    return value > 0
        ? "ticker-card__delta--positive"
        : "ticker-card__delta--negative";
}

function extractSnapshotMetrics(snapshot) {
    const dailyBar = snapshot?.dailyBar || null;
    const prevDailyBar = snapshot?.prevDailyBar || null;
    const latestTrade = snapshot?.latestTrade || null;
    const latestQuote = snapshot?.latestQuote || null;
    const minuteBar = snapshot?.minuteBar || null;

    const rawPrice =
        typeof snapshot?.price === "number"
            ? snapshot.price
            : typeof latestTrade?.p === "number"
              ? latestTrade.p
              : typeof dailyBar?.c === "number"
                ? dailyBar.c
                : null;

    const prevClose =
        typeof prevDailyBar?.c === "number" && prevDailyBar.c !== 0
            ? prevDailyBar.c
            : null;

    const rawChange =
        typeof snapshot?.change === "number"
            ? snapshot.change
            : typeof rawPrice === "number" && typeof prevClose === "number"
              ? rawPrice - prevClose
              : null;

    const rawPercentChange =
        typeof snapshot?.percentChange === "number"
            ? snapshot.percentChange
            : typeof rawChange === "number" && typeof prevClose === "number"
              ? (rawChange / prevClose) * 100
              : null;

    return {
        price: rawPrice,
        change: rawChange,
        percentChange: rawPercentChange,
        dailyBar,
        prevDailyBar,
        latestTrade,
        latestQuote,
        minuteBar
    };
}

function parseNotesResponse(data, targetSymbol) {
    const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data?.notes)
          ? data.notes
          : Array.isArray(data?.items)
            ? data.items
            : [];

    return rawList.filter((note) => {
        if (!note?.symbol) return true;
        return String(note.symbol).trim().toUpperCase() === targetSymbol;
    });
}

export function TickerSnapshotCard({
    snapshot,
    symbol,
    exchange,
    onRemove,
    onCreateNote,
    onDeleteNote
}) {
    const { authFetch } = useAuth();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isNoteFormOpen, setIsNoteFormOpen] = useState(false);
    const [noteTitle, setNoteTitle] = useState("");
    const [noteContent, setNoteContent] = useState("");
    const [savingNote, setSavingNote] = useState(false);
    const [noteError, setNoteError] = useState("");
    const [removing, setRemoving] = useState(false);

    const [notes, setNotes] = useState([]);
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [notesError, setNotesError] = useState("");
    const [deletingNoteId, setDeletingNoteId] = useState(null);

    const loadNotes = useCallback(
        async (signal) => {
            if (!symbol) {
                setNotes([]);
                return;
            }

            setLoadingNotes(true);
            setNotesError("");

            try {
                const url = new URL(buildApiUrl("/api/notes"));
                url.searchParams.set("symbol", symbol);

                const res = await authFetch(url.toString(), { signal });
                const data = await parseJsonSafe(res);

                if (res.status === 401 || signal?.aborted) {
                    return;
                }

                if (!res.ok) {
                    throw new Error(getApiErrorMessage(data, `Failed to load notes for ${symbol}`));
                }

                setNotes(parseNotesResponse(data, symbol));
            } catch (err) {
                if (!signal?.aborted && err?.name !== "AbortError" && err?.status !== 401) {
                    setNotesError(err instanceof Error ? err.message : "Unable to load notes");
                }
            } finally {
                if (!signal?.aborted) {
                    setLoadingNotes(false);
                }
            }
        },
        [authFetch, symbol]
    );

    useEffect(() => {
        if (!isModalOpen || !symbol) return;
        const controller = new AbortController();
        loadNotes(controller.signal);
        return () => controller.abort();
    }, [isModalOpen, symbol, loadNotes]);

    const closeModal = useCallback(() => {
        setIsModalOpen(false);
        setIsNoteFormOpen(false);
        setNoteTitle("");
        setNoteContent("");
        setNoteError("");
        setNotesError("");
    }, []);

    useEffect(() => {
        if (!isModalOpen) return;

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                closeModal();
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isModalOpen, closeModal]);

    if (!snapshot && !symbol) {
        return null;
    }

    const {
        price,
        change,
        percentChange,
        dailyBar,
        prevDailyBar,
        latestTrade,
        latestQuote,
        minuteBar
    } = extractSnapshotMetrics(snapshot);

    const deltaSource =
        typeof percentChange === "number" && !Number.isNaN(percentChange)
            ? percentChange
            : change;
    const deltaClass = getDeltaClass(deltaSource);

    async function handleCreateNote(event) {
        event.preventDefault();
        if (savingNote) return;

        const trimmedTitle = noteTitle.trim();
        const trimmedContent = noteContent.trim();

        if (!trimmedContent) {
            setNoteError("Note content is required.");
            return;
        }

        if (!exchange) {
            setNoteError(`Exchange is missing for ${symbol}.`);
            return;
        }

        const payload = {
            symbol,
            exchange,
            title: trimmedTitle,
            content: trimmedContent
        };

        setSavingNote(true);
        setNoteError("");

        try {
            let savedRecord;
            if (onCreateNote) {
                savedRecord = await onCreateNote(payload);
            } else {
                const response = await authFetch(buildApiUrl("/api/notes"), {
                    method: "POST",
                    body: JSON.stringify(payload)
                });
                const data = await parseJsonSafe(response);

                if (response.status === 401) {
                    return;
                }

                if (!response.ok) {
                    throw new Error(
                        getApiErrorMessage(data, `Failed to save note (${response.status})`)
                    );
                }

                savedRecord = data?.note && typeof data.note === "object" ? data.note : data;
            }

            const resolvedId =
                getNoteId(savedRecord) ||
                `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

            const newNote = {
                ...payload,
                ...(savedRecord && typeof savedRecord === "object" ? savedRecord : {}),
                id: resolvedId,
                title: savedRecord?.title ?? payload.title,
                content: savedRecord?.content ?? payload.content,
                exchange: savedRecord?.exchange ?? payload.exchange,
                createdAt: savedRecord?.createdAt || new Date().toISOString()
            };

            setNotes((prev) => [newNote, ...prev]);
            setNoteTitle("");
            setNoteContent("");
            setIsNoteFormOpen(false);
        } catch (err) {
            if (err?.status !== 401) {
                setNoteError(err instanceof Error ? err.message : "Could not save note.");
            }
        } finally {
            setSavingNote(false);
        }
    }

    async function handleDeleteNote(noteId) {
        if (!noteId || deletingNoteId === noteId) return;

        setDeletingNoteId(noteId);
        setNotesError("");

        try {
            if (onDeleteNote) {
                await onDeleteNote(noteId);
            } else {
                const res = await authFetch(
                    buildApiUrl(`/api/notes/${encodeURIComponent(noteId)}`),
                    { method: "DELETE" }
                );
                if (res.status === 401) {
                    return;
                }
                if (!res.ok) {
                    const data = await parseJsonSafe(res);
                    throw new Error(getApiErrorMessage(data, "Failed to delete note"));
                }
            }

            setNotes((prev) => prev.filter((n) => getNoteId(n) !== noteId));
        } catch (err) {
            if (err?.status !== 401) {
                setNotesError(err instanceof Error ? err.message : "Unable to delete note");
            }
        } finally {
            setDeletingNoteId(null);
        }
    }

    async function handleRemoveClick() {
        if (!onRemove || removing) return;
        setRemoving(true);
        try {
            await onRemove(symbol);
            closeModal();
        } catch {
            // Error state is surfaced by parent handler
        } finally {
            setRemoving(false);
        }
    }

    const modalContent = (
        <div
            className="note-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${symbol}-snapshot-modal-title`}
            onClick={closeModal}
        >
            <div
                className="note-modal-card"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="news-toolbar">
                    <div>
                        <h3 id={`${symbol}-snapshot-modal-title`}>
                            {symbol} Snapshot & Notes
                        </h3>
                        <p className="news-summary">
                            {exchange ? `${exchange} · ` : ""}Last trade:{" "}
                            {formatTimestamp(latestTrade?.t)}
                        </p>
                    </div>

                    <div className="category-pills">
                        <button
                            type="button"
                            className="btn-pill"
                            onClick={() => {
                                setNoteError("");
                                setIsNoteFormOpen((prev) => !prev);
                            }}
                        >
                            {isNoteFormOpen ? "Cancel Note" : "Create Note"}
                        </button>

                        {onRemove && (
                            <button
                                type="button"
                                className="btn-pill"
                                onClick={handleRemoveClick}
                                disabled={removing}
                            >
                                {removing ? "Removing..." : "Remove Ticker"}
                            </button>
                        )}

                        <button
                            type="button"
                            className="btn-pill"
                            onClick={closeModal}
                            aria-label={`Close ${symbol} modal`}
                        >
                            Close
                        </button>
                    </div>
                </div>

                {isNoteFormOpen && (
                    <form onSubmit={handleCreateNote} className="ticker-note-form">
                        <div style={{ marginBottom: "0.5rem" }}>
                            <label htmlFor={`${symbol}-note-title`} className="news-summary">
                                Title
                            </label>
                            <input
                                id={`${symbol}-note-title`}
                                type="text"
                                style={{ width: "100%", marginTop: "0.25rem" }}
                                value={noteTitle}
                                onChange={(e) => setNoteTitle(e.target.value)}
                                placeholder={`${symbol} is up`}
                                disabled={savingNote}
                            />
                        </div>

                        <div>
                            <label htmlFor={`${symbol}-note-content`} className="news-summary">
                                Note Content
                            </label>
                            <textarea
                                id={`${symbol}-note-content`}
                                rows={3}
                                style={{ width: "100%", marginTop: "0.25rem" }}
                                value={noteContent}
                                onChange={(e) => setNoteContent(e.target.value)}
                                placeholder={`Write a thesis, catalyst, or reminder for ${symbol}...`}
                                disabled={savingNote}
                            />
                        </div>

                        {noteError && (
                            <p className="news-summary ticker-card__delta--negative" role="alert">
                                {noteError}
                            </p>
                        )}

                        <div className="category-pills" style={{ marginTop: "0.5rem" }}>
                            <button
                                type="submit"
                                className="btn-pill"
                                disabled={savingNote || !noteContent.trim()}
                            >
                                {savingNote ? "Saving..." : "Save Note"}
                            </button>
                        </div>
                    </form>
                )}

                <section aria-label={`${symbol} detailed market data`} className="ticker-modal__section">
                    <h4>Market Snapshot</h4>

                    <div className="ticker-modal__grid" style={GRID_STYLE}>
                        <div>
                            <span className="news-summary">Latest Price</span>
                            <div><strong>{formatUsd(price)}</strong></div>
                        </div>
                        <div>
                            <span className="news-summary">Change ($)</span>
                            <div className={deltaClass}>
                                <strong>{formatSignedUsd(change)}</strong>
                            </div>
                        </div>
                        <div>
                            <span className="news-summary">Change (%)</span>
                            <div className={deltaClass}>
                                <strong>
                                    {typeof percentChange === "number" && !Number.isNaN(percentChange)
                                        ? formatSignedPercent(percentChange)
                                        : "—"}
                                </strong>
                            </div>
                        </div>
                        <div>
                            <span className="news-summary">Prev Close</span>
                            <div>{formatUsd(prevDailyBar?.c)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Daily Open</span>
                            <div>{formatUsd(dailyBar?.o)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Daily High</span>
                            <div>{formatUsd(dailyBar?.h)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Daily Low</span>
                            <div>{formatUsd(dailyBar?.l)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Daily Close</span>
                            <div>{formatUsd(dailyBar?.c)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Daily VWAP</span>
                            <div>{formatUsd(dailyBar?.vw)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Daily Volume</span>
                            <div>{formatCount(dailyBar?.v)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Daily Trades</span>
                            <div>{formatCount(dailyBar?.n)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Prev Volume</span>
                            <div>{formatCount(prevDailyBar?.v)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Bid / Ask</span>
                            <div>
                                {formatUsd(latestQuote?.bp)} / {formatUsd(latestQuote?.ap)}
                            </div>
                        </div>
                        <div>
                            <span className="news-summary">Bid / Ask Size</span>
                            <div>
                                {formatCount(latestQuote?.bs)} / {formatCount(latestQuote?.as)}
                            </div>
                        </div>
                        <div>
                            <span className="news-summary">Last Trade Size</span>
                            <div>{formatCount(latestTrade?.s)}</div>
                        </div>
                        <div>
                            <span className="news-summary">Minute Close / Vol</span>
                            <div>
                                {formatUsd(minuteBar?.c)} ({formatCount(minuteBar?.v)})
                            </div>
                        </div>
                    </div>
                </section>

                <hr style={{ margin: "1.25rem 0" }} />

                <section aria-label={`${symbol} notes`} className="ticker-modal__section">
                    <h4>Notes ({notes.length})</h4>

                    {loadingNotes && <p className="news-summary">Loading notes...</p>}
                    {notesError && (
                        <p className="error-text" role="alert">
                            {notesError}
                        </p>
                    )}
                    {!loadingNotes && notes.length === 0 ? (
                        <p className="news-summary">
                            No notes for {symbol} yet. Click &ldquo;Create Note&rdquo; above to add one.
                        </p>
                    ) : (
                        <ul className="ticker-notes-list">
                            {notes.map((note, idx) => {
                                const noteKey = getNoteId(note) ?? `${symbol}-${idx}`;
                                const displayTitle = note.title || "";
                                const displayBody = note.content ?? note.text ?? "";
                                const isDeleting = deletingNoteId === getNoteId(note);
                                return (
                                    <li key={noteKey} className="ticker-note-item">
                                        <div className="news-meta">
                                            <span>
                                                {note.exchange ? `${note.exchange} · ` : ""}
                                                {formatTimestamp(note.createdAt)}
                                            </span>
                                            <button
                                                type="button"
                                                className="btn-pill"
                                                onClick={() => handleDeleteNote(getNoteId(note))}
                                                disabled={isDeleting}
                                                aria-label="Delete note"
                                            >
                                                {isDeleting ? "Deleting..." : "Delete"}
                                            </button>
                                        </div>
                                        {displayTitle && (
                                            <div><strong>{displayTitle}</strong></div>
                                        )}
                                        <p className="news-summary">{displayBody}</p>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );

    return (
        <>
            <button
                type="button"
                className="ticker-card ticker-card--interactive"
                aria-label={`Inspect ${symbol} snapshot and notes`}
                onClick={() => setIsModalOpen(true)}
            >
                <div className="news-toolbar" style={{ marginBottom: 0 }}>
                    <span className="ticker-card__symbol">{symbol}</span>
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
            </button>

            {isModalOpen &&
                typeof document !== "undefined" &&
                createPortal(modalContent, document.body)}
        </>
    );
}