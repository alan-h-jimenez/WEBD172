/**
 * Cross-ticker research notes view for reading, editing, and deleting
 * saved notes across all symbols (without a create form).
 *
 * @module components/AllNotesPanel
 */

import React from "react";

/**
 * Renders the All Notes section shell.
 *
 * @returns {JSX.Element} All Notes section element.
 */
export function AllNotesPanel() {
    return (
        <section className="surface-card" aria-labelledby="all-notes-heading">
            <h2 id="all-notes-heading">All Research Notes</h2>
            <p className="news-summary">
                Read, edit, or delete saved notes across all tickers here (no new-note creation form
                in this view).
            </p>
        </section>
    );
}