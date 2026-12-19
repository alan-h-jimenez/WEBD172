/**
 * Mongoose model definition for application users, including account credentials,
 * activation/retention timestamps, and nested profile/watchlist state.
 *
 * @module models/User
 */

const mongoose = require("mongoose");

/**
 * Sub-schema representing a single tracked ticker on a specific exchange within a user's watchlist.
 *
 * @typedef {Object} WatchlistItem
 * @property {string} symbol - Normalized uppercase stock or asset ticker symbol.
 * @property {string} exchange - Normalized uppercase exchange identifier (for example, `NASDAQ` or `NYSE`).
 * @property {Date} addedAt - Timestamp recording when the item was added to the watchlist.
 */
const watchlistItemSchema = new mongoose.Schema(
    {
        symbol: {
            type: String,
            required: true,
            trim: true,
            uppercase: true
        },
        exchange: {
            type: String,
            required: true,
            trim: true,
            uppercase: true
        },
        addedAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

/**
 * Mongoose schema for `User` documents stored in MongoDB.
 *
 * @typedef {Object} UserDocument
 * @property {string} email - Unique, lowercase, trimmed email address used as the login identifier.
 * @property {string} password - Bcrypt-hashed password string.
 * @property {boolean} isActive - Account activation flag; inactive users are blocked from normal access rather than deleted directly.
 * @property {?Date} deactivatedAt - Timestamp set when an account is deactivated and cleared on reactivation to track the 6-month purge window.
 * @property {Object} profile - Nested profile container for personal name fields and watchlist items.
 * @property {string} profile.firstName - User's required given name.
 * @property {string} profile.middleName - Optional middle name, defaulting to an empty string.
 * @property {string} profile.lastName - User's required family name.
 * @property {Array<WatchlistItem>} profile.watchlist - List of `{ symbol, exchange, addedAt }` entries tracked by the user.
 * @property {Date} createdAt - Automatically managed creation timestamp from Mongoose `timestamps: true`.
 * @property {Date} updatedAt - Automatically managed last-modified timestamp from Mongoose `timestamps: true`.
 */
const userSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        password: {
            type: String,
            required: true
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true
        },
        deactivatedAt: {
            type: Date,
            default: null,
            index: true
        },
        profile: {
            firstName: {
                type: String,
                required: true,
                trim: true
            },
            middleName: {
                type: String,
                trim: true,
                default: ""
            },
            lastName: {
                type: String,
                required: true,
                trim: true
            },
            watchlist: {
                type: [watchlistItemSchema],
                default: []
            }
        }
    },
    {
        timestamps: true
    }
);

/**
 * Mongoose model for querying and persisting user documents.
 *
 * @type {import("mongoose").Model<UserDocument>}
 */
const User = mongoose.model("User", userSchema);

module.exports = User;