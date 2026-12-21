/**
 * Top navigation header for the authenticated workspace, switching between
 * Watchlist & Research, All Notes, and Account settings, plus Log Out.
 *
 * @module components/WorkspaceHeader
 */

import React from "react";
import { useAuth } from "../context/AuthContext";

function formatUserDisplayName(user) {
    const profile = user?.profile;
    const parts = [profile?.firstName, profile?.middleName, profile?.lastName]
        .map((part) => (typeof part === "string" ? part.trim() : ""))
        .filter(Boolean);

    if (parts.length > 0) {
        return parts.join(" ");
    }

    return profile?.firstName?.trim() || user?.email || "Authenticated User";
}

export function WorkspaceHeader({ activeTab, onSelectTab }) {
    const { user, profileLoading, logout } = useAuth();
    const displayName = formatUserDisplayName(user);

    return (
        <header className="surface-card surface-card--accent news-toolbar">
            <div>
                <div className="brand-lockup">
                    <img
                        src="/images/hex-logo.png"
                        alt=""
                        aria-hidden="true"
                        className="brand-lockup__logo"
                    />
                    <h1>Signal &amp; Slate</h1>
                </div>
                <p className="news-summary">
                    Signed in as{" "}
                    <strong>{profileLoading && !user?.profile?.firstName ? "Loading..." : displayName}</strong>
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