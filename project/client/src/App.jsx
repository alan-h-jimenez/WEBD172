/**
 * Top-level React application switching between the unauthenticated
 * guest view (login + general market news) and the authenticated
 * research workspace.
 *
 * @module App
 */

import React, { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { GuestLandingView } from "./components/GuestLandingView";
import { AuthenticatedWorkspace } from "./components/AuthenticatedWorkspace";

function AppContent() {
    const { isAuthenticated } = useAuth();
    return isAuthenticated ? <AuthenticatedWorkspace /> : <GuestLandingView />;
}

export default function App() {
    return (
        <AuthProvider>
            <AppContent />
        </AuthProvider>
    );
}