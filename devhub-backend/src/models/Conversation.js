const mongoose = require("mongoose");
const { jsonOptions } = require("../utils/schemaHelpers");

// One document per pair of users. "pairKey" is both ids, sorted and joined, with a unique index,
// so two people can never end up with two conversations (even if both click "Message" at once).
const conversationSchema = new mongoose.Schema(
    {
        participants: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
            validate: { validator: (list) => list.length === 2, message: "A conversation has exactly two participants." },
            index: true
        },
        pairKey: { type: String, required: true, unique: true },
        lastMessage: {
            text: { type: String, default: "" },
            sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
            createdAt: { type: Date, default: null }
        },
        lastMessageAt: { type: Date, default: Date.now, index: true }
    },
    { timestamps: true, toJSON: jsonOptions }
);

conversationSchema.statics.keyFor = (a, b) => [String(a), String(b)].sort().join(":");

module.exports = mongoose.model("Conversation", conversationSchema);
