/**
 * Unauthenticated landing view featuring a product overview,
 * user sign-in form, and general market news from `GET /api/news`.
 *
 * @module components/GuestLandingView
 */

import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { NewsFeed } from "./NewsFeed";

/**
 * Renders the guest landing view with login and general market news.
 *
 * @returns {JSX.Element} Guest landing view component.
 */
export function GuestLandingView() {
    const { login, authLoading, authError } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    async function handleLoginSubmit(e) {
        e.preventDefault();
        await login(email.trim(), password);
    }

    return (
        <main className="guest-page">
            <header className="guest-header">
                <h1>Stock Research Workspace</h1>
                <p>
                    Track common stocks, inspect live snapshot pricing, write research notes, and
                    follow company news in one place.
                </p>
            </header>

            <div className="guest-grid">
                <section className="surface-card surface-card--accent" aria-labelledby="login-heading">
                    <h2 id="login-heading">Sign In</h2>
                    <form onSubmit={handleLoginSubmit}>
                        <div className="field">
                            <label htmlFor="guest-email">Email</label>
                            <input
                                id="guest-email"
                                type="email"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>

                        <div className="field">
                            <label htmlFor="guest-password">Password</label>
                            <input
                                id="guest-password"
                                type="password"
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>

                        {authError && (
                            <p className="error-text" role="alert">
                                {authError}
                            </p>
                        )}

                        <button type="submit" className="btn-primary" disabled={authLoading}>
                            {authLoading ? "Signing in..." : "Sign In"}
                        </button>
                    </form>
                </section>

                <NewsFeed variant="market" limit={8} />
            </div>
        </main>
    );
}