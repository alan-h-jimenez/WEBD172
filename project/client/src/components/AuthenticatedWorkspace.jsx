/**
 * Authenticated workspace shell coordinating navigation between Watchlist &
 * Research, All Notes, and Account settings.
 *
 * @module components/AuthenticatedWorkspace
 */

import React, { useState } from "react";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { WatchlistPanel } from "./WatchlistPanel";
import { NewsFeed } from "./NewsFeed";
import { AllNotesPanel } from "./AllNotesPanel";
import { AccountPanel } from "./AccountPanel";

/**
 * Renders the authenticated application view.
 *
 * @returns {JSX.Element} Authenticated workspace component.
 */
export function AuthenticatedWorkspace() {
    const [activeTab, setActiveTab] = useState("workspace"); // "workspace" | "all-notes" | "account"
    const [newsRefreshKey, setNewsRefreshKey] = useState(0);

    function handleWatchlistChanged() {
        setNewsRefreshKey((prev) => prev + 1);
    }

    return (
        <div className="app-shell">
            <WorkspaceHeader activeTab={activeTab} onSelectTab={setActiveTab} />

            <main>
                {activeTab === "workspace" && (
                    <div className="guest-grid">
                        <WatchlistPanel onWatchlistChanged={handleWatchlistChanged} />
                        <NewsFeed
                            variant="watchlist"
                            limit={12}
                            refreshKey={newsRefreshKey}
                        />
                    </div>
                )}

                {activeTab === "all-notes" && <AllNotesPanel />}

                {activeTab === "account" && <AccountPanel />}
            </main>
        </div>
    );
}