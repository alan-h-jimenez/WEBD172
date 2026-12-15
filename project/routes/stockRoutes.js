const express = require("express");
const { query, validationResult } = require("express-validator");
const authenticateToken = require("../middleware/authenticateToken");
const { searchUsStocks } = require("../services/stockSearchService");

const router = express.Router();

// GET /api/stocks/search?q=apple
router.get(
    "/search",
    authenticateToken,
    [
        query("q")
            .trim()
            .notEmpty()
            .withMessage("Search query 'q' is required")
            .isLength({ min: 1, max: 64 })
            .withMessage("Search query 'q' must be between 1 and 64 characters")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const results = await searchUsStocks(req.query.q);
            res.json({
                query: req.query.q.trim(),
                count: results.length,
                results
            });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;