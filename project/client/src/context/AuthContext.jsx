/**
 * Top-level authentication context managing JWT token, current user profile,
 * profile hydration, login/reactivate/register/logout state transitions,
 * expiration tracking, and authenticated API request helpers.
 *
 * @module context/AuthContext
 */

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState
} from "react";
import { buildApiUrl } from "../config/api";

const AuthContext = createContext(null);
const EXPIRY_SKEW_MS = 5000;

/**
 * Safely parses JSON from a `Response` without throwing on non-JSON bodies.
 *
 * @param {Response} response - Fetch API response object.
 * @returns {Promise<Object>} Parsed JSON object or empty object.
 */
async function parseJsonSafe(response) {
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
        return {};
    }
    try {
        return await response.json();
    } catch {
        return {};
    }
}

/**
 * Extracts the JWT `exp` claim as epoch milliseconds for UX/expiry scheduling.
 * Does not verify signatures (the backend remains the authority).
 *
 * @param {string} token - JWT bearer token.
 * @returns {number | null} Expiration time in ms, or `null` if unavailable/malformed.
 */
function getTokenExpirationMs(token) {
    if (!token || typeof token !== "string") {
        return null;
    }

    const parts = token.split(".");
    if (parts.length !== 3) {
        return null;
    }

    try {
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
        const payload = JSON.parse(atob(padded));
        return typeof payload.exp === "number" ? payload.exp * 1000 : null;
    } catch {
        return null;
    }
}

/**
 * Extracts normalized profile fields from a user/profile payload.
 *
 * @param {Object | null | undefined} source - User or profile payload.
 * @returns {{ firstName: string, middleName: string, lastName: string }}
 */
function extractProfileFields(source) {
    const profile =
        source?.profile && typeof source.profile === "object" ? source.profile : source || {};
    return {
        firstName: typeof profile.firstName === "string" ? profile.firstName : "",
        middleName: typeof profile.middleName === "string" ? profile.middleName : "",
        lastName: typeof profile.lastName === "string" ? profile.lastName : ""
    };
}

/**
 * Merges `GET /api/users/profile` or update responses into a consistent user object.
 *
 * @param {Object} payload - Raw JSON response from user profile endpoint.
 * @param {Object | null} currentUser - Existing user object in AuthContext.
 * @returns {Object} Merged user object.
 */
export function normalizeUserPayload(payload, currentUser) {
    const rawUser = payload?.user && typeof payload.user === "object" ? payload.user : payload;
    const nextProfile = extractProfileFields(rawUser);
    const prevProfile = extractProfileFields(currentUser);

    return {
        ...(currentUser || {}),
        ...(rawUser && typeof rawUser === "object" ? rawUser : {}),
        id: rawUser?.id ?? rawUser?._id ?? currentUser?.id ?? currentUser?._id,
        email: rawUser?.email ?? currentUser?.email ?? "",
        profile: {
            ...prevProfile,
            ...(currentUser?.profile && typeof currentUser.profile === "object"
                ? currentUser.profile
                : {}),
            ...(rawUser?.profile && typeof rawUser.profile === "object" ? rawUser.profile : {}),
            firstName: nextProfile.firstName || prevProfile.firstName,
            middleName: nextProfile.middleName || prevProfile.middleName,
            lastName: nextProfile.lastName || prevProfile.lastName
        }
    };
}

/**
 * Provides authentication state and actions to the React tree.
 * Session state is kept in memory only (no `localStorage` persistence).
 *
 * @param {{ children: React.ReactNode }} props - Component children.
 * @returns {JSX.Element} Context provider element.
 */
export function AuthProvider({ children }) {
    const [token, setToken] = useState("");
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(false);
    const [profileLoading, setProfileLoading] = useState(false);
    const [authError, setAuthError] = useState("");
    const [sessionExpired, setSessionExpired] = useState(false);
    const [clockTick, setClockTick] = useState(0);

    const hydratedTokenRef = useRef("");
    const inflightProfileRef = useRef(null);

    const setSession = useCallback((nextToken, nextUser) => {
        setToken(nextToken || "");
        setUser(nextUser || null);
        hydratedTokenRef.current = "";
        inflightProfileRef.current = null;
        if (nextToken) {
            setSessionExpired(false);
        }
    }, []);

    const expireSession = useCallback(
        (message = "Your session expired. Please sign in again.") => {
            setSession("", null);
            setSessionExpired(true);
            setAuthError(message);
        },
        [setSession]
    );

    const logout = useCallback(() => {
        setSessionExpired(false);
        setAuthError("");
        setSession("", null);
    }, [setSession]);

    const clearSessionNotice = useCallback(() => {
        setSessionExpired(false);
    }, []);

    const updateUser = useCallback((nextUser) => {
        setUser(nextUser || null);
    }, []);

    const expiresAt = useMemo(() => getTokenExpirationMs(token), [token]);

    const isAuthenticated = useMemo(() => {
        void clockTick;
        if (!token) {
            return false;
        }
        if (expiresAt === null) {
            return true;
        }
        return Date.now() < expiresAt;
    }, [token, expiresAt, clockTick]);

    useEffect(() => {
        if (!token) {
            return;
        }

        if (expiresAt !== null) {
            const remainingMs = expiresAt - Date.now() - EXPIRY_SKEW_MS;
            if (remainingMs <= 0) {
                expireSession();
                return;
            }

            const timeoutId = setTimeout(() => {
                expireSession();
            }, remainingMs);

            return () => clearTimeout(timeoutId);
        }
    }, [token, expiresAt, expireSession]);

    useEffect(() => {
        if (!token) {
            return;
        }

        function handleVisibilityOrFocus() {
            if (document.visibilityState === "hidden") {
                return;
            }
            if (expiresAt !== null && Date.now() >= expiresAt - EXPIRY_SKEW_MS) {
                expireSession();
            } else {
                setClockTick((tick) => tick + 1);
            }
        }

        window.addEventListener("focus", handleVisibilityOrFocus);
        document.addEventListener("visibilitychange", handleVisibilityOrFocus);

        return () => {
            window.removeEventListener("focus", handleVisibilityOrFocus);
            document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
        };
    }, [token, expiresAt, expireSession]);

    const login = useCallback(
        async (email, password) => {
            setAuthLoading(true);
            setAuthError("");
            setSessionExpired(false);

            try {
                const response = await fetch(buildApiUrl("/api/users/login"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email, password })
                });

                const data = await parseJsonSafe(response);
                if (!response.ok) {
                    const message = data.message || "Invalid email or password";
                    setAuthError(message);
                    return { ok: false, status: response.status, message };
                }

                setSession(data.token || "", data.user || { email: email.trim() });
                return { ok: true, status: response.status };
            } catch (err) {
                const message = err.message || "Unable to reach authentication server";
                setAuthError(message);
                return { ok: false, status: 0, message };
            } finally {
                setAuthLoading(false);
            }
        },
        [setSession]
    );

    const reactivate = useCallback(
        async (email, password) => {
            setAuthLoading(true);
            setAuthError("");
            setSessionExpired(false);

            const trimmedEmail = email.trim();

            try {
                const response = await fetch(buildApiUrl("/api/users/reactivate"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: trimmedEmail, password })
                });

                const data = await parseJsonSafe(response);
                if (!response.ok) {
                    const message = data.message || "Unable to reactivate account";
                    setAuthError(message);
                    return { ok: false, status: response.status, message };
                }

                setSession(data.token || "", data.user || { email: trimmedEmail });
                return { ok: true, status: response.status };
            } catch (err) {
                const message = err.message || "Unable to reach authentication server";
                setAuthError(message);
                return { ok: false, status: 0, message };
            } finally {
                setAuthLoading(false);
            }
        },
        [setSession]
    );

    const register = useCallback(
        async ({ email, password, profile }) => {
            setAuthLoading(true);
            setAuthError("");
            setSessionExpired(false);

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

                const data = await parseJsonSafe(response);
                if (!response.ok) {
                    const message = data.message || "Unable to create account";
                    setAuthError(message);
                    return { ok: false, status: response.status, message };
                }

                if (data.token) {
                    setSession(
                        data.token,
                        data.user || {
                            email: requestBody.email,
                            profile: cleanedProfile
                        }
                    );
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
        [login, setSession]
    );

    const authFetch = useCallback(
        async (url, options = {}) => {
            if (!token) {
                const err = new Error("Authentication required");
                err.status = 401;
                throw err;
            }

            if (expiresAt !== null && Date.now() >= expiresAt - EXPIRY_SKEW_MS) {
                expireSession();
                const err = new Error("Session expired. Please sign in again.");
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
                const data = await parseJsonSafe(response.clone());
                expireSession(data.message || "Your session expired. Please sign in again.");
            }

            return response;
        },
        [token, expiresAt, expireSession]
    );

    const refreshProfile = useCallback(
        async ({ force = false } = {}) => {
            if (!token) {
                return null;
            }

            if (!force && hydratedTokenRef.current === token && user?.profile?.firstName) {
                return user;
            }

            if (inflightProfileRef.current) {
                return inflightProfileRef.current;
            }

            setProfileLoading(true);
            const request = (async () => {
                try {
                    const res = await authFetch(buildApiUrl("/api/users/profile"));
                    const data = await parseJsonSafe(res);
                    if (!res.ok) {
                        const err = new Error(data.message || "Failed to load account details");
                        err.status = res.status;
                        throw err;
                    }

                    hydratedTokenRef.current = token;
                    let merged = null;
                    setUser((prev) => {
                        merged = normalizeUserPayload(data, prev);
                        return merged;
                    });
                    return merged;
                } finally {
                    inflightProfileRef.current = null;
                    setProfileLoading(false);
                }
            })();

            inflightProfileRef.current = request;
            return request;
        },
        [token, user, authFetch]
    );

    useEffect(() => {
        if (!isAuthenticated || hydratedTokenRef.current === token) {
            return;
        }
        refreshProfile().catch(() => {
            // 401s are handled by authFetch; component views handle display errors on retry
        });
    }, [isAuthenticated, token, refreshProfile]);

    const value = useMemo(
        () => ({
            token,
            user,
            isAuthenticated,
            sessionExpired,
            authLoading,
            profileLoading,
            authError,
            login,
            reactivate,
            register,
            logout,
            clearSessionNotice,
            updateUser,
            refreshProfile,
            authFetch
        }),
        [
            token,
            user,
            isAuthenticated,
            sessionExpired,
            authLoading,
            profileLoading,
            authError,
            login,
            reactivate,
            register,
            logout,
            clearSessionNotice,
            updateUser,
            refreshProfile,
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