/**
 * Top navigation header for the authenticated workspace, switching between
 * Watchlist & Research, All Notes, and Account settings, plus Log Out.
 *
 * @module components/WorkspaceHeader
 */

import React from "react";
import { useAuth } from "../context/AuthContext";

/**
 * Renders the authenticated top bar and mode tabs.
 *
 * @param {Object} props - Component props.
 * @param {"workspace" | "all-notes" | "account"} props.activeTab - Currently active tab.
 * @param {(tab: "workspace" | "all-notes" | "account") => void} props.onSelectTab - Tab change handler.
 * @returns {JSX.Element} Workspace header element.
 */
export function WorkspaceHeader({ activeTab, onSelectTab }) {
    const { user, logout } = useAuth();

    return (
        <header className="surface-card surface-card--accent news-toolbar">
            <div>
                <div className="brand-lockup">
                    <img
                        src="../images/hex-logo.png"
                        alt=""
                        aria-hidden="true"
                        className="brand-lockup__logo"
                    />
                    <h1>Signal &amp; Slate</h1>
                </div>
                <p className="news-summary">
                    Signed in as <strong>{user?.email || "Authenticated User"}</strong>
                </p>
            </div>

            <nav className="category-pills" aria-label="Workspace navigation">
                <button
                    type="button"
                    className="btn-pill"
                    onClick={() => onSelectTab("workspace")}
                    aria-pressed={activeTab === "workspace"}
                >
                    Watchlist &amp; Research
                </button>
                <button
                    type="button"
                    className="btn-pill"
                    onClick={() => onSelectTab("all-notes")}
                    aria-pressed={activeTab === "all-notes"}
                >
                    All Notes
                </button>
                <button
                    type="button"
                    className="btn-pill"
                    onClick={() => onSelectTab("account")}
                    aria-pressed={activeTab === "account"}
                >
                    Account
                </button>
                <button type="button" className="btn-primary" onClick={logout}>
                    Log Out
                </button>
            </nav>
        </header>
    );
}