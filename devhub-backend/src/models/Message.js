const mongoose = require("mongoose");
const { jsonOptions } = require("../utils/schemaHelpers");

const MAX_LENGTH = 2000;

const messageSchema = new mongoose.Schema(
    {
        conversation: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
        sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        text: {
            type: String,
            required: [true, "Write a message first."],
            trim: true,
            minlength: [1, "Write a message first."],
            maxlength: [MAX_LENGTH, `Messages can be up to ${MAX_LENGTH} characters.`]
        },
        // Set when the other participant opened the conversation
        readAt: { type: Date, default: null }
    },
    { timestamps: { createdAt: true, updatedAt: false }, toJSON: jsonOptions }
);

messageSchema.index({ conversation: 1, _id: -1 }); // the newest messages of a conversation
messageSchema.index({ conversation: 1, sender: 1, readAt: 1 }); // unread counts

messageSchema.statics.MAX_LENGTH = MAX_LENGTH;

module.exports = mongoose.model("Message", messageSchema);
