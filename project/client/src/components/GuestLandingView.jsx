/**
 * Unauthenticated landing view featuring Signal & Slate branding,
 * user sign-in, inactive-account reactivation, account registration,
 * and general market news from `GET /api/news`.
 *
 * @module components/GuestLandingView
 */

import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { NewsFeed } from "./NewsFeed";

const MIN_PASSWORD_LENGTH = 10;

/**
 * Validates password rules: at least 10 characters, with at least one
 * lowercase letter, one uppercase letter, and one digit.
 *
 * @param {string} password - Candidate password string.
 * @returns {string} Validation error message, or empty string if valid.
 */
function validatePassword(password) {
    if (password.length < MIN_PASSWORD_LENGTH) {
        return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
    }
    if (!/[a-z]/.test(password)) {
        return "Password must include at least one lowercase letter.";
    }
    if (!/[A-Z]/.test(password)) {
        return "Password must include at least one uppercase letter.";
    }
    if (!/\d/.test(password)) {
        return "Password must include at least one number.";
    }
    return "";
}

/**
 * Renders the guest landing view with login, inactive-account reactivation,
 * registration, and general market news.
 *
 * @returns {JSX.Element} Guest landing view component.
 */
export function GuestLandingView() {
    const {
        login,
        reactivate,
        register,
        authLoading,
        authError,
        sessionExpired,
        clearSessionNotice
    } = useAuth();

    const [mode, setMode] = useState("login"); // "login" | "register"
    const [firstName, setFirstName] = useState("");
    const [middleName, setMiddleName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [validationError, setValidationError] = useState("");
    const [inactiveAccountPrompt, setInactiveAccountPrompt] = useState(false);

    const isRegister = mode === "register";

    function handleModeChange(nextMode) {
        setMode(nextMode);
        setValidationError("");
        setInactiveAccountPrompt(false);
        clearSessionNotice();
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setValidationError("");
        setInactiveAccountPrompt(false);
        clearSessionNotice();

        const trimmedEmail = email.trim();

        if (!isRegister) {
            const result = await login(trimmedEmail, password);
            if (!result.ok && result.status === 403) {
                setInactiveAccountPrompt(true);
            }
            return;
        }

        const passwordMessage = validatePassword(password);
        if (passwordMessage) {
            setValidationError(passwordMessage);
            return;
        }

        await register({
            email: trimmedEmail,
            password,
            profile: {
                firstName: firstName.trim(),
                middleName: middleName.trim(),
                lastName: lastName.trim()
            }
        });
    }

    async function handleReactivateAccount() {
        setValidationError("");
        clearSessionNotice();
        const trimmedEmail = email.trim();

        if (!trimmedEmail || !password) {
            setValidationError("Enter your email and password above to reactivate your account.");
            return;
        }

        const result = await reactivate(trimmedEmail, password);
        if (result.ok) {
            setInactiveAccountPrompt(false);
        }
    }

    // Avoid duplicating the expiry notice in both the banner and inline error slot
    const displayedError = validationError || (sessionExpired ? "" : authError);

    return (
        <main className="guest-page">
            <header className="guest-header">
                <div className="brand-lockup">
                    <img
                        src="../images/hex-logo.png"
                        alt=""
                        aria-hidden="true"
                        className="brand-lockup__logo"
                    />
                    <h1>Signal &amp; Slate</h1>
                </div>
                <p>
                    Track common stocks, inspect live snapshot pricing, write research notes, and
                    follow company news in one place.
                </p>
            </header>

            <div className="guest-grid">
                <section className="surface-card surface-card--accent" aria-labelledby="auth-heading">
                    <div className="news-toolbar">
                        <h2 id="auth-heading">{isRegister ? "Create Account" : "Sign In"}</h2>
                        <div className="category-pills" role="group" aria-label="Authentication mode">
                            <button
                                type="button"
                                className="btn-pill"
                                onClick={() => handleModeChange("login")}
                                aria-pressed={!isRegister}
                            >
                                Sign In
                            </button>
                            <button
                                type="button"
                                className="btn-pill"
                                onClick={() => handleModeChange("register")}
                                aria-pressed={isRegister}
                            >
                                Create Account
                            </button>
                        </div>
                    </div>

                    {sessionExpired && (
                        <div
                            className="ticker-card"
                            role="status"
                            aria-live="polite"
                            style={{
                                marginBottom: "1rem",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "0.75rem"
                            }}
                        >
                            <p className="news-summary" style={{ margin: 0 }}>
                                {authError || "Your session expired. Please sign in again."}
                            </p>
                            <button
                                type="button"
                                className="btn-pill"
                                onClick={clearSessionNotice}
                                aria-label="Dismiss session expired notice"
                            >
                                Dismiss
                            </button>
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        {isRegister && (
                            <>
                                <div className="field">
                                    <label htmlFor="guest-first-name">First Name</label>
                                    <input
                                        id="guest-first-name"
                                        type="text"
                                        autoComplete="given-name"
                                        value={firstName}
                                        onChange={(e) => setFirstName(e.target.value)}
                                        required
                                    />
                                </div>

                                <div className="field">
                                    <label htmlFor="guest-middle-name">
                                        Middle Name (Optional)
                                    </label>
                                    <input
                                        id="guest-middle-name"
                                        type="text"
                                        autoComplete="additional-name"
                                        value={middleName}
                                        onChange={(e) => setMiddleName(e.target.value)}
                                    />
                                </div>

                                <div className="field">
                                    <label htmlFor="guest-last-name">Last Name</label>
                                    <input
                                        id="guest-last-name"
                                        type="text"
                                        autoComplete="family-name"
                                        value={lastName}
                                        onChange={(e) => setLastName(e.target.value)}
                                        required
                                    />
                                </div>
                            </>
                        )}

                        <div className="field">
                            <label htmlFor="guest-email">Email</label>
                            <input
                                id="guest-email"
                                type="email"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    if (inactiveAccountPrompt) {
                                        setInactiveAccountPrompt(false);
                                    }
                                }}
                                required
                            />
                        </div>

                        <div className="field">
                            <label htmlFor="guest-password">Password</label>
                            <input
                                id="guest-password"
                                type="password"
                                autoComplete={isRegister ? "new-password" : "current-password"}
                                value={password}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    if (validationError) {
                                        setValidationError("");
                                    }
                                    if (inactiveAccountPrompt) {
                                        setInactiveAccountPrompt(false);
                                    }
                                }}
                                required
                            />
                            {isRegister && (
                                <p className="news-summary">
                                    At least 10 characters with 1 lowercase, 1 uppercase, and 1
                                    number.
                                </p>
                            )}
                        </div>

                        {displayedError && (
                            <p className="error-text" role="alert">
                                {displayedError}
                            </p>
                        )}

                        {!isRegister && inactiveAccountPrompt && (
                            <div className="ticker-card" style={{ marginBottom: "1rem" }}>
                                <p className="news-summary" style={{ marginBottom: "0.75rem" }}>
                                    Your account is currently inactive. Reactivate it now to restore
                                    access and sign back in.
                                </p>
                                <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={handleReactivateAccount}
                                    disabled={authLoading}
                                >
                                    {authLoading ? "Reactivating..." : "Reactivate Account"}
                                </button>
                            </div>
                        )}

                        <button type="submit" className="btn-primary" disabled={authLoading}>
                            {authLoading
                                ? isRegister
                                    ? "Creating account..."
                                    : "Signing in..."
                                : isRegister
                                  ? "Create Account"
                                  : "Sign In"}
                        </button>
                    </form>
                </section>

                <NewsFeed variant="market" limit={8} />
            </div>
        </main>
    );
}