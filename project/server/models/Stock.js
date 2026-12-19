/**
 * Mongoose model definition for cached stock profile metadata shared across users.
 *
 * @module models/Stock
 */

const mongoose = require("mongoose");

/**
 * Mongoose schema for `Stock` documents stored in MongoDB.
 *
 * @typedef {Object} StockDocument
 * @property {string} symbol - Normalized uppercase stock ticker symbol (for example, `"AAPL"` or `"KTOS"`).
 * @property {string} exchange - Normalized uppercase exchange code (for example, `"NASDAQ"` or `"NYSE"`).
 * @property {string} exchangeRaw - Optional raw exchange string returned by the external market API.
 * @property {string} name - Company or instrument display name.
 * @property {string} country - Country code (for example, `"US"`).
 * @property {string} currency - Trading currency code (for example, `"USD"`).
 * @property {string} finnhubIndustry - Industry classification from Finnhub `profile2`.
 * @property {string} weburl - Company website URL if available.
 * @property {string} logo - Company logo URL if available.
 * @property {number | null} marketCapitalization - Market capitalization value from Finnhub `profile2`.
 * @property {Date} lastSyncedAt - Timestamp of the most recent save or external sync.
 * @property {Date} createdAt - Automatically managed creation timestamp from Mongoose `timestamps: true`.
 * @property {Date} updatedAt - Automatically managed update timestamp from Mongoose `timestamps: true`.
 */
const stockSchema = new mongoose.Schema(
    {
        symbol: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            maxlength: 20
        },
        exchange: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            maxlength: 30
        },
        exchangeRaw: {
            type: String,
            trim: true,
            maxlength: 120,
            default: ""
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200
        },
        country: {
            type: String,
            trim: true,
            uppercase: true,
            maxlength: 10,
            default: ""
        },
        currency: {
            type: String,
            trim: true,
            uppercase: true,
            maxlength: 10,
            default: "USD"
        },
        finnhubIndustry: {
            type: String,
            trim: true,
            maxlength: 120,
            default: ""
        },
        weburl: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ""
        },
        logo: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },
        marketCapitalization: {
            type: Number,
            min: 0,
            default: null
        },
        lastSyncedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

// Prevent duplicate stock records for the same ticker + normalized exchange pair
stockSchema.index({ symbol: 1, exchange: 1 }, { unique: true });

/**
 * Mongoose model for reading and upserting stock records.
 *
 * @type {import("mongoose").Model<StockDocument>}
 */
const Stock = mongoose.model("Stock", stockSchema);

module.exports = Stock;