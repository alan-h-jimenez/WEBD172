/**
 * Authenticated workspace shell managing which active section is displayed:
 * Watchlist & Research, All Notes, or Account settings.
 *
 * @module components/AuthenticatedWorkspace
 */

import React, { useState } from "react";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { WatchlistPanel } from "./WatchlistPanel";
import { AllNotesPanel } from "./AllNotesPanel";
import { AccountPanel } from "./AccountPanel";

/**
 * Renders the active authenticated tab view.
 *
 * @returns {JSX.Element} Authenticated workspace shell.
 */
export function AuthenticatedWorkspace() {
    const [activeTab, setActiveTab] = useState("workspace"); // "workspace" | "all-notes" | "account"

    return (
        <div className="app-shell">
            <WorkspaceHeader activeTab={activeTab} onSelectTab={setActiveTab} />

            <main>
                {activeTab === "workspace" && <WatchlistPanel />}
                {activeTab === "all-notes" && <AllNotesPanel />}
                {activeTab === "account" && <AccountPanel />}
            </main>
        </div>
    );
}