/**
 * Express router for user account registration, authentication, profile retrieval/updates,
 * account deactivation, and credential-verified reactivation.
 *
 * @module routes/userRoutes
 */

const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { body, validationResult } = require("express-validator");

const User = require("../models/User");
const authenticateToken = require("../middleware/authenticateToken");

const router = express.Router();

/**
 * Registers a new active user account, hashes the password, and returns a signed JWT
 * so the user is logged in immediately.
 *
 * @route POST /api/users/register
 * @param {import("express").Request} req - Express request containing `email`, `password`, and `profile` (`firstName`, optional `middleName`, `lastName`).
 * @param {import("express").Response} res - Express response returning HTTP `201` with `{ message, token }` or HTTP `400` on validation/registration failure.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.post(
    "/register",
    [
        body("email")
            .trim()
            .isEmail()
            .withMessage("A valid email is required"),
        body("password")
            .isLength({ min: 10 })
            .withMessage("Password must be at least 10 characters long")
            .matches(/[A-Z]/)
            .withMessage("Password must contain at least one uppercase letter")
            .matches(/[a-z]/)
            .withMessage("Password must contain at least one lowercase letter")
            .matches(/[0-9]/)
            .withMessage("Password must contain at least one number"),
        body("profile.firstName")
            .trim()
            .notEmpty()
            .withMessage("First name is required"),
        body("profile.middleName")
            .optional()
            .trim(),
        body("profile.lastName")
            .trim()
            .notEmpty()
            .withMessage("Last name is required")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const { email, password, profile } = req.body;
            const normalizedEmail = email.toLowerCase();

            const existingUser = await User.findOne({ email: normalizedEmail });
            if (existingUser) {
                return res.status(400).json({
                    message: "Unable to register user."
                });
            }

            const hashedPassword = await bcrypt.hash(password, 10);

            const createdUser = await User.create({
                email: normalizedEmail,
                password: hashedPassword,
                profile: {
                    firstName: profile.firstName,
                    middleName: profile.middleName || "",
                    lastName: profile.lastName
                }
            });

            const token = jwt.sign(
                { userId: createdUser._id },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            res.status(201).json({
                message: "User registered successfully",
                token
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Authenticates an active user by email and password and issues a 1-hour JWT bearer token.
 *
 * @route POST /api/users/login
 * @param {import("express").Request} req - Express request containing `email` and `password`.
 * @param {import("express").Response} res - Express response returning `{ message, token }`, HTTP `400` on invalid input, HTTP `401` on bad credentials, or HTTP `403` if inactive.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.post(
    "/login",
    [
        body("email")
            .trim()
            .isEmail()
            .withMessage("A valid email is required"),
        body("password")
            .notEmpty()
            .withMessage("Password is required")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            if (!process.env.JWT_SECRET) {
                const err = new Error("Missing JWT_SECRET");
                err.status = 500;
                return next(err);
            }

            const normalizedEmail = req.body.email.toLowerCase();
            const user = await User.findOne({ email: normalizedEmail });

            if (!user) {
                return res.status(401).json({
                    message: "Invalid email or password"
                });
            }

            if (!user.isActive) {
                return res.status(403).json({
                    message: "Account is inactive"
                });
            }

            const passwordMatches = await bcrypt.compare(
                req.body.password,
                user.password
            );
            if (!passwordMatches) {
                return res.status(401).json({
                    message: "Invalid email or password"
                });
            }

            const token = jwt.sign(
                { userId: user._id },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            res.json({
                message: "Login successful",
                token
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Retrieves the authenticated active user's profile without exposing `password` or `updatedAt`.
 *
 * @route GET /api/users/profile
 * @param {import("express").Request} req - Express request populated by `authenticateToken` with `req.user.userId`.
 * @param {import("express").Response} res - Express response returning public profile fields or HTTP `404` if not found/inactive.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.get("/profile", authenticateToken, async (req, res, next) => {
    try {
        const user = await User.findById(req.user.userId);
        if (!user || !user.isActive) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.json({
            id: user._id,
            email: user.email,
            isActive: user.isActive,
            profile: user.profile,
            createdAt: user.createdAt
        });
    } catch (error) {
        next(error);
    }
});

/**
 * Updates name fields (`firstName`, `middleName`, `lastName`) on the authenticated active user's profile.
 *
 * @route PUT /api/users/profile
 * @param {import("express").Request} req - Express request with `req.user.userId` and optional `firstName`, `middleName`, or `lastName` in `req.body`.
 * @param {import("express").Response} res - Express response returning `{ message, user }`, HTTP `400` on validation errors, or HTTP `404` if no active user matches.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.put(
    "/profile",
    authenticateToken,
    [
        body("firstName")
            .optional()
            .trim()
            .notEmpty()
            .withMessage("First name cannot be empty"),
        body("middleName")
            .optional()
            .trim(),
        body("lastName")
            .optional()
            .trim()
            .notEmpty()
            .withMessage("Last name cannot be empty")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const updates = {};
            if (req.body.firstName !== undefined) {
                updates["profile.firstName"] = req.body.firstName;
            }
            if (req.body.middleName !== undefined) {
                updates["profile.middleName"] = req.body.middleName;
            }
            if (req.body.lastName !== undefined) {
                updates["profile.lastName"] = req.body.lastName;
            }

            const updatedUser = await User.findOneAndUpdate(
                { _id: req.user.userId, isActive: true },
                { $set: updates },
                { new: true, runValidators: true }
            );

            if (!updatedUser) {
                return res.status(404).json({
                    message: "Active user not found"
                });
            }

            res.json({
                message: "Profile updated successfully",
                user: updatedUser
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Marks the authenticated user's account as inactive (`isActive: false`) instead of deleting the record.
 *
 * @route PATCH /api/users/deactivate
 * @param {import("express").Request} req - Express request populated by `authenticateToken` with `req.user.userId`.
 * @param {import("express").Response} res - Express response returning `{ message }` or HTTP `404` if the user is not found.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.patch("/deactivate", authenticateToken, async (req, res, next) => {
    try {
        const deactivatedUser = await User.findByIdAndUpdate(
            req.user.userId,
            { $set: { isActive: false } },
            { new: true }
        );

        if (!deactivatedUser) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.json({
            message: "Account deactivated successfully"
        });
    } catch (error) {
        next(error);
    }
});

/**
 * Updates the authenticated active user's login email after verifying `currentPassword`
 * and ensuring the new email is not already used by another account.
 *
 * @route PATCH /api/users/email
 * @param {import("express").Request} req - Express request with `email` and `currentPassword`.
 * @param {import("express").Response} res - Express response returning `{ message, user }` or error status.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.patch(
    "/email",
    authenticateToken,
    [
        body("email")
            .trim()
            .isEmail()
            .withMessage("A valid email is required"),
        body("currentPassword")
            .notEmpty()
            .withMessage("Current password is required")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const user = await User.findById(req.user.userId);
            if (!user || !user.isActive) {
                return res.status(404).json({
                    message: "Active user not found"
                });
            }

            const passwordMatches = await bcrypt.compare(
                req.body.currentPassword,
                user.password
            );
            if (!passwordMatches) {
                return res.status(401).json({
                    message: "Current password is incorrect"
                });
            }

            const normalizedEmail = req.body.email.toLowerCase();
            if (normalizedEmail !== user.email) {
                const emailTaken = await User.findOne({
                    email: normalizedEmail,
                    _id: { $ne: user._id }
                });
                if (emailTaken) {
                    return res.status(409).json({
                        message: "That email address is already in use"
                    });
                }
            }

            user.email = normalizedEmail;
            await user.save();

            const safeUser = user.toObject();
            delete safeUser.password;

            res.json({
                message: "Email updated successfully",
                user: safeUser
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Updates the authenticated active user's password after verifying `currentPassword`
 * and validating `newPassword` against the password policy.
 *
 * @route PATCH /api/users/password
 * @param {import("express").Request} req - Express request with `currentPassword` and `newPassword`.
 * @param {import("express").Response} res - Express response returning `{ message }` or error status.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.patch(
    "/password",
    authenticateToken,
    [
        body("currentPassword")
            .notEmpty()
            .withMessage("Current password is required"),
        body("newPassword")
            .isLength({ min: 10 })
            .withMessage("Password must be at least 10 characters long")
            .matches(/[A-Z]/)
            .withMessage("Password must contain at least one uppercase letter")
            .matches(/[a-z]/)
            .withMessage("Password must contain at least one lowercase letter")
            .matches(/[0-9]/)
            .withMessage("Password must contain at least one number")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const user = await User.findById(req.user.userId);
            if (!user || !user.isActive) {
                return res.status(404).json({
                    message: "Active user not found"
                });
            }

            const passwordMatches = await bcrypt.compare(
                req.body.currentPassword,
                user.password
            );
            if (!passwordMatches) {
                return res.status(401).json({
                    message: "Current password is incorrect"
                });
            }

            if (req.body.currentPassword === req.body.newPassword) {
                return res.status(400).json({
                    message: "New password must be different from current password"
                });
            }

            user.password = await bcrypt.hash(req.body.newPassword, 10);
            await user.save();

            res.json({
                message: "Password updated successfully"
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * Re-activates an inactive user account after verifying `email` and `password`, clearing `deactivatedAt`,
 * and issuing a new 1-hour JWT token.
 *
 * @route POST /api/users/reactivate
 * @param {import("express").Request} req - Express request containing `email` and `password`.
 * @param {import("express").Response} res - Express response returning `{ message, token }`, HTTP `400` on validation errors, or HTTP `401` on invalid credentials.
 * @param {import("express").NextFunction} next - Express error-forwarding middleware callback.
 * @returns {Promise<void>}
 */
router.post(
    "/reactivate",
    [
        body("email")
            .trim()
            .isEmail()
            .withMessage("A valid email is required"),
        body("password")
            .notEmpty()
            .withMessage("Password is required")
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            if (!process.env.JWT_SECRET) {
                const err = new Error("Missing JWT_SECRET");
                err.status = 500;
                return next(err);
            }

            const normalizedEmail = req.body.email.toLowerCase();
            const user = await User.findOne({ email: normalizedEmail });

            if (!user) {
                return res.status(401).json({
                    message: "Invalid email or password"
                });
            }

            const passwordMatches = await bcrypt.compare(
                req.body.password,
                user.password
            );
            if (!passwordMatches) {
                return res.status(401).json({
                    message: "Invalid email or password"
                });
            }

            if (!user.isActive) {
                user.isActive = true;
                user.deactivatedAt = null;
                await user.save();
            }

            const token = jwt.sign(
                { userId: user._id },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            res.json({
                message: "Account reactivated successfully",
                token
            });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;