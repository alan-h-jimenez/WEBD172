/**
 * Shared footer rendered across guest and authenticated views for
 * Signal & Slate, providing controls for About, Terms of Use,
 * Disclaimer, and Privacy Policy.
 *
 * @module components/Footer
 */

import React, { useState } from "react";
import { StaticPageModal } from "./StaticPageModal";

const FOOTER_ITEMS = [
    { key: "about", label: "About" },
    { key: "terms", label: "Terms of Use" },
    { key: "disclaimer", label: "Disclaimer" },
    { key: "privacy", label: "Privacy Policy" }
];

/**
 * Renders the application footer with buttons that open `StaticPageModal`.
 *
 * @returns {JSX.Element} Footer element.
 */
export function Footer() {
    const [activePage, setActivePage] = useState(null);

    return (
        <>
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
                        {FOOTER_ITEMS.map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                className="btn-pill"
                                onClick={() => setActivePage(item.key)}
                            >
                                {item.label}
                            </button>
                        ))}
                    </nav>
                </div>
            </footer>

            <StaticPageModal
                page={activePage}
                onClose={() => setActivePage(null)}
            />
        </>
    );
}