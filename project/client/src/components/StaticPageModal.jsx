/**
 * Modal dialog for displaying structured static informational pages (About,
 * Terms of Use, Disclaimer, and Privacy Policy) for Signal & Slate.
 *
 * @module components/StaticPageModal
 */

import React, { useEffect } from "react";
import { createPortal } from "react-dom";

const STATIC_PAGES = {
    about: {
        title: "About Signal & Slate",
        lastUpdated: "December 20, 2026",
        intro: "Signal & Slate is a market research and watchlist application built to help users monitor equities, review market news, and organize research notes in one workspace.",
        sections: [
            {
                heading: "1. Purpose of the Service",
                paragraphs: [
                    "Signal & Slate provides tools to manage a personal stock watchlist, inspect market snapshot figures, read general and watchlist-related news headlines, and record research notes tied to specific ticker symbols and exchanges."
                ]
            },
            {
                heading: "2. Core Features",
                bullets: [
                    "Watchlist Management: Track symbols and associated exchanges across your workspace.",
                    "Market Snapshots & News: View pricing metrics and headlines from integrated market and news data sources.",
                    "Research Notes: Create, view, and delete notes attached to tickers for ongoing reference."
                ]
            },
            {
                heading: "3. Informational Scope",
                paragraphs: [
                    "Signal & Slate is designed as a research and organization utility rather than a brokerage, trade execution platform, or licensed financial advisory service."
                ]
            }
        ]
    },
    terms: {
        title: "Terms of Use",
        lastUpdated: "December 20, 2026",
        intro: 'Please read these Terms of Use ("Terms") carefully before using the Signal & Slate application ("the Service").',
        sections: [
            {
                heading: "1. Acceptance of Terms",
                paragraphs: [
                    "By accessing or using the Service, you agree to be bound by these Terms and all applicable laws and regulations. If you disagree with any part of the Terms, you may not access or use the Service."
                ]
            },
            {
                heading: "2. Use of the Service",
                paragraphs: [
                    "Signal & Slate is an application designed to help users track stock tickers, view market snapshots and news, and maintain research notes. You agree to use the Service only for lawful purposes and in a way that does not infringe the rights of, restrict, or inhibit anyone else's use and enjoyment of the Service."
                ]
            },
            {
                heading: "3. User Content and Data",
                paragraphs: [
                    'All data related to your watchlist selections and research notes ("User Data") is stored on our backend servers.'
                ],
                bullets: [
                    "Ownership: You retain all ownership rights to your User Data.",
                    "License: You grant Signal & Slate a limited, non-exclusive, non-transferable right to use, host, and display your User Data solely for the purpose of operating and providing the Service to you."
                ]
            },
            {
                heading: "4. Intellectual Property",
                paragraphs: [
                    "The design, logos, application code, and all other proprietary elements of Signal & Slate are the exclusive property of the Service provider. You may not copy, modify, distribute, sell, or lease any part of our Service or included software, nor may you reverse engineer or attempt to extract the source code of that software."
                ]
            },
            {
                heading: "5. Termination",
                paragraphs: [
                    "We may terminate or suspend your access to the Service immediately, without prior notice or liability, for any reason whatsoever, including without limitation if you breach the Terms."
                ]
            },
            {
                heading: "6. Limitation of Liability",
                paragraphs: [
                    'The Service is provided "as is" without warranty of any kind. In no event shall Signal & Slate be liable for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, data, or goodwill, arising from your use of the Service.'
                ]
            }
        ]
    },
    disclaimer: {
        title: "Disclaimer",
        lastUpdated: "December 20, 2026",
        intro: "This Disclaimer outlines important limitations regarding market information, news content, and research notes displayed in Signal & Slate.",
        sections: [
            {
                heading: "1. Not Financial or Investment Advice",
                paragraphs: [
                    "All content, market data, snapshots, and headlines provided through Signal & Slate are for informational and educational purposes only. Nothing on the Service constitutes investment, financial, trading, legal, or tax advice, nor a recommendation or solicitation to buy, sell, or hold any security."
                ]
            },
            {
                heading: "2. Market Data Accuracy and Delays",
                paragraphs: [
                    "Prices, quotes, trading volumes, and news items are sourced from third-party market and news providers and may be delayed, incomplete, inaccurate, or subject to revision without notice."
                ]
            },
            {
                heading: "3. Independent Responsibility",
                paragraphs: [
                    "You are solely responsible for evaluating any security or financial decision and should consult a qualified financial or tax advisor before making investment decisions."
                ]
            }
        ]
    },
    privacy: {
        title: "Privacy Policy",
        lastUpdated: "December 20, 2026",
        intro: "This Privacy Policy explains how Signal & Slate handles information when you use our application.",
        sections: [
            {
                heading: "1. Information We Collect",
                paragraphs: [
                    "We prioritize your privacy. Signal & Slate collects the following information solely to provide the core functionality of the Service:"
                ],
                bullets: [
                    "Authentication Data: We store account identifiers and authentication tokens to identify you and protect access to your account.",
                    "User Content: This includes the watchlist symbols/exchanges you save and the research notes (titles, exchanges, symbols, and note content) you create. This data is required for the Service to operate."
                ]
            },
            {
                heading: "2. Cookies and Tracking",
                paragraphs: [
                    "Signal & Slate does not use advertising trackers or behavioral profiling tools to monitor your activity across other websites."
                ]
            },
            {
                heading: "3. Data Storage and Security",
                bullets: [
                    "All User Content (watchlist items and research notes) is stored in our backend database.",
                    "We take reasonable measures to protect your information from unauthorized access, disclosure, alteration, or destruction. However, no method of transmission over the Internet or method of electronic storage is 100% secure."
                ]
            },
            {
                heading: "4. Data Sharing and Disclosure",
                paragraphs: [
                    "We do not sell, trade, or otherwise transfer your personally identifiable information or User Content to outside parties. We will only disclose your data if required to do so by law or in response to valid requests by public authorities (such as a court or government agency)."
                ]
            }
        ]
    }
};

/**
 * Renders a modal for the selected static page key (`"about"`, `"terms"`,
 * `"disclaimer"`, or `"privacy"`).
 *
 * @param {Object} props Component props.
 * @param {"about" | "terms" | "disclaimer" | "privacy" | null} props.page Active static page key.
 * @param {() => void} props.onClose Callback to close the modal.
 * @returns {React.ReactPortal | null}
 */
export function StaticPageModal({ page, onClose }) {
    useEffect(() => {
        if (!page) return;

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                onClose?.();
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [page, onClose]);

    const content = page ? STATIC_PAGES[page] : null;
    if (!content || typeof document === "undefined") {
        return null;
    }

    const headingId = `static-page-title-${page}`;

    return createPortal(
        <div
            className="note-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            onClick={() => onClose?.()}
        >
            <div
                className="note-modal-card"
                style={{ maxWidth: "680px" }}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="news-toolbar">
                    <div>
                        <h3 id={headingId}>{content.title}</h3>
                        {content.lastUpdated && (
                            <p className="news-summary">Last Updated: {content.lastUpdated}</p>
                        )}
                    </div>

                    <button
                        type="button"
                        className="btn-pill"
                        onClick={onClose}
                        aria-label={`Close ${content.title}`}
                    >
                        Close
                    </button>
                </div>

                {content.intro && (
                    <p className="news-summary" style={{ marginTop: "0.5rem" }}>
                        {content.intro}
                    </p>
                )}

                {content.sections?.map((section) => (
                    <section
                        key={section.heading}
                        style={{ marginTop: "1rem" }}
                    >
                        <h4>{section.heading}</h4>

                        {section.paragraphs?.map((text, idx) => (
                            <p
                                key={idx}
                                className="news-summary"
                                style={{ marginTop: "0.4rem" }}
                            >
                                {text}
                            </p>
                        ))}

                        {section.bullets && section.bullets.length > 0 && (
                            <ul className="news-summary" style={{ marginTop: "0.4rem", paddingLeft: "1.25rem" }}>
                                {section.bullets.map((item, idx) => (
                                    <li key={idx} style={{ marginTop: "0.25rem" }}>
                                        {item}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                ))}
            </div>
        </div>,
        document.body
    );
}