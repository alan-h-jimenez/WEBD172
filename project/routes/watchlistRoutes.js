/**
 * Adds a `{ symbol, exchange }` item to the authenticated active user's watchlist
 * without creating duplicate entries for the same symbol and exchange.
 *
 * @route POST /api/users/watchlist
 * @param {import("express").Request} req - Express request with `req.user.userId` and `{ symbol, exchange }` in `req.body`.
 * @param {import("express").Response} res - Express response returning the updated watchlist or HTTP `400`/`404`/`409`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
const express = require("express");
const { body, validationResult } = require("express-validator");

const User = require("../models/User");
const authenticateToken = require("../middleware/authenticateToken");

const router = express.Router();

router.post(
    "/watchlist",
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
            .isLength({ max: 20 })
            .withMessage("Exchange is too long")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const symbol = req.body.symbol.toUpperCase();
            const exchange = req.body.exchange.toUpperCase();

            // Atomic guard prevents duplicate { symbol, exchange } pairs under concurrent requests
            // const updatedUser = await User.findOneAndUpdate(
            //     {
            //         _id: req.user.userId,
            //         isActive: true,
            //         profile: {
            //             $elemMatch: {
            //                 watchlist: { $elemMatch: { symbol, exchange } }
            //             }
            //         }
            //     },
            //     {},
            //     { new: false }
            // );

            // If a matching item already exists, return 409 Conflict
            const existing = await User.findOne(
                {
                    _id: req.user.userId,
                    isActive: true,
                    "profile.watchlist": { $elemMatch: { symbol, exchange } }
                },
                { "profile.watchlist": 1 }
            );

            if (existing) {
                return res.status(409).json({
                    message: `${symbol} on ${exchange} is already in your watchlist`,
                    watchlist: existing.profile.watchlist
                });
            }

            const resultUser = await User.findOneAndUpdate(
                {
                    _id: req.user.userId,
                    isActive: true,
                    "profile.watchlist": {
                        $not: { $elemMatch: { symbol, exchange } }
                    }
                },
                {
                    $push: {
                        "profile.watchlist": {
                            symbol,
                            exchange,
                            addedAt: new Date()
                        }
                    }
                },
                {
                    new: true,
                    runValidators: true,
                    projection: { "profile.watchlist": 1 }
                }
            );

            if (!resultUser) {
                // Either user is inactive/missing or a concurrent request just inserted the pair
                const activeUser = await User.findOne(
                    { _id: req.user.userId, isActive: true },
                    { "profile.watchlist": 1 }
                );

                if (!activeUser) {
                    return res.status(404).json({
                        message: "Active user not found"
                    });
                }

                return res.status(409).json({
                    message: `${symbol} on ${exchange} is already in your watchlist`,
                    watchlist: activeUser.profile.watchlist
                });
            }

            res.status(201).json({
                message: "Added to watchlist",
                watchlist: resultUser.profile.watchlist
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Removes a `{ symbol, exchange }` item from the authenticated active user's watchlist.
 *
 * @route DELETE /api/users/watchlist
 * @param {import("express").Request} req - Express request with `req.user.userId` and `{ symbol, exchange }` in `req.body`.
 * @param {import("express").Response} res - Express response returning the updated watchlist or HTTP `400`/`404`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.delete(
    "/watchlist",
    authenticateToken,
    [
        body("symbol")
            .trim()
            .notEmpty()
            .withMessage("Symbol is required"),
        body("exchange")
            .trim()
            .notEmpty()
            .withMessage("Exchange is required")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const symbol = req.body.symbol.toUpperCase();
            const exchange = req.body.exchange.toUpperCase();

            const updatedUser = await User.findOneAndUpdate(
                { _id: req.user.userId, isActive: true },
                {
                    $pull: {
                        "profile.watchlist": { symbol, exchange }
                    }
                },
                {
                    new: true,
                    projection: { "profile.watchlist": 1 }
                }
            );

            if (!updatedUser) {
                return res.status(404).json({
                    message: "Active user not found"
                });
            }

            res.json({
                message: "Removed from watchlist",
                watchlist: updatedUser.profile.watchlist
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Retrieves only the authenticated active user's current watchlist from MongoDB
 * so client state stays synchronized with the database after mutations.
 *
 * @route GET /api/users/watchlist
 * @param {import("express").Request} req - Express request populated by `authenticateToken` with `req.user.userId`.
 * @param {import("express").Response} res - Express response returning `{ watchlist }` or HTTP `404` if no active user matches.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get("/watchlist", authenticateToken, async (req, res, next) => {
    try {
        const user = await User.findOne(
            { _id: req.user.userId, isActive: true },
            { "profile.watchlist": 1 }
        );

        if (!user) {
            return res.status(404).json({
                message: "Active user not found"
            });
        }

        res.json({
            watchlist: user.profile.watchlist
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;