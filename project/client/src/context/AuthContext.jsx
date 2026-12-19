/**
 * Top-level authentication context managing JWT token, current user profile,
 * login/logout state transitions, and authenticated API request helpers.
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
 * (`login`, `logout`, `authFetch`) to the React component tree.
 *
 * @param {{ children: React.ReactNode }} props - Component children.
 * @returns {JSX.Element} Context provider element.
 */
export function AuthProvider({ children }) {
    const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY) || "");
    const [user, setUser] = useState(() => loadStoredUser());
    const [authLoading, setAuthLoading] = useState(false);
    const [authError, setAuthError] = useState("");

    const logout = useCallback(() => {
        setToken("");
        setUser(null);
        setAuthError("");
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);
    }, []);

    const updateUser = useCallback((nextUser) => {
        setUser(nextUser || null);
        if (nextUser) {
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
        } else {
            localStorage.removeItem(USER_STORAGE_KEY);
        }
    }, []);

    const login = useCallback(async (email, password) => {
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
                return { ok: false, message };
            }

            const nextToken = data.token || "";
            const nextUser = data.user || null;

            setToken(nextToken);
            setUser(nextUser);
            localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
            if (nextUser) {
                localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
            } else {
                localStorage.removeItem(USER_STORAGE_KEY);
            }

            return { ok: true };
        } catch (err) {
            const message = err.message || "Unable to reach authentication server";
            setAuthError(message);
            return { ok: false, message };
        } finally {
            setAuthLoading(false);
        }
    }, []);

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
            logout,
            authFetch
        }),
        [token, user, authLoading, authError, login, logout, authFetch]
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