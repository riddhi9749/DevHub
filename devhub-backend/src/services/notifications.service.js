// Notifications: created by other features (follow, like, save, message), read through the API.
const Notification = require("../models/Notification");
const HttpError = require("../utils/HttpError");
const realtime = require("../realtime");

const AUTHOR_FIELDS = "fullName profileImage";
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const toPositiveInt = (value, fallback, max) => Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);
const isTrue = (value) => value === true || value === "true";

function present(notification) {
    const json = notification.toJSON ? notification.toJSON() : notification;
    const actor = json.actor && typeof json.actor === "object" && json.actor.fullName !== undefined ? json.actor : null;
    const project = json.project && typeof json.project === "object" && json.project.title !== undefined ? json.project : null;
    return {
        id: String(json.id ?? json._id),
        type: json.type,
        actor: actor ? { id: String(actor.id ?? actor._id), fullName: actor.fullName, profileImage: actor.profileImage || "" } : null,
        project: project ? { id: String(project.id ?? project._id), title: project.title } : null,
        conversationId: json.conversation ? String(json.conversation) : null,
        count: json.count || 1,
        read: Boolean(json.readAt),
        createdAt: json.updatedAt || json.createdAt // a folded message notification moves to "just now"
    };
}

const populate = (query) => query.populate("actor", AUTHOR_FIELDS).populate("project", "title");

const unreadCount = (userId) => Notification.countDocuments({ recipient: userId, readAt: null });

// Create (or fold into an existing) notification. Never throws: a notification problem must not
// break the like, save, follow or message that caused it.
async function notify({ recipient, actor, type, project = null, conversation = null }) {
    try {
        if (!recipient || String(recipient) === String(actor)) return null; // never notify yourself

        const same = { recipient, actor, type, project, conversation };
        let notification;

        if (type === "message") {
            // Many messages in a row become one notification with a counter
            const existing = await Notification.findOneAndUpdate(
                { ...same, readAt: null },
                { $inc: { count: 1 } }, // also refreshes updatedAt
                { returnDocument: "after" }
            );
            notification = existing || (await Notification.create(same));
        } else {
            // The same person liking, saving or following again within a day is not news
            const recent = await Notification.exists({ ...same, createdAt: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } });
            if (recent) return null;
            notification = await Notification.create(same);
        }

        const full = await populate(Notification.findById(notification._id));
        realtime.emitToUser(recipient, "notification:new", { notification: present(full), unreadCount: await unreadCount(recipient) });
        return full;
    } catch (error) {
        console.error("Could not create notification:", error.message);
        return null;
    }
}

async function listNotifications(user, query = {}) {
    const limit = toPositiveInt(query.limit, 20, 50);
    const filter = { recipient: user._id };
    if (isTrue(query.unread)) filter.readAt = null;

    const [items, unread] = await Promise.all([
        populate(Notification.find(filter).sort({ updatedAt: -1, _id: -1 }).limit(limit)),
        unreadCount(user._id)
    ]);
    return { items: items.map(present), meta: { unreadCount: unread, limit } };
}

// Only the recipient can mark a notification as read; anyone else gets 404 (the id is not revealed)
async function markRead(user, id) {
    const notification = await Notification.findOneAndUpdate(
        { _id: id, recipient: user._id },
        { $set: { readAt: new Date() } },
        { returnDocument: "after" }
    );
    if (!notification) throw new HttpError(404, "Notification not found.");
    return { read: true, unreadCount: await unreadCount(user._id) };
}

async function markAllRead(user) {
    const result = await Notification.updateMany({ recipient: user._id, readAt: null }, { $set: { readAt: new Date() } });
    return { updated: result.modifiedCount, unreadCount: 0 };
}

module.exports = { notify, listNotifications, markRead, markAllRead };
