/**
 * Express router for creating, reading, updating, and deleting user-owned stock research notes.
 *
 * @module routes/noteRoutes
 */

const express = require("express");
const { body, param, query, validationResult } = require("express-validator");

const User = require("../models/User");
const ResearchNote = require("../models/ResearchNote");
const authenticateToken = require("../middleware/authenticateToken");

const router = express.Router();

/**
 * Verifies that the authenticated user exists and has an active account before
 * performing note operations.
 *
 * @param {string} userId - Authenticated user's MongoDB ObjectId string.
 * @returns {Promise<boolean>} True if an active user document exists; otherwise false.
 */
async function isActiveUser(userId) {
    const user = await User.exists({ _id: userId, isActive: true });
    return Boolean(user);
}

/**
 * Creates a new research note attached to `{ symbol, exchange }` for the authenticated active user.
 *
 * @route POST /api/notes
 * @param {import("express").Request} req - Express request with `req.user.userId` and `{ symbol, exchange, title?, content }` in `req.body`.
 * @param {import("express").Response} res - Express response returning HTTP `201` with `{ message, note }` or HTTP `400`/`404`.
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
            .isLength({ max: 20 })
            .withMessage("Exchange is too long"),
        body("title")
            .optional()
            .trim()
            .isLength({ max: 120 })
            .withMessage("Title cannot exceed 120 characters"),
        body("content")
            .trim()
            .notEmpty()
            .withMessage("Note content is required")
            .isLength({ max: 5000 })
            .withMessage("Note content cannot exceed 5000 characters")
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

            const note = await ResearchNote.create({
                userId: req.user.userId,
                symbol: req.body.symbol.toUpperCase(),
                exchange: req.body.exchange.toUpperCase(),
                title: req.body.title || "",
                content: req.body.content
            });

            res.status(201).json({
                message: "Research note created",
                note
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Retrieves all research notes belonging to the authenticated active user,
 * optionally filtered by `symbol` and/or `exchange`, sorted newest-first.
 *
 * @route GET /api/notes
 * @param {import("express").Request} req - Express request with optional `symbol` and `exchange` query parameters.
 * @param {import("express").Response} res - Express response returning `{ notes }` or HTTP `400`/`404`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get(
    "/",
    authenticateToken,
    [
        query("symbol")
            .optional()
            .trim()
            .isLength({ min: 1, max: 20 })
            .withMessage("Symbol filter must be between 1 and 20 characters"),
        query("exchange")
            .optional()
            .trim()
            .isLength({ min: 1, max: 20 })
            .withMessage("Exchange filter must be between 1 and 20 characters")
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

            const filter = { userId: req.user.userId };
            if (req.query.symbol) {
                filter.symbol = req.query.symbol.toUpperCase();
            }
            if (req.query.exchange) {
                filter.exchange = req.query.exchange.toUpperCase();
            }

            const notes = await ResearchNote.find(filter).sort({ createdAt: -1 });

            res.json({ notes });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Updates `title` and/or `content` on an existing research note owned by the authenticated active user.
 *
 * @route PATCH /api/notes/:id
 * @param {import("express").Request} req - Express request with note `id` in `req.params` and optional `title`/`content` in `req.body`.
 * @param {import("express").Response} res - Express response returning `{ message, note }` or HTTP `400`/`404`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.patch(
    "/:id",
    authenticateToken,
    [
        param("id")
            .isMongoId()
            .withMessage("Invalid note ID"),
        body("title")
            .optional()
            .trim()
            .isLength({ max: 120 })
            .withMessage("Title cannot exceed 120 characters"),
        body("content")
            .optional()
            .trim()
            .notEmpty()
            .withMessage("Note content cannot be empty")
            .isLength({ max: 5000 })
            .withMessage("Note content cannot exceed 5000 characters")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const updates = {};
            if (req.body.title !== undefined) {
                updates.title = req.body.title;
            }
            if (req.body.content !== undefined) {
                updates.content = req.body.content;
            }

            if (Object.keys(updates).length === 0) {
                return res.status(400).json({
                    message: "Provide at least 'title' or 'content' to update"
                });
            }

            if (!(await isActiveUser(req.user.userId))) {
                return res.status(404).json({ message: "Active user not found" });
            }

            const updatedNote = await ResearchNote.findOneAndUpdate(
                { _id: req.params.id, userId: req.user.userId },
                { $set: updates },
                { new: true, runValidators: true }
            );

            if (!updatedNote) {
                return res.status(404).json({ message: "Research note not found" });
            }

            res.json({
                message: "Research note updated",
                note: updatedNote
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Permanently deletes a single research note owned by the authenticated active user.
 *
 * @route DELETE /api/notes/:id
 * @param {import("express").Request} req - Express request with note `id` in `req.params`.
 * @param {import("express").Response} res - Express response returning `{ message, deletedId }` or HTTP `400`/`404`.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.delete(
    "/:id",
    authenticateToken,
    [
        param("id")
            .isMongoId()
            .withMessage("Invalid note ID")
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

            const deletedNote = await ResearchNote.findOneAndDelete({
                _id: req.params.id,
                userId: req.user.userId
            });

            if (!deletedNote) {
                return res.status(404).json({ message: "Research note not found" });
            }

            res.json({
                message: "Research note deleted",
                deletedId: deletedNote._id
            });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;