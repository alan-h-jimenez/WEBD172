/**
 * Mongoose model definition for user-owned research notes attached to specific stock tickers.
 *
 * @module models/ResearchNote
 */

const mongoose = require("mongoose");

/**
 * Mongoose schema for `ResearchNote` documents stored in MongoDB.
 *
 * @typedef {Object} ResearchNoteDocument
 * @property {import("mongoose").Types.ObjectId} userId - Owner reference pointing to the `User` collection.
 * @property {string} symbol - Normalized uppercase stock or asset ticker symbol.
 * @property {string} exchange - Normalized uppercase exchange identifier (for example, `NASDAQ` or `NYSE`).
 * @property {string} title - Optional short heading for quick scanning, defaulting to an empty string.
 * @property {string} content - Required note body containing the user's research or observations.
 * @property {Date} createdAt - Automatically managed creation timestamp from Mongoose `timestamps: true`.
 * @property {Date} updatedAt - Automatically managed last-modified timestamp from Mongoose `timestamps: true`.
 */
const researchNoteSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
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
        title: {
            type: String,
            trim: true,
            maxlength: 120,
            default: ""
        },
        content: {
            type: String,
            required: true,
            trim: true,
            maxlength: 5000
        }
    },
    {
        timestamps: true
    }
);

// Compound index optimizes querying a user's notes for a specific stock newest-first
researchNoteSchema.index({ userId: 1, symbol: 1, exchange: 1, createdAt: -1 });

/**
 * Mongoose model for querying and persisting user research notes.
 *
 * @type {import("mongoose").Model<ResearchNoteDocument>}
 */
const ResearchNote = mongoose.model("ResearchNote", researchNoteSchema);

module.exports = ResearchNote;