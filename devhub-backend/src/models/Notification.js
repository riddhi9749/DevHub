const mongoose = require("mongoose");
const { jsonOptions } = require("../utils/schemaHelpers");

const TYPES = ["follow", "like", "save", "message"];

const notificationSchema = new mongoose.Schema(
    {
        recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        type: { type: String, required: true, enum: { values: TYPES, message: "Unknown notification type." } },
        project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
        conversation: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", default: null },
        // New messages in the same conversation are folded into one notification
        count: { type: Number, default: 1, min: 1 },
        readAt: { type: Date, default: null }
    },
    { timestamps: true, toJSON: jsonOptions }
);

notificationSchema.index({ recipient: 1, updatedAt: -1 });
notificationSchema.index({ recipient: 1, readAt: 1 });

notificationSchema.statics.TYPES = TYPES;

module.exports = mongoose.model("Notification", notificationSchema);
