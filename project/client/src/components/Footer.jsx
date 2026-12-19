/**
 * Shared footer rendered across guest and authenticated views for
 * Signal & Slate, providing static links for About, Terms of Use,
 * Disclaimer, and Privacy Policy.
 *
 * @module components/Footer
 */

import React from "react";

/**
 * Renders the application footer with static informational links.
 *
 * @returns {JSX.Element} Footer element.
 */
export function Footer() {
    return (
        <footer className="app-footer" aria-label="Site information">
            <div className="app-footer__inner">
                <div className="brand-lockup">
                    <img
                        src="../images/hex-logo.png"
                        alt=""
                        aria-hidden="true"
                        className="brand-lockup__logo"
                    />
                    <h1>Signal &amp; Slate</h1>
                </div>
                <nav className="app-footer__links" aria-label="Legal and information">
                    <a href="#about">About</a>
                    <a href="#terms">Terms of Use</a>
                    <a href="#disclaimer">Disclaimer</a>
                    <a href="#privacy">Privacy Policy</a>
                </nav>
            </div>
        </footer>
    );
}