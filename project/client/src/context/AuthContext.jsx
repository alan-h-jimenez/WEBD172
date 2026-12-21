/**
 * Top-level authentication context managing JWT token, current user profile,
 * login/reactivate/register/logout state transitions, and authenticated API request helpers.
 *
 * @module context/AuthContext
 */

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { buildApiUrl } from "../config/api";

const AuthContext = createContext(null);

const TOKEN_STORAGE_KEY = "stock_research_token";
const USER_STORAGE_KEY = "stock_research_user";

/**
 * Safely reads and parses stored user profile JSON from `localStorage`.
 *
 * @returns {Object | null} Stored user object or `null` if unavailable/corrupt.
 */
function loadStoredUser() {
    try {
        const raw = localStorage.getItem(USER_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

/**
 * Provides authentication state (`token`, `user`, `isAuthenticated`) and actions
 * (`login`, `reactivate`, `register`, `logout`, `updateUser`, `authFetch`) to the React tree.
 *
 * @param {{ children: React.ReactNode }} props - Component children.
 * @returns {JSX.Element} Context provider element.
 */
export function AuthProvider({ children }) {
    const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY) || "");
    const [user, setUser] = useState(() => loadStoredUser());
    const [authLoading, setAuthLoading] = useState(false);
    const [authError, setAuthError] = useState("");

    const persistSession = useCallback((nextToken, nextUser) => {
        setToken(nextToken || "");
        setUser(nextUser || null);

        if (nextToken) {
            localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
        } else {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
        }

        if (nextUser) {
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
        } else {
            localStorage.removeItem(USER_STORAGE_KEY);
        }
    }, []);

    const logout = useCallback(() => {
        setAuthError("");
        persistSession("", null);
    }, [persistSession]);

    const updateUser = useCallback(
        (nextUser) => {
            persistSession(token, nextUser || null);
        },
        [persistSession, token]
    );

    const login = useCallback(
        async (email, password) => {
            setAuthLoading(true);
            setAuthError("");

            try {
                const response = await fetch(buildApiUrl("/api/users/login"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email, password })
                });

                const data = await response.json();
                if (!response.ok) {
                    const message = data.message || "Invalid email or password";
                    setAuthError(message);
                    return { ok: false, status: response.status, message };
                }

                persistSession(data.token || "", data.user || null);
                return { ok: true, status: response.status };
            } catch (err) {
                const message = err.message || "Unable to reach authentication server";
                setAuthError(message);
                return { ok: false, status: 0, message };
            } finally {
                setAuthLoading(false);
            }
        },
        [persistSession]
    );

    const reactivate = useCallback(
        async (email, password) => {
            setAuthLoading(true);
            setAuthError("");

            const trimmedEmail = email.trim();

            try {
                const response = await fetch(buildApiUrl("/api/users/reactivate"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: trimmedEmail, password })
                });

                const data = await response.json();
                if (!response.ok) {
                    const message = data.message || "Unable to reactivate account";
                    setAuthError(message);
                    return { ok: false, status: response.status, message };
                }

                persistSession(data.token || "", data.user || { email: trimmedEmail });
                return { ok: true, status: response.status };
            } catch (err) {
                const message = err.message || "Unable to reach authentication server";
                setAuthError(message);
                return { ok: false, status: 0, message };
            } finally {
                setAuthLoading(false);
            }
        },
        [persistSession]
    );

    const register = useCallback(
        async ({ email, password, profile }) => {
            setAuthLoading(true);
            setAuthError("");

            const cleanedProfile = {
                firstName: profile?.firstName?.trim() || "",
                lastName: profile?.lastName?.trim() || ""
            };
            const trimmedMiddle = profile?.middleName?.trim() || "";
            if (trimmedMiddle) {
                cleanedProfile.middleName = trimmedMiddle;
            }

            const requestBody = {
                email: email.trim(),
                password,
                profile: cleanedProfile
            };

            try {
                const response = await fetch(buildApiUrl("/api/users/register"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody)
                });

                const data = await response.json();
                if (!response.ok) {
                    const message = data.message || "Unable to create account";
                    setAuthError(message);
                    return { ok: false, status: response.status, message };
                }

                if (data.token) {
                    persistSession(data.token, data.user || {
                        email: requestBody.email,
                        profile: cleanedProfile
                    });
                    return { ok: true, status: response.status, signedIn: true };
                }

                return await login(requestBody.email, password);
            } catch (err) {
                const message = err.message || "Unable to reach authentication server";
                setAuthError(message);
                return { ok: false, status: 0, message };
            } finally {
                setAuthLoading(false);
            }
        },
        [login, persistSession]
    );

    const authFetch = useCallback(
        async (url, options = {}) => {
            if (!token) {
                const err = new Error("Authentication required");
                err.status = 401;
                throw err;
            }

            const headers = new Headers(options.headers || {});
            headers.set("Authorization", `Bearer ${token}`);
            if (options.body && !headers.has("Content-Type")) {
                headers.set("Content-Type", "application/json");
            }

            const response = await fetch(url, {
                ...options,
                headers
            });

            if (response.status === 401) {
                logout();
            }

            return response;
        },
        [token, logout]
    );

    const value = useMemo(
        () => ({
            token,
            user,
            isAuthenticated: Boolean(token),
            authLoading,
            authError,
            login,
            reactivate,
            register,
            logout,
            updateUser,
            authFetch
        }),
        [
            token,
            user,
            authLoading,
            authError,
            login,
            reactivate,
            register,
            logout,
            updateUser,
            authFetch
        ]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook to consume `AuthContext` inside components and custom hooks.
 *
 * @returns {Object} Authentication state and helper methods.
 */
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}