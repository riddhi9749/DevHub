// Socket.IO: instant delivery of messages, notifications and online status.
// The REST API stays the source of truth; sockets only PUSH what the API already saved.
const { Server } = require("socket.io");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const { verifyToken } = require("../utils/token");
const { corsOptions } = require("../config/cors");

const OBJECT_ID = /^[a-f\d]{24}$/i;

let io = null;
const connections = new Map(); // userId -> Set of socket ids (one person can have several tabs open)

const room = (userId) => `user:${userId}`;
const isOnline = (userId) => connections.has(String(userId));

function emitToUser(userId, event, payload) {
    if (io) io.to(room(userId)).emit(event, payload);
}

// Tell everybody who has a conversation with this user that they went online or offline
async function broadcastPresence(userId, online, lastSeenAt) {
    try {
        const conversations = await Conversation.find({ participants: userId }).select("participants");
        const peers = new Set();
        for (const conversation of conversations) {
            for (const id of conversation.participants) if (!id.equals(userId)) peers.add(String(id));
        }
        for (const peer of peers) emitToUser(peer, "presence:update", { userId: String(userId), online, lastSeenAt });
    } catch (error) {
        console.error("Presence broadcast failed:", error.message);
    }
}

// A socket may connect only with a valid login token of an account that still exists
async function authenticateSocket(socket, next) {
    try {
        const token = socket.handshake.auth && socket.handshake.auth.token;
        if (typeof token !== "string" || !token) return next(new Error("TOKEN_MISSING"));

        const payload = verifyToken(token);
        if (!OBJECT_ID.test(payload.sub || "")) return next(new Error("TOKEN_INVALID"));

        const user = await User.findById(payload.sub).select("_id passwordChangedAt");
        if (!user) return next(new Error("USER_NOT_FOUND"));
        if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
            return next(new Error("TOKEN_INVALID"));
        }

        socket.data.userId = String(user._id);
        next();
    } catch (error) {
        next(new Error(error.name === "TokenExpiredError" ? "TOKEN_EXPIRED" : "TOKEN_INVALID"));
    }
}

function init(httpServer) {
    io = new Server(httpServer, {
        cors: corsOptions,
        maxHttpBufferSize: 10 * 1024, // clients never send big payloads
        serveClient: true // the browser loads the client library from /socket.io/socket.io.js
    });
    io.use(authenticateSocket);

    io.on("connection", (socket) => {
        const { userId } = socket.data;
        socket.join(room(userId));

        const sockets = connections.get(userId) || new Set();
        const firstTab = sockets.size === 0;
        sockets.add(socket.id);
        connections.set(userId, sockets);
        if (firstTab) broadcastPresence(userId, true, null);

        socket.on("disconnect", async () => {
            const open = connections.get(userId);
            if (!open) return;
            open.delete(socket.id);
            if (open.size) return; // still connected in another tab

            connections.delete(userId);
            const lastSeenAt = new Date();
            try {
                await User.updateOne({ _id: userId }, { lastSeenAt });
            } catch (error) {
                console.error("Could not save last seen time:", error.message);
            }
            broadcastPresence(userId, false, lastSeenAt);
        });
    });

    return io;
}

async function close() {
    if (io) await io.close();
    io = null;
    connections.clear();
}

module.exports = { init, close, emitToUser, isOnline };
