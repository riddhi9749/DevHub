// Conversations and messages. Controllers call these functions; nothing here touches req or res.
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const User = require("../models/User");
const HttpError = require("../utils/HttpError");
const realtime = require("../realtime");
const { notify } = require("./notifications.service");

const OBJECT_ID = /^[a-f\d]{24}$/i;
const PEOPLE_FIELDS = "fullName profileImage lastSeenAt";
const toPositiveInt = (value, fallback, max) => Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);

const presentPerson = (person) => ({
    id: String(person._id),
    fullName: person.fullName,
    profileImage: person.profileImage || "",
    online: realtime.isOnline(person._id),
    lastSeenAt: person.lastSeenAt || null
});

const presentMessage = (message) => ({
    id: String(message._id),
    conversationId: String(message.conversation),
    senderId: String(message.sender),
    text: message.text,
    createdAt: message.createdAt,
    read: Boolean(message.readAt)
});

function presentConversation(conversation, viewer, unreadCount = 0) {
    const other = conversation.participants.find((person) => !person._id.equals(viewer._id));
    const last = conversation.lastMessage && conversation.lastMessage.text ? conversation.lastMessage : null;
    return {
        id: String(conversation._id),
        participant: other ? presentPerson(other) : null,
        lastMessage: last ? { text: last.text, senderId: String(last.sender), createdAt: last.createdAt } : null,
        unreadCount,
        updatedAt: conversation.lastMessageAt
    };
}

// Loads a conversation and proves the logged-in user is one of its two participants
async function loadForParticipant(conversationId, user) {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) throw new HttpError(404, "Conversation not found.");
    if (!conversation.participants.some((id) => id.equals(user._id))) {
        throw new HttpError(403, "You are not part of this conversation.", null, "FORBIDDEN");
    }
    return conversation;
}

async function startConversation(user, otherId) {
    if (typeof otherId !== "string" || !OBJECT_ID.test(otherId)) {
        throw new HttpError(422, "Choose a valid person to message.", { userId: "Choose a valid person to message." }, "VALIDATION_ERROR");
    }
    if (user._id.equals(otherId)) throw new HttpError(400, "You can't start a conversation with yourself.", null, "SELF_CONVERSATION");

    const other = await User.findById(otherId).select(PEOPLE_FIELDS);
    if (!other) throw new HttpError(404, "User not found.");

    const pairKey = Conversation.keyFor(user._id, other._id);
    let created = false;
    let conversation = await Conversation.findOne({ pairKey });

    if (!conversation) {
        try {
            conversation = await Conversation.create({ participants: [user._id, other._id], pairKey });
            created = true;
        } catch (error) {
            if (error.code !== 11000) throw error;
            conversation = await Conversation.findOne({ pairKey }); // the other person created it a moment ago
        }
    }

    await conversation.populate("participants", PEOPLE_FIELDS);
    return { conversation: presentConversation(conversation, user, 0), created };
}

async function listConversations(user) {
    const conversations = await Conversation.find({ participants: user._id })
        .sort({ lastMessageAt: -1, _id: -1 })
        .limit(100)
        .populate("participants", PEOPLE_FIELDS);

    const unread = await Message.aggregate([
        { $match: { conversation: { $in: conversations.map((c) => c._id) }, sender: { $ne: user._id }, readAt: null } },
        { $group: { _id: "$conversation", count: { $sum: 1 } } }
    ]);
    const counts = new Map(unread.map((row) => [String(row._id), row.count]));

    return conversations.map((conversation) => presentConversation(conversation, user, counts.get(String(conversation._id)) || 0));
}

// Oldest -> newest. "before" is the id of the oldest message already on screen (to load older ones).
async function getMessages(conversationId, user, query = {}) {
    await loadForParticipant(conversationId, user);

    const limit = toPositiveInt(query.limit, 30, 100);
    const filter = { conversation: conversationId };
    if (query.before !== undefined && query.before !== "") {
        if (typeof query.before !== "string" || !OBJECT_ID.test(query.before)) throw new HttpError(400, "Invalid 'before' id.");
        filter._id = { $lt: query.before };
    }

    const rows = await Message.find(filter).sort({ _id: -1 }).limit(limit + 1);
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).reverse().map(presentMessage);
    return { items, meta: { hasMore, limit } };
}

async function sendMessage(conversationId, user, body) {
    const text = body && typeof body.text === "string" ? body.text.trim() : "";
    if (!text) throw new HttpError(422, "Write a message first.", { text: "Write a message first." }, "VALIDATION_ERROR");
    if (text.length > Message.MAX_LENGTH) {
        const message = `Messages can be up to ${Message.MAX_LENGTH} characters.`;
        throw new HttpError(422, message, { text: message }, "VALIDATION_ERROR");
    }

    const conversation = await loadForParticipant(conversationId, user);
    const message = await Message.create({ conversation: conversation._id, sender: user._id, text });

    conversation.lastMessage = { text, sender: user._id, createdAt: message.createdAt };
    conversation.lastMessageAt = message.createdAt;
    await conversation.save();

    const presented = presentMessage(message);
    const recipientId = conversation.participants.find((id) => !id.equals(user._id));

    // Push to both people (the sender's other tabs included), then notify the recipient
    for (const id of conversation.participants) realtime.emitToUser(id, "message:new", { message: presented });
    await notify({ recipient: recipientId, actor: user._id, type: "message", conversation: conversation._id });

    return presented;
}

// The logged-in user opened the conversation: everything the other person wrote is now read
async function markRead(conversationId, user) {
    const conversation = await loadForParticipant(conversationId, user);
    const now = new Date();

    const result = await Message.updateMany(
        { conversation: conversation._id, sender: { $ne: user._id }, readAt: null },
        { $set: { readAt: now } }
    );
    await Notification.updateMany(
        { recipient: user._id, type: "message", conversation: conversation._id, readAt: null },
        { $set: { readAt: now } }
    );

    if (result.modifiedCount) {
        for (const id of conversation.participants) {
            realtime.emitToUser(id, "messages:read", { conversationId: String(conversation._id), readerId: String(user._id) });
        }
    }
    return { updated: result.modifiedCount };
}

// Used when an account is deleted
async function removeUserData(userId) {
    const conversations = await Conversation.find({ participants: userId }).select("_id");
    const ids = conversations.map((conversation) => conversation._id);
    await Message.deleteMany({ conversation: { $in: ids } });
    await Conversation.deleteMany({ _id: { $in: ids } });
    await Notification.deleteMany({ $or: [{ recipient: userId }, { actor: userId }] });
}

module.exports = { startConversation, listConversations, getMessages, sendMessage, markRead, removeUserData };
