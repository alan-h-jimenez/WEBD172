/**
 * Account management panel organized into separate sections for profile name
 * details, login email, password changes, and account deactivation.
 *
 * @module components/AccountPanel
 */

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { buildApiUrl } from "../config/api";

const MIN_PASSWORD_LENGTH = 10;

/**
 * Validates new password strength rules: at least 10 characters, with at least
 * one lowercase letter, one uppercase letter, and one digit.
 *
 * @param {string} password - Candidate new password.
 * @returns {string} Error message if invalid, otherwise empty string.
 */
function validateNewPassword(password) {
    if (password.length < MIN_PASSWORD_LENGTH) {
        return `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
    }
    if (!/[a-z]/.test(password)) {
        return "New password must include at least one lowercase letter.";
    }
    if (!/[A-Z]/.test(password)) {
        return "New password must include at least one uppercase letter.";
    }
    if (!/\d/.test(password)) {
        return "New password must include at least one number.";
    }
    return "";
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
        firstName: profile.firstName || "",
        middleName: profile.middleName || "",
        lastName: profile.lastName || ""
    };
}

/**
 * Normalizes `GET /api/users/profile` or update responses into a consistent user object.
 *
 * @param {Object} payload - Raw JSON response from user profile endpoint.
 * @param {Object | null} currentUser - Existing user object in AuthContext.
 * @returns {Object} Merged user object.
 */
function normalizeUserPayload(payload, currentUser) {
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
            middleName:
                nextProfile.middleName !== undefined
                    ? nextProfile.middleName
                    : prevProfile.middleName,
            lastName: nextProfile.lastName || prevProfile.lastName
        }
    };
}

/**
 * Renders segmented account settings: Profile Information, Email, Password,
 * and Account Deactivation with automatic sign-out.
 *
 * @returns {JSX.Element} Account settings view.
 */
export function AccountPanel() {
    const { user, updateUser, logout, authFetch } = useAuth();

    // 1. Profile name state
    const initialProfile = extractProfileFields(user);
    const [firstName, setFirstName] = useState(initialProfile.firstName);
    const [middleName, setMiddleName] = useState(initialProfile.middleName);
    const [lastName, setLastName] = useState(initialProfile.lastName);
    const [loadingProfile, setLoadingProfile] = useState(true);
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileStatus, setProfileStatus] = useState("");
    const [profileError, setProfileError] = useState("");

    // 2. Email update state (password fields stay intentionally blank)
    const [email, setEmail] = useState(user?.email || "");
    const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
    const [savingEmail, setSavingEmail] = useState(false);
    const [emailStatus, setEmailStatus] = useState("");
    const [emailError, setEmailError] = useState("");

    // 3. Password update state (password fields stay intentionally blank)
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordStatus, setPasswordStatus] = useState("");
    const [passwordError, setPasswordError] = useState("");

    // 4. Deactivate account state
    const [deleteConfirmText, setDeleteConfirmText] = useState("");
    const [deletingAccount, setDeletingAccount] = useState(false);
    const [deleteError, setDeleteError] = useState("");

    const syncFormFields = useCallback((sourceUser) => {
        const nextProfile = extractProfileFields(sourceUser);
        setFirstName(nextProfile.firstName);
        setMiddleName(nextProfile.middleName);
        setLastName(nextProfile.lastName);
        setEmail(sourceUser?.email || "");
    }, []);

    useEffect(() => {
        syncFormFields(user);
    }, [user, syncFormFields]);

    useEffect(() => {
        let active = true;

        async function fetchCurrentProfile() {
            setLoadingProfile(true);
            try {
                const res = await authFetch(buildApiUrl("/api/users/profile"));
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(data.message || "Failed to load account details");
                }

                if (!active) return;
                const normalized = normalizeUserPayload(data, user);
                syncFormFields(normalized);
                updateUser?.(normalized);
            } catch (err) {
                if (active && err.status !== 401) {
                    setProfileError(err.message || "Unable to load account details");
                }
            } finally {
                if (active) {
                    setLoadingProfile(false);
                }
            }
        }

        fetchCurrentProfile();
        return () => {
            active = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authFetch, syncFormFields, updateUser]);

    async function handleProfileSubmit(e) {
        e.preventDefault();
        if (savingProfile) return;

        const trimmedFirst = firstName.trim();
        const trimmedMiddle = middleName.trim();
        const trimmedLast = lastName.trim();

        if (!trimmedFirst || !trimmedLast) {
            setProfileError("First name and last name are required.");
            return;
        }

        setSavingProfile(true);
        setProfileError("");
        setProfileStatus("");

        const payload = {
            firstName: trimmedFirst,
            lastName: trimmedLast,
            middleName: trimmedMiddle
        };

        try {
            const res = await authFetch(buildApiUrl("/api/users/profile"), {
                method: "PUT",
                body: JSON.stringify(payload)
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || "Failed to update profile");
            }

            const mergedUser = normalizeUserPayload(data, {
                ...user,
                profile: {
                    ...(user?.profile && typeof user.profile === "object" ? user.profile : {}),
                    firstName: trimmedFirst,
                    middleName: trimmedMiddle,
                    lastName: trimmedLast
                }
            });

            syncFormFields(mergedUser);
            updateUser?.(mergedUser);
            setProfileStatus("Profile details saved.");
        } catch (err) {
            if (err.status !== 401) {
                setProfileError(err.message || "Unable to update profile");
            }
        } finally {
            setSavingProfile(false);
        }
    }

    async function handleEmailSubmit(e) {
        e.preventDefault();
        if (savingEmail) return;

        const trimmedEmail = email.trim();
        if (!trimmedEmail || !emailCurrentPassword) {
            setEmailError("Enter your new email address and current password.");
            return;
        }

        setSavingEmail(true);
        setEmailError("");
        setEmailStatus("");

        try {
            const res = await authFetch(buildApiUrl("/api/users/email"), {
                method: "PATCH",
                body: JSON.stringify({
                    email: trimmedEmail,
                    currentPassword: emailCurrentPassword
                })
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || "Failed to update email address");
            }

            const mergedUser = normalizeUserPayload(data, {
                ...user,
                email: trimmedEmail
            });

            syncFormFields(mergedUser);
            updateUser?.(mergedUser);
            setEmailCurrentPassword("");
            setEmailStatus("Login email updated.");
        } catch (err) {
            if (err.status !== 401) {
                setEmailError(err.message || "Unable to update email address");
            }
        } finally {
            setSavingEmail(false);
        }
    }

    async function handlePasswordSubmit(e) {
        e.preventDefault();
        if (savingPassword) return;

        if (!currentPassword) {
            setPasswordError("Please enter your current password.");
            return;
        }

        const strengthError = validateNewPassword(newPassword);
        if (strengthError) {
            setPasswordError(strengthError);
            return;
        }

        if (newPassword !== confirmPassword) {
            setPasswordError("New password and confirmation do not match.");
            return;
        }

        setSavingPassword(true);
        setPasswordError("");
        setPasswordStatus("");

        try {
            const res = await authFetch(buildApiUrl("/api/users/password"), {
                method: "PATCH",
                body: JSON.stringify({
                    currentPassword,
                    newPassword
                })
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || "Failed to update password");
            }

            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setPasswordStatus("Password updated.");
        } catch (err) {
            if (err.status !== 401) {
                setPasswordError(err.message || "Unable to update password");
            }
        } finally {
            setSavingPassword(false);
        }
    }

    async function handleDeleteAccount(e) {
        e.preventDefault();
        if (deletingAccount) return;

        if (deleteConfirmText.trim() !== "DELETE") {
            setDeleteError('Type "DELETE" in uppercase to confirm account deactivation.');
            return;
        }

        setDeletingAccount(true);
        setDeleteError("");

        try {
            const res = await authFetch(buildApiUrl("/api/users/deactivate"), {
                method: "PATCH"
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.message || "Failed to deactivate account");
            }

            logout();
        } catch (err) {
            if (err.status !== 401) {
                setDeleteError(err.message || "Unable to deactivate account");
            }
        } finally {
            setDeletingAccount(false);
        }
    }

    return (
        <div className="watchlist-layout">
            {/* Section 1: Profile Name Fields */}
            <section className="surface-card" aria-labelledby="profile-heading">
                <h2 id="profile-heading">Profile Information</h2>
                <p className="news-summary" style={{ marginBottom: "1rem" }}>
                    {loadingProfile
                        ? "Loading your saved profile details..."
                        : "Update your name details for Signal & Slate."}
                </p>

                <form onSubmit={handleProfileSubmit}>
                    <div className="field">
                        <label htmlFor="account-first-name">First Name</label>
                        <input
                            id="account-first-name"
                            type="text"
                            autoComplete="given-name"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="field">
                        <label htmlFor="account-middle-name">Middle Name (Optional)</label>
                        <input
                            id="account-middle-name"
                            type="text"
                            autoComplete="additional-name"
                            value={middleName}
                            onChange={(e) => setMiddleName(e.target.value)}
                        />
                    </div>

                    <div className="field">
                        <label htmlFor="account-last-name">Last Name</label>
                        <input
                            id="account-last-name"
                            type="text"
                            autoComplete="family-name"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            required
                        />
                    </div>

                    {profileError && (
                        <p className="error-text" role="alert">
                            {profileError}
                        </p>
                    )}

                    {profileStatus && (
                        <p className="news-summary" role="status">
                            {profileStatus}
                        </p>
                    )}

                    <button type="submit" className="btn-primary" disabled={savingProfile}>
                        {savingProfile ? "Saving Profile..." : "Save Profile"}
                    </button>
                </form>
            </section>

            {/* Section 2: Login Email */}
            <section className="surface-card" aria-labelledby="email-heading">
                <h2 id="email-heading">Login Email</h2>
                <p className="news-summary" style={{ marginBottom: "1rem" }}>
                    Your email address is used to sign in to your account.
                </p>

                <form onSubmit={handleEmailSubmit}>
                    <div className="field">
                        <label htmlFor="account-email">Email Address</label>
                        <input
                            id="account-email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="field">
                        <label htmlFor="account-email-password">Current Password</label>
                        <input
                            id="account-email-password"
                            type="password"
                            autoComplete="current-password"
                            value={emailCurrentPassword}
                            onChange={(e) => setEmailCurrentPassword(e.target.value)}
                            required
                        />
                    </div>

                    {emailError && (
                        <p className="error-text" role="alert">
                            {emailError}
                        </p>
                    )}

                    {emailStatus && (
                        <p className="news-summary" role="status">
                            {emailStatus}
                        </p>
                    )}

                    <button type="submit" className="btn-primary" disabled={savingEmail}>
                        {savingEmail ? "Updating Email..." : "Update Email"}
                    </button>
                </form>
            </section>

            {/* Section 3: Password */}
            <section className="surface-card" aria-labelledby="password-heading">
                <h2 id="password-heading">Change Password</h2>
                <p className="news-summary" style={{ marginBottom: "1rem" }}>
                    Use at least 10 characters with 1 lowercase letter, 1 uppercase letter, and 1
                    number.
                </p>

                <form onSubmit={handlePasswordSubmit}>
                    <div className="field">
                        <label htmlFor="account-current-password">Current Password</label>
                        <input
                            id="account-current-password"
                            type="password"
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            required
                        />
                    </div>

                    <div className="field">
                        <label htmlFor="account-new-password">New Password</label>
                        <input
                            id="account-new-password"
                            type="password"
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            required
                        />
                    </div>

                    <div className="field">
                        <label htmlFor="account-confirm-password">Confirm New Password</label>
                        <input
                            id="account-confirm-password"
                            type="password"
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                        />
                    </div>

                    {passwordError && (
                        <p className="error-text" role="alert">
                            {passwordError}
                        </p>
                    )}

                    {passwordStatus && (
                        <p className="news-summary" role="status">
                            {passwordStatus}
                        </p>
                    )}

                    <button type="submit" className="btn-primary" disabled={savingPassword}>
                        {savingPassword ? "Updating Password..." : "Update Password"}
                    </button>
                </form>
            </section>

            {/* Section 4: Danger Zone - Deactivate Account */}
            <section className="surface-card" aria-labelledby="delete-account-heading">
                <h2 id="delete-account-heading">Deactivate Account</h2>
                <p className="news-summary" style={{ marginBottom: "1rem" }}>
                    Deactivating marks your account inactive and signs you out immediately. You can
                    reactivate your account before it is permanently deleted in 6 months.
                </p>

                <form onSubmit={handleDeleteAccount}>
                    <div className="field">
                        <label htmlFor="account-delete-confirm">
                            Type <strong>DELETE</strong> to confirm
                        </label>
                        <input
                            id="account-delete-confirm"
                            type="text"
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            placeholder="DELETE"
                        />
                    </div>

                    {deleteError && (
                        <p className="error-text" role="alert">
                            {deleteError}
                        </p>
                    )}

                    <button
                        type="submit"
                        className="btn-pill"
                        disabled={deletingAccount}
                        style={{ color: "var(--danger-text)", borderColor: "var(--danger-text)" }}
                    >
                        {deletingAccount ? "Deactivating Account..." : "Deactivate Account"}
                    </button>
                </form>
            </section>
        </div>
    );
}