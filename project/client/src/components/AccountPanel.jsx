/**
 * Account management panel allowing authenticated users to view and
 * update their profile information.
 *
 * @module components/AccountPanel
 */

import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";

/**
 * Renders the account profile update form.
 *
 * @returns {JSX.Element} Account settings section.
 */
export function AccountPanel() {
    const { user, updateUser, authFetch } = useAuth();

    const [name, setName] = useState(user?.name || "");
    const [email, setEmail] = useState(user?.email || "");
    const [saving, setSaving] = useState(false);
    const [statusMessage, setStatusMessage] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        setName(user?.name || "");
        setEmail(user?.email || "");
    }, [user]);

    async function handleSubmit(e) {
        e.preventDefault();
        if (saving) return;

        setSaving(true);
        setError("");
        setStatusMessage("");

        try {
            const res = await authFetch(buildApiUrl("/api/users/me"), {
                method: "PATCH",
                body: JSON.stringify({
                    name: name.trim(),
                    email: email.trim()
                })
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || "Failed to update account details");
            }

            const updatedProfile = data.user || {
                ...user,
                name: name.trim(),
                email: email.trim()
            };

            updateUser?.(updatedProfile);
            setStatusMessage("Account information updated.");
        } catch (err) {
            if (err.status !== 401) {
                setError(err.message || "Unable to update account information");
            }
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="surface-card" aria-labelledby="account-heading">
            <h2 id="account-heading">Account Information</h2>
            <p className="news-summary" style={{ marginBottom: "1rem" }}>
                Update your profile details for this workspace.
            </p>

            <form onSubmit={handleSubmit}>
                <div className="field">
                    <label htmlFor="account-name">Display Name</label>
                    <input
                        id="account-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                    />
                </div>

                <div className="field">
                    <label htmlFor="account-email">Email Address</label>
                    <input
                        id="account-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                </div>

                {error && (
                    <p className="error-text" role="alert">
                        {error}
                    </p>
                )}

                {statusMessage && (
                    <p className="news-summary" role="status">
                        {statusMessage}
                    </p>
                )}

                <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? "Saving..." : "Save Changes"}
                </button>
            </form>
        </section>
    );
}