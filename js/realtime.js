// Socket.IO connection. One socket per page; pages subscribe with DevHubUI.realtime.on(event, handler).
// The Socket.IO browser library is loaded from the API server itself, so it always matches the server version.
// Everything still works through the REST API (and polling) if the socket cannot connect.
(function () {
    const { session, config } = window.DevHub;
    const ui = (window.DevHubUI = window.DevHubUI || {});

    const ORIGIN = new URL(config.API_BASE_URL, window.location.href).origin;
    const FATAL = ["TOKEN_EXPIRED", "TOKEN_INVALID", "TOKEN_MISSING", "USER_NOT_FOUND"];
    const EVENTS = ["message:new", "messages:read", "notification:new", "presence:update"];

    const handlers = new Map(); // event -> Set of functions
    let socket = null;
    let loading = null;
    let connected = false;

    function emit(event, payload) {
        for (const handler of handlers.get(event) || []) {
            try { handler(payload); } catch (error) { console.error(`Realtime handler for "${event}" failed:`, error); }
        }
    }

    function loadClient() {
        if (window.io) return Promise.resolve();
        if (!loading) {
            loading = new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = `${ORIGIN}/socket.io/socket.io.js`;
                script.onload = resolve;
                script.onerror = () => { loading = null; reject(new Error("Could not load the realtime client.")); };
                document.head.append(script);
            });
        }
        return loading;
    }

    async function connect() {
        if (socket || !session.isLoggedIn()) return;
        try {
            await loadClient();
        } catch (error) {
            emit("status", { connected: false });
            return;
        }

        socket = window.io(ORIGIN, {
            auth: (done) => done({ token: session.getToken() }), // read fresh on every (re)connect
            transports: ["websocket", "polling"],
            reconnectionDelayMax: 10000
        });

        socket.on("connect", () => { connected = true; emit("status", { connected: true }); });
        socket.on("disconnect", () => { connected = false; emit("status", { connected: false }); });
        socket.on("connect_error", (error) => {
            connected = false;
            if (FATAL.includes(error.message)) {
                socket.close();
                session.expire(error.message === "TOKEN_EXPIRED" ? "expired" : "login");
                return;
            }
            emit("status", { connected: false });
        });
        for (const event of EVENTS) socket.on(event, (payload) => emit(event, payload));
    }

    // Returns a function that removes the handler again
    function on(event, handler) {
        if (!handlers.has(event)) handlers.set(event, new Set());
        handlers.get(event).add(handler);
        return () => handlers.get(event).delete(handler);
    }

    ui.realtime = { connect, on, isConnected: () => connected };
})();
