/**
 * Express router for searching tradable common stocks, fetching stock details
 * via Finnhub, and querying Alpaca snapshots and market clock status.
 *
 * @module routes/marketRoutes
 */

const express = require("express");
const { query, validationResult } = require("express-validator");
const authenticateToken = require("../middleware/authenticateToken");
const normalizeExchange = require("../utils/normalizeExchange");
const { getMarketClock } = require("../services/alpacaMarketStatus");

const router = express.Router();

const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";

/**
 * Searches Finnhub for matching `"Common Stock"` symbols and returns normalized results
 * tailored for watchlist selection (`symbol`, `displaySymbol`, `description`, `type`).
 *
 * @route GET /api/market/search
 * @param {import("express").Request} req - Express request with `q` query parameter.
 * @param {import("express").Response} res - Express response returning `{ results }`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get(
    "/search",
    authenticateToken,
    [
        query("q")
            .trim()
            .notEmpty()
            .withMessage("Search query 'q' is required")
            .isLength({ min: 3, max: 64 })
            .withMessage("Search query 'q' must be between 3 and 64 characters")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            if (!process.env.FINNHUB_API_KEY) {
                const err = new Error("Missing FINNHUB_API_KEY");
                err.status = 500;
                return next(err);
            }

            const q = encodeURIComponent(req.query.q);
            const url = `${FINNHUB_BASE_URL}/search?q=${q}&exchange=US`;

            const response = await fetch(url, {
                headers: {
                    "X-Finnhub-Token": process.env.FINNHUB_API_KEY
                }
            });

            if (!response.ok) {
                const err = new Error(`Finnhub search failed with status ${response.status}`);
                err.status = response.status >= 500 ? 502 : response.status;
                return next(err);
            }

            const data = await response.json();
            const rawMatches = Array.isArray(data.result) ? data.result : [];

            const results = rawMatches
                .filter((item) => item && item.type === "Common Stock")
                .map((item) => ({
                    symbol: (item.symbol || "").toUpperCase(),
                    displaySymbol: (item.displaySymbol || item.symbol || "").toUpperCase(),
                    description: item.description || "",
                    type: item.type
                }));

            res.json({ results });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Fetches live quote pricing and company profile metadata (including normalized exchange)
 * when a user selects a ticker to inspect before adding it to their watchlist.
 *
 * @route GET /api/market/details
 * @param {import("express").Request} req - Express request with `symbol` query parameter.
 * @param {import("express").Response} res - Express response returning combined quote and profile/exchange data.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get(
    "/details",
    authenticateToken,
    [
        query("symbol")
            .trim()
            .notEmpty()
            .withMessage("Query parameter 'symbol' is required")
            .isLength({ max: 20 })
            .withMessage("Symbol is too long")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            if (!process.env.FINNHUB_API_KEY) {
                const err = new Error("Missing FINNHUB_API_KEY");
                err.status = 500;
                return next(err);
            }

            const symbol = encodeURIComponent(req.query.symbol.toUpperCase());
            const headers = { "X-Finnhub-Token": process.env.FINNHUB_API_KEY };

            const [quoteRes, profileRes] = await Promise.all([
                fetch(`${FINNHUB_BASE_URL}/quote?symbol=${symbol}`, { headers }),
                fetch(`${FINNHUB_BASE_URL}/stock/profile2?symbol=${symbol}`, { headers })
            ]);

            if (!quoteRes.ok || !profileRes.ok) {
                const status = !quoteRes.ok ? quoteRes.status : profileRes.status;
                const err = new Error(`Finnhub request failed with status ${status}`);
                err.status = status >= 500 ? 502 : status;
                return next(err);
            }

            const [quote, profile] = await Promise.all([
                quoteRes.json(),
                profileRes.json()
            ]);

            const rawExchange = typeof profile.exchange === "string" ? profile.exchange : "";

            res.json({
                symbol: (profile.ticker || req.query.symbol).toUpperCase(),
                name: profile.name || "",
                exchange: normalizeExchange(rawExchange),
                exchangeRaw: rawExchange,
                mic: profile.mic || "",
                currency: profile.currency || "",
                quote: {
                    current: quote.c ?? null,
                    change: quote.d ?? null,
                    percentChange: quote.dp ?? null,
                    high: quote.h ?? null,
                    low: quote.l ?? null,
                    open: quote.o ?? null,
                    previousClose: quote.pc ?? null,
                    timestamp: quote.t ?? null
                }
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Fetches US equity market clock status from Alpaca (`/v2/clock`), optionally
 * bypassing the service cache via `?refresh=true`.
 *
 * @route GET /api/market/clock
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response returning `{ clock }`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get(
    "/clock",
    authenticateToken,
    [
        query("refresh")
            .optional()
            .isIn(["true", "false", "1", "0"])
            .withMessage("Query parameter 'refresh' must be a boolean")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const forceRefresh =
                req.query.refresh === "true" || req.query.refresh === "1";

            const clock = await getMarketClock({ forceRefresh });
            res.json({ clock });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Fetches multi-symbol stock snapshots from Alpaca Market Data API v2
 * using a comma-separated `q` query parameter (for example, `?q=AAPL,KTOS`).
 *
 * @route GET /api/market/snapshots
 * @param {import("express").Request} req - Express request with comma-separated ticker list in `req.query.q`.
 * @param {import("express").Response} res - Express response returning `{ snapshots }` keyed by symbol.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get(
    "/snapshots",
    authenticateToken,
    [
        query("q")
            .trim()
            .notEmpty()
            .withMessage("Query parameter 'q' is required")
            .isLength({ max: 200 })
            .withMessage("Query parameter 'q' is too long")
            .custom((value) => {
                const symbols = value
                    .split(",")
                    .map((s) => s.trim().toUpperCase())
                    .filter(Boolean);

                if (symbols.length === 0) {
                    throw new Error("At least one valid ticker symbol is required in 'q'");
                }

                const validTickerPattern = /^[A-Z0-9.-]{1,15}$/;
                const hasInvalid = symbols.some((sym) => !validTickerPattern.test(sym));
                if (hasInvalid) {
                    throw new Error("One or more ticker symbols in 'q' have an invalid format");
                }

                return true;
            })
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const apiKey = process.env.ALPACA_API_KEY;
            const apiSecret = process.env.ALPACA_API_SECRET;

            if (!apiKey || !apiSecret) {
                const err = new Error("Missing ALPACA_API_KEY or ALPACA_API_SECRET");
                err.status = 500;
                return next(err);
            }

            const uniqueSymbols = [
                ...new Set(
                    req.query.q
                        .split(",")
                        .map((s) => s.trim().toUpperCase())
                        .filter(Boolean)
                )
            ];

            const url = new URL("https://data.alpaca.markets/v2/stocks/snapshots");
            url.searchParams.set("symbols", uniqueSymbols.join(","));
            url.searchParams.set("feed", "iex");

            const response = await fetch(url, {
                headers: {
                    "APCA-API-KEY-ID": apiKey,
                    "APCA-API-SECRET-KEY": apiSecret
                }
            });

            if (!response.ok) {
                const err = new Error(`Alpaca snapshots request failed with status ${response.status}`);
                err.status = response.status >= 500 ? 502 : response.status;
                return next(err);
            }

            const rawSnapshots = await response.json();
            const snapshots = {};

            for (const sym of uniqueSymbols) {
                const snap = rawSnapshots[sym];
                if (snap) {
                    const latestPrice =
                        snap.latestTrade?.p ?? snap.latestQuote?.ap ?? snap.dailyBar?.c ?? null;
                    const prevClose = snap.prevDailyBar?.c ?? null;
                    const change =
                        latestPrice !== null && prevClose !== null
                            ? Number((latestPrice - prevClose).toFixed(2))
                            : null;
                    const percentChange =
                        change !== null && prevClose
                            ? Number(((change / prevClose) * 100).toFixed(2))
                            : null;

                    snapshots[sym] = {
                        symbol: sym,
                        price: latestPrice,
                        change,
                        percentChange,
                        bid: snap.latestQuote?.bp ?? null,
                        ask: snap.latestQuote?.ap ?? null,
                        previousClose: prevClose,
                        dailyOpen: snap.dailyBar?.o ?? null,
                        dailyHigh: snap.dailyBar?.h ?? null,
                        dailyLow: snap.dailyBar?.l ?? null,
                        timestamp: snap.latestTrade?.t ?? snap.latestQuote?.t ?? null
                    };
                }
            }

            res.json({ snapshots });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;