/**
 * Cross-ticker research notes view allowing users to read, filter, open a
 * note pop-up with full content, and edit or delete notes (no create form).
 *
 * @module components/AllNotesPanel
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";
import { formatHeadlineTime, normalizeNote } from "../utils/formatters";

/**
 * Parses a list of normalized notes from an API payload.
 *
 * @param {any} payload - JSON response from notes endpoint.
 * @returns {Object[]} Array of normalized notes.
 */
function parseNotesList(payload) {
    const raw = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.notes)
          ? payload.notes
          : [];
    return raw.map(normalizeNote).filter((n) => n && n.id);
}

/**
 * Renders all saved notes across tickers with a detail pop-up for reading,
 * editing, and deleting individual notes.
 *
 * @returns {JSX.Element} All Notes section element.
 */
export function AllNotesPanel() {
    const { authFetch } = useAuth();

    const [notes, setNotes] = useState([]);
    const [symbolFilter, setSymbolFilter] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Pop-up modal state
    const [selectedNoteId, setSelectedNoteId] = useState(null);
    const [isEditingModal, setIsEditingModal] = useState(false);
    const [editTitle, setEditTitle] = useState("");
    const [editBody, setEditBody] = useState("");
    const [savingEdit, setSavingEdit] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    const loadAllNotes = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const res = await authFetch(buildApiUrl("/api/notes"));
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || "Failed to load research notes");
            }

            setNotes(parseNotesList(data));
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || "Unable to load research notes");
            }
        } finally {
            setLoading(false);
        }
    }, [authFetch]);

    useEffect(() => {
        loadAllNotes();
    }, [loadAllNotes]);

    const visibleNotes = useMemo(() => {
        const query = symbolFilter.trim().toUpperCase();
        if (!query) return notes;
        return notes.filter((n) => n.symbol.includes(query));
    }, [notes, symbolFilter]);

    const activeNote = useMemo(
        () => notes.find((n) => n.id === selectedNoteId) || null,
        [notes, selectedNoteId]
    );

    const closeModal = useCallback(() => {
        setSelectedNoteId(null);
        setIsEditingModal(false);
        setEditTitle("");
        setEditBody("");
    }, []);

    useEffect(() => {
        if (!activeNote) return;

        function handleKeyDown(e) {
            if (e.key === "Escape") {
                closeModal();
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [activeNote, closeModal]);

    function openNoteModal(note) {
        setSelectedNoteId(note.id);
        setIsEditingModal(false);
        setEditTitle(note.title);
        setEditBody(note.body);
        setError("");
    }

    function beginEditInModal(note) {
        setIsEditingModal(true);
        setEditTitle(note.title);
        setEditBody(note.body);
        setError("");
    }

    async function handleSaveEdit(e, noteId) {
        e.preventDefault();
        if (savingEdit) return;

        console.log("Title: " + editTitle);
        console.log("Body: " + editBody);
        const trimmedTitle = editTitle.trim();
        const trimmedBody = editBody.trim();
        if (!trimmedTitle || !trimmedBody) {
            setError("Title and note content cannot be empty.");
            return;
        }

        setSavingEdit(true);
        setError("");

        try {
            console.log("Note ID: " + noteId);
            const res = await authFetch(
                buildApiUrl(`/api/notes/${encodeURIComponent(noteId)}`),
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        title: trimmedTitle,
                        content: trimmedBody
                    })
                }
            );
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || "Failed to update note");
            }

            const updated = normalizeNote(data.note || data);
            setNotes((prev) =>
                prev.map((item) =>
                    item.id === noteId
                        ? updated?.id
                            ? { ...updated, body: updated.body || trimmedBody }
                            : {
                                  ...item,
                                  title: trimmedTitle,
                                  body: trimmedBody,
                                  updatedAt: new Date().toISOString()
                              }
                        : item
                )
            );
            setIsEditingModal(false);
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || "Unable to update note");
            }
        } finally {
            setSavingEdit(false);
        }
    }

    async function handleDeleteNote(noteId) {
        if (deletingId) return;
        setDeletingId(noteId);
        setError("");

        try {
            const res = await authFetch(
                buildApiUrl(`/api/notes/${encodeURIComponent(noteId)}`),
                { method: "DELETE" }
            );

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.message || "Failed to delete note");
            }

            setNotes((prev) => prev.filter((item) => item.id !== noteId));
            if (selectedNoteId === noteId) {
                closeModal();
            }
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || "Unable to delete note");
            }
        } finally {
            setDeletingId(null);
        }
    }

    return (
        <section className="surface-card" aria-labelledby="all-notes-heading">
            <div className="news-toolbar">
                <h2 id="all-notes-heading">All Research Notes</h2>
                <button
                    type="button"
                    className="btn-pill"
                    onClick={loadAllNotes}
                    disabled={loading}
                >
                    {loading ? "Refreshing..." : "Refresh"}
                </button>
            </div>

            <div className="field">
                <label htmlFor="all-notes-symbol-filter">Filter by Ticker Symbol</label>
                <input
                    id="all-notes-symbol-filter"
                    type="text"
                    placeholder="e.g. NVDA"
                    value={symbolFilter}
                    onChange={(e) => setSymbolFilter(e.target.value.toUpperCase())}
                    maxLength={10}
                />
            </div>

            {error && !activeNote && (
                <p className="error-text" role="alert">
                    {error}
                </p>
            )}

            {loading && <p className="news-summary">Loading all notes...</p>}

            {!loading && visibleNotes.length === 0 && !error && (
                <p className="news-summary">
                    {symbolFilter.trim()
                        ? `No notes match "${symbolFilter.trim().toUpperCase()}".`
                        : "No research notes saved yet. Select a ticker in Watchlist & Research to create one."}
                </p>
            )}

            {!loading && visibleNotes.length > 0 && (
                <ul className="news-list">
                    {visibleNotes.map((note) => {
                        const timestampLabel = formatHeadlineTime(note.updatedAt);

                        return (
                            <li key={note.id}>
                                <button
                                    type="button"
                                    className="note-card-btn"
                                    onClick={() => openNoteModal(note)}
                                >
                                    <span className="note-card-btn__meta">
                                        {note.symbol && (
                                            <span className="note-card-btn__symbol">{note.symbol}</span>
                                        )}
                                        {timestampLabel && (
                                            <span className="note-card-btn__date">{timestampLabel}</span>
                                        )}
                                    </span>

                                    <span className="note-card-btn__title">
                                        {note.title || "Untitled Note"}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {activeNote && (
                <div
                    className="note-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="note-modal-title"
                    onClick={closeModal}
                >
                    <div
                        className="note-modal-card"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="news-toolbar">
                            <div className="category-pills">
                                {activeNote.symbol && (
                                    <span className="btn-pill">
                                        <strong>{activeNote.symbol}</strong>
                                    </span>
                                )}
                                {formatHeadlineTime(activeNote.updatedAt) && (
                                    <span className="news-summary">
                                        {formatHeadlineTime(activeNote.updatedAt)}
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                className="btn-pill"
                                onClick={closeModal}
                            >
                                Close
                            </button>
                        </div>

                        {isEditingModal ? (
                            <form onSubmit={(e) => handleSaveEdit(e, activeNote.id)}>
                                <div className="field">
                                    <label htmlFor="modal-note-title">Title</label>
                                    <input
                                        id="modal-note-title"
                                        type="text"
                                        value={editTitle}
                                        onChange={(e) => setEditTitle(e.target.value)}
                                        maxLength={120}
                                        required
                                    />
                                </div>

                                <div className="field">
                                    <label htmlFor="modal-note-body">Note Content</label>
                                    <textarea
                                        id="modal-note-body"
                                        rows={6}
                                        value={editBody}
                                        onChange={(e) => setEditBody(e.target.value)}
                                        required
                                    />
                                </div>

                                {error && (
                                    <p className="error-text" role="alert">
                                        {error}
                                    </p>
                                )}

                                <div className="category-pills">
                                    <button
                                        type="submit"
                                        className="btn-primary"
                                        disabled={savingEdit}
                                    >
                                        {savingEdit ? "Saving..." : "Save Changes"}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-pill"
                                        onClick={() => setIsEditingModal(false)}
                                        disabled={savingEdit}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <>
                                <h3 id="note-modal-title">
                                    {activeNote.title || "Untitled Note"}
                                </h3>
                                <p className="note-modal-body">
                                    {activeNote.body || "No note content."}
                                </p>

                                {error && (
                                    <p className="error-text" role="alert">
                                        {error}
                                    </p>
                                )}

                                <div className="category-pills">
                                    <button
                                        type="button"
                                        className="btn-primary"
                                        onClick={() => beginEditInModal(activeNote)}
                                    >
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-pill"
                                        onClick={() => handleDeleteNote(activeNote.id)}
                                        disabled={deletingId === activeNote.id}
                                    >
                                        {deletingId === activeNote.id ? "Deleting..." : "Delete"}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}