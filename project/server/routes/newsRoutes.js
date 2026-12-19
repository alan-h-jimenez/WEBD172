/**
 * Express router for general market news (public) and watchlist
 * company news (authenticated), backed by `services/finnhubNewsService`.
 *
 * @module routes/newsRoutes
 */

const express = require("express");
const { query, validationResult } = require("express-validator");

const authenticateToken = require("../middleware/authenticateToken");
const User = require("../models/User");
const {
    getGeneralMarketNews,
    getWatchlistCompanyNews
} = require("../services/finnhubNewsService");

const router = express.Router();

const ALLOWED_CATEGORIES = ["general", "forex", "crypto", "merger"];

/**
 * Fetches general market news headlines without requiring authentication.
 *
 * @route GET /api/news
 */
router.get(
    "/",
    [
        query("category")
            .optional()
            .trim()
            .toLowerCase()
            .isIn(ALLOWED_CATEGORIES)
            .withMessage(`Category must be one of: ${ALLOWED_CATEGORIES.join(", ")}`),
        query("limit")
            .optional()
            .isInt({ min: 1, max: 30 })
            .withMessage("Limit must be an integer between 1 and 30")
            .toInt()
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const category = req.query.category || "general";
            const limit = req.query.limit || 8;
            const news = await getGeneralMarketNews({ category, limit });

            res.json({
                category,
                news
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Fetches company news for the authenticated user's watchlist symbols
 * or for an explicit comma-separated `?q=` ticker list.
 *
 * @route GET /api/news/watchlist
 */
router.get(
    "/watchlist",
    authenticateToken,
    [
        query("q")
            .optional()
            .trim()
            .isLength({ max: 200 })
            .withMessage("Query parameter 'q' is too long"),
        query("limit")
            .optional()
            .isInt({ min: 1, max: 30 })
            .withMessage("Limit must be an integer between 1 and 30")
            .toInt()
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            let symbols = [];
            if (typeof req.query.q === "string" && req.query.q.trim()) {
                symbols = req.query.q
                    .split(",")
                    .map((s) => s.trim().toUpperCase())
                    .filter(Boolean);
            } else {
                const user = await User.findById(req.user.userId).select("watchlist.symbol");
                symbols = (user?.watchlist || []).map((item) => item.symbol);
            }

            const uniqueSymbols = [...new Set(symbols)];
            if (uniqueSymbols.length === 0) {
                return res.json({ symbols: [], news: [] });
            }

            const limit = req.query.limit || 15;
            const news = await getWatchlistCompanyNews(uniqueSymbols, { daysBack: 7, limit });

            res.json({
                symbols: uniqueSymbols,
                news
            });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;