/**
 * Express router for saving (upserting) and retrieving stock records in MongoDB.
 *
 * @module routes/stockRoutes
 */

const express = require("express");
const { body, param, query, validationResult } = require("express-validator");

const Stock = require("../models/Stock");
const User = require("../models/User");
const authenticateToken = require("../middleware/authenticateToken");
const normalizeExchange = require("../utils/normalizeExchange");

const router = express.Router();

/**
 * Verifies that the authenticated user exists and has an active account.
 *
 * @param {string} userId - Authenticated user's MongoDB ObjectId string.
 * @returns {Promise<boolean>} True if the user is active; otherwise false.
 */
async function isActiveUser(userId) {
    const user = await User.exists({ _id: userId, isActive: true });
    return Boolean(user);
}

/**
 * Creates or updates (upserts) a stock record in the `stocks` collection using
 * a normalized `symbol` and `exchange`.
 *
 * @route POST /api/stocks
 * @param {import("express").Request} req - Express request with stock profile fields in `req.body`.
 * @param {import("express").Response} res - Express response returning HTTP `200` or `201` with `{ stock }`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.post(
    "/",
    authenticateToken,
    [
        body("symbol")
            .trim()
            .notEmpty()
            .withMessage("Symbol is required")
            .isLength({ max: 20 })
            .withMessage("Symbol is too long"),
        body("exchange")
            .trim()
            .notEmpty()
            .withMessage("Exchange is required")
            .isLength({ max: 120 })
            .withMessage("Exchange is too long"),
        body("name")
            .trim()
            .notEmpty()
            .withMessage("Company name is required")
            .isLength({ max: 200 })
            .withMessage("Company name is too long"),
        body("country")
            .optional()
            .trim()
            .isLength({ max: 10 }),
        body("currency")
            .optional()
            .trim()
            .isLength({ max: 10 }),
        body("finnhubIndustry")
            .optional()
            .trim()
            .isLength({ max: 120 }),
        body("weburl")
            .optional()
            .trim()
            .isLength({ max: 300 }),
        body("logo")
            .optional()
            .trim()
            .isLength({ max: 500 }),
        body("marketCapitalization")
            .optional({ nullable: true })
            .isFloat({ min: 0 })
            .withMessage("Market capitalization must be a non-negative number")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            if (!(await isActiveUser(req.user.userId))) {
                return res.status(404).json({ message: "Active user not found" });
            }

            const symbol = req.body.symbol.toUpperCase();
            const rawExchange = req.body.exchange;
            const exchange = normalizeExchange(rawExchange);

            if (exchange === "UNKNOWN") {
                return res.status(400).json({ message: "Unrecognized exchange value" });
            }

            const existing = await Stock.exists({ symbol, exchange });

            const updateDoc = {
                symbol,
                exchange,
                exchangeRaw: rawExchange,
                name: req.body.name,
                country: req.body.country ? req.body.country.toUpperCase() : "",
                currency: req.body.currency ? req.body.currency.toUpperCase() : "USD",
                finnhubIndustry: req.body.finnhubIndustry || "",
                weburl: req.body.weburl || "",
                logo: req.body.logo || "",
                marketCapitalization:
                    req.body.marketCapitalization !== undefined
                        ? Number(req.body.marketCapitalization)
                        : null,
                lastSyncedAt: new Date()
            };

            const stock = await Stock.findOneAndUpdate(
                { symbol, exchange },
                { $set: updateDoc },
                {
                    new: true,
                    upsert: true,
                    runValidators: true,
                    setDefaultsOnInsert: true
                }
            );

            res.status(existing ? 200 : 201).json({
                message: existing ? "Stock record updated" : "Stock record saved",
                stock
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Lists saved stocks in MongoDB, optionally filtered by `search` (symbol or name)
 * and/or normalized `exchange`.
 *
 * @route GET /api/stocks
 * @param {import("express").Request} req - Express request with optional `search` and `exchange` query params.
 * @param {import("express").Response} res - Express response returning `{ stocks }`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get(
    "/",
    authenticateToken,
    [
        query("search")
            .optional()
            .trim()
            .isLength({ max: 100 }),
        query("exchange")
            .optional()
            .trim()
            .isLength({ max: 120 })
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            if (!(await isActiveUser(req.user.userId))) {
                return res.status(404).json({ message: "Active user not found" });
            }

            const filter = {};

            if (req.query.exchange) {
                const normalized = normalizeExchange(req.query.exchange);
                if (normalized !== "UNKNOWN") {
                    filter.exchange = normalized;
                }
            }

            if (req.query.search) {
                const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                const regex = new RegExp(escaped, "i");
                filter.$or = [{ symbol: regex }, { name: regex }];
            }

            const stocks = await Stock.find(filter).sort({ symbol: 1 });
            res.json({ stocks });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Retrieves a single saved stock by its MongoDB `_id`.
 *
 * @route GET /api/stocks/:id
 * @param {import("express").Request} req - Express request with stock `id` in `req.params`.
 * @param {import("express").Response} res - Express response returning `{ stock }` or HTTP `400`/`404`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get(
    "/:id",
    authenticateToken,
    [
        param("id")
            .isMongoId()
            .withMessage("Invalid stock ID")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            if (!(await isActiveUser(req.user.userId))) {
                return res.status(404).json({ message: "Active user not found" });
            }

            const stock = await Stock.findById(req.params.id);
            if (!stock) {
                return res.status(404).json({ message: "Stock not found" });
            }

            res.json({ stock });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;