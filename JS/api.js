/*
 * DevHub API client. The ONLY file that talks to the server.
 * The UI calls window.DevHub.api and never uses fetch or the token storage directly.
 *
 * Every request sends "Authorization: Bearer <token>" when a login exists.
 * Errors are thrown as ApiError { message, status, code, fields }.
 */
(function () {
    const config = window.DEVHUB_CONFIG;
    const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
    const SERVER_ORIGIN = new URL(config.API_BASE_URL, window.location.href).origin;

    class ApiError extends Error {
        constructor(message, { status = 0, fields = null, code = null, aborted = false } = {}) {
            super(message);
            this.name = "ApiError";
            this.status = status;
            this.fields = fields; // { fieldName: message } for validation errors
            this.code = code;     // short reason from the server, for example TOKEN_EXPIRED
            this.aborted = aborted;
        }
    }

    // ===== Login session =====
    // "Remember me" keeps the token in localStorage; otherwise it lives in sessionStorage.
    const TOKEN_KEY = "devhub_token";
    const USER_KEY = "devhub_user";

    const stores = () => {
        const list = [];
        for (const name of ["sessionStorage", "localStorage"]) {
            try { list.push(window[name]); } catch (e) { /* storage blocked */ }
        }
        return list;
    };

    function readStored(key) {
        for (const store of stores()) {
            try {
                const value = store.getItem(key);
                if (value) return value;
            } catch (e) { /* ignore */ }
        }
        return null;
    }

    function tokenExpiry(token) {
        try {
            const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
            const payload = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
            return typeof payload.exp === "number" ? payload.exp * 1000 : 0;
        } catch (e) {
            return 0;
        }
    }

    const session = {
        getToken: () => readStored(TOKEN_KEY),
        getUser() {
            try { return JSON.parse(readStored(USER_KEY)); } catch (e) { return null; }
        },
        isLoggedIn() {
            const token = readStored(TOKEN_KEY);
            return Boolean(token) && tokenExpiry(token) > Date.now();
        },
        save(token, user, remember = false) {
            session.clear();
            try {
                const target = remember ? window.localStorage : window.sessionStorage;
                target.setItem(TOKEN_KEY, token);
                target.setItem(USER_KEY, JSON.stringify({ id: user?.id, fullName: user?.fullName }));
            } catch (e) {
                throw new ApiError("Your browser is blocking storage, so the login cannot be kept. Allow site data and try again.");
            }
        },
        // Keep the stored display name in step with a profile edit
        updateUser(fields) {
            for (const store of stores()) {
                try {
                    const current = JSON.parse(store.getItem(USER_KEY) || "null");
                    if (current) store.setItem(USER_KEY, JSON.stringify({ ...current, ...fields }));
                } catch (e) { /* ignore */ }
            }
        },
        clear() {
            for (const store of stores()) {
                try { store.removeItem(TOKEN_KEY); store.removeItem(USER_KEY); } catch (e) { /* ignore */ }
            }
        },
        // The login is no longer valid: forget it and go to the login page (unless already there)
        expire(reason = "login") {
            session.clear();
            const page = window.location.pathname.split("/").pop() || "";
            if (/^(login|signup)\.html$/.test(page)) return;
            window.location.replace(`login.html?reason=${reason}&next=${encodeURIComponent(page)}`);
        }
    };

    // ===== Server data -> the one shape the UI uses =====
    function safeLink(value) {
        if (typeof value !== "string" || !value || value === "#") return "";
        try { return ["http:", "https:"].includes(new URL(value).protocol) ? value : ""; } catch (e) { return ""; }
    }

    const imageUrl = (value) => (typeof value === "string" && /^\/uploads\/projects\/[\w.-]+$/.test(value) ? SERVER_ORIGIN + value : "");

    function normalizeProject(raw) {
        if (!raw || typeof raw !== "object") return null;
        const id = raw.id ?? raw._id;
        const tech = Array.isArray(raw.tech) ? raw.tech : raw.technologies;
        if (typeof id !== "string" || typeof raw.title !== "string" || typeof raw.description !== "string"
            || !Array.isArray(tech) || !DIFFICULTIES.includes(raw.difficulty)) return null;

        const author = raw.author && typeof raw.author === "object" ? raw.author : null;
        return {
            id,
            title: raw.title,
            description: raw.description,
            tech: tech.filter((t) => typeof t === "string"),
            difficulty: raw.difficulty,
            likes: Number(raw.likes ?? raw.likesCount) || 0,
            likedByMe: Boolean(raw.likedByMe),
            saved: Boolean(raw.savedByMe),
            date: String(raw.createdAt ?? ""),
            github: safeLink(raw.githubUrl),
            demo: safeLink(raw.liveDemo),
            thumbnail: imageUrl(raw.thumbnail),
            isOwner: Boolean(raw.isOwner),
            authorFollowed: Boolean(raw.authorFollowed),
            author: author ? { id: String(author.id ?? author._id ?? ""), name: String(author.fullName ?? ""), avatar: safeLink(author.profileImage) } : null
        };
    }

    function normalizeMeta(raw, count) {
        const total = Number(raw?.total) || 0;
        return {
            total,
            page: Number(raw?.page) || 1,
            limit: Number(raw?.limit) || count || 9,
            pages: Number(raw?.pages) || 1,
            hasPrev: Boolean(raw?.hasPrev),
            hasNext: Boolean(raw?.hasNext)
        };
    }

    // Used for the logged-in user (/users/me) and for public profiles (/users/:id)
    function normalizeProfile(raw) {
        if (!raw || typeof raw !== "object" || typeof raw.fullName !== "string") return null;
        return {
            id: String(raw.id ?? ""),
            name: raw.fullName,
            bio: String(raw.bio ?? ""),
            skills: Array.isArray(raw.skills) ? raw.skills.filter((s) => typeof s === "string") : [],
            github: safeLink(raw.github),
            linkedin: safeLink(raw.linkedin),
            avatar: safeLink(raw.profileImage),
            joined: String(raw.createdAt ?? ""),
            totalProjects: Number(raw.totalProjects) || 0,
            totalLikes: Number(raw.totalLikes) || 0,
            followers: Number(raw.followersCount) || 0,
            following: Number(raw.followingCount) || 0,
            isOwner: Boolean(raw.isOwner),
            isFollowing: Boolean(raw.isFollowing)
        };
    }

    // ===== Messages and notifications =====
    function normalizePerson(raw) {
        if (!raw || typeof raw !== "object") return null;
        return {
            id: String(raw.id ?? ""),
            name: String(raw.fullName ?? "Unknown developer"),
            avatar: safeLink(raw.profileImage),
            online: Boolean(raw.online),
            lastSeenAt: raw.lastSeenAt ? String(raw.lastSeenAt) : ""
        };
    }

    function normalizeMessage(raw) {
        if (!raw || typeof raw.id !== "string" || typeof raw.text !== "string") return null;
        return {
            id: raw.id,
            conversationId: String(raw.conversationId ?? ""),
            senderId: String(raw.senderId ?? ""),
            text: raw.text,
            createdAt: String(raw.createdAt ?? ""),
            read: Boolean(raw.read)
        };
    }

    function normalizeConversation(raw) {
        const participant = normalizePerson(raw?.participant);
        if (!raw || typeof raw.id !== "string" || !participant) return null;
        const last = raw.lastMessage && typeof raw.lastMessage.text === "string" ? raw.lastMessage : null;
        return {
            id: raw.id,
            participant,
            lastMessage: last ? { text: last.text, senderId: String(last.senderId ?? ""), createdAt: String(last.createdAt ?? "") } : null,
            unread: Number(raw.unreadCount) || 0,
            updatedAt: String(raw.updatedAt ?? "")
        };
    }

    function normalizeNotification(raw) {
        if (!raw || typeof raw.id !== "string" || !["follow", "like", "save", "message"].includes(raw.type)) return null;
        const actor = raw.actor && typeof raw.actor === "object" ? raw.actor : null;
        return {
            id: raw.id,
            type: raw.type,
            actor: actor ? { id: String(actor.id ?? ""), name: String(actor.fullName ?? "Someone"), avatar: safeLink(actor.profileImage) } : { id: "", name: "Someone", avatar: "" },
            project: raw.project && typeof raw.project.title === "string" ? { id: String(raw.project.id ?? ""), title: raw.project.title } : null,
            conversationId: raw.conversationId ? String(raw.conversationId) : "",
            count: Number(raw.count) || 1,
            read: Boolean(raw.read),
            createdAt: String(raw.createdAt ?? "")
        };
    }

    const unwrap = (body) => (body && typeof body === "object" && !Array.isArray(body) && "data" in body ? body.data : body);

    // Server field names -> the form's field names, for validation errors
    const FORM_FIELDS = { technologies: "tech", githubUrl: "github", liveDemo: "demo" };
    const toFormFields = (errors) => (errors && typeof errors === "object"
        ? Object.fromEntries(Object.entries(errors).map(([name, message]) => [FORM_FIELDS[name] ?? name, message]))
        : null);

    // ===== HTTP =====
    async function request(path, { method = "GET", json, form, query, auth = true, signal } = {}) {
        const headers = { Accept: "application/json" };
        let body;
        if (form) body = form; // the browser sets the multipart boundary itself
        else if (json) { headers["Content-Type"] = "application/json"; body = JSON.stringify(json); }

        const token = auth ? session.getToken() : null;
        if (token) headers.Authorization = `Bearer ${token}`;

        let url = config.API_BASE_URL + path;
        if (query) {
            const params = new URLSearchParams();
            for (const [key, value] of Object.entries(query)) {
                if (value !== undefined && value !== null && value !== "") params.set(key, value);
            }
            if ([...params].length) url += `?${params}`;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort("timeout"), config.REQUEST_TIMEOUT_MS);
        const onAbort = () => controller.abort("cancelled");
        if (signal) signal.aborted ? onAbort() : signal.addEventListener("abort", onAbort, { once: true });

        let response;
        try {
            response = await fetch(url, { method, headers, body, signal: controller.signal });
        } catch (e) {
            if (controller.signal.reason === "cancelled") throw new ApiError("Request cancelled.", { aborted: true });
            throw new ApiError(controller.signal.reason === "timeout"
                ? "The server took too long to answer. Try again."
                : "Can't reach the server. Check your connection and try again.", { code: "NETWORK" });
        } finally {
            clearTimeout(timer);
            if (signal) signal.removeEventListener("abort", onAbort);
        }

        const data = response.status === 204 ? null : await response.json().catch(() => null);
        if (!response.ok) {
            const error = new ApiError(data?.message || `Something went wrong (error ${response.status}).`,
                { status: response.status, fields: toFormFields(data?.errors), code: data?.code || null });
            // A rejected login token (missing, expired, invalid) sends the user back to the login page
            if (response.status === 401 && auth && data?.code !== "INVALID_CREDENTIALS") {
                session.expire(data?.code === "TOKEN_EXPIRED" ? "expired" : "login");
            }
            throw error;
        }
        return data;
    }

    // Project form values -> multipart body (needed to send the image)
    function projectForm(input) {
        const form = new FormData();
        form.set("title", input.title ?? "");
        form.set("description", input.description ?? "");
        form.set("technologies", (input.tech ?? []).join(","));
        form.set("difficulty", input.difficulty ?? "");
        form.set("githubUrl", input.github ?? "");
        form.set("liveDemo", input.demo ?? "");
        if (input.thumbnail instanceof File) form.set("thumbnail", input.thumbnail);
        if (input.removeThumbnail) form.set("removeThumbnail", "true");
        return form;
    }

    const listOf = (body) => {
        const items = (Array.isArray(body?.data) ? body.data : []).map(normalizeProject).filter(Boolean);
        return { items, meta: normalizeMeta(body?.meta, items.length) };
    };

    const enc = encodeURIComponent;
    const toProject = (body) => {
        const project = normalizeProject(unwrap(body));
        if (!project) throw new ApiError("The server sent an unexpected response.");
        return project;
    };

    // ===== Public API used by the UI =====
    const api = {
        async register(input) {
            const json = { fullName: input.fullName, email: input.email, password: input.password, confirmPassword: input.confirmPassword };
            return unwrap(await request("/auth/register", { method: "POST", json, auth: false }));
        },
        async login({ email, password, remember = false }) {
            const result = await request("/auth/login", { method: "POST", json: { email, password, remember }, auth: false });
            if (typeof result?.token !== "string") throw new ApiError("The server sent an unexpected response.");
            session.save(result.token, result.data, remember);
            return result.data;
        },
        async logout() {
            try {
                await request("/auth/logout", { method: "POST", auth: false }).catch(() => {});
            } finally {
                session.clear();
            }
        },
        async getProfile(options = {}) {
            return normalizeProfile(unwrap(await request("/users/me", options)));
        },
        async getUser(id, options = {}) {
            const profile = normalizeProfile(unwrap(await request(`/users/${enc(id)}`, options)));
            if (!profile) throw new ApiError("The server sent an unexpected response.");
            return profile;
        },
        // input: { fullName, bio, skills: [string], github, linkedin, profileImage }
        async updateProfile(input) {
            const profile = normalizeProfile(unwrap(await request("/users/me", { method: "PUT", json: input })));
            if (!profile) throw new ApiError("The server sent an unexpected response.");
            session.updateUser({ fullName: profile.name });
            return profile;
        },
        async getSavedProjects(query, options = {}) {
            return listOf(await request("/users/me/saved", { query, ...options }));
        },
        async setSaved(id, saved) {
            const result = await request(`/projects/${enc(id)}/save`, { method: saved ? "POST" : "DELETE" });
            return { saved: result?.saved ?? saved };
        },
        parseNotification: normalizeNotification, // for notifications pushed over the socket
        parseMessage: normalizeMessage,

        // ----- Messages -----
        async startConversation(userId) {
            const conversation = normalizeConversation(unwrap(await request("/messages/conversation", { method: "POST", json: { userId } })));
            if (!conversation) throw new ApiError("The server sent an unexpected response.");
            return conversation;
        },
        async getConversations(options = {}) {
            const body = await request("/messages/conversations", options);
            return (Array.isArray(body?.data) ? body.data : []).map(normalizeConversation).filter(Boolean);
        },
        // Returns messages oldest -> newest. Pass { before: oldestMessageId } to load older ones.
        async getMessages(conversationId, { before, limit } = {}, options = {}) {
            const body = await request(`/messages/${enc(conversationId)}`, { query: { before, limit }, ...options });
            return { items: (Array.isArray(body?.data) ? body.data : []).map(normalizeMessage).filter(Boolean), hasMore: Boolean(body?.meta?.hasMore) };
        },
        async sendMessage(conversationId, text) {
            const message = normalizeMessage(unwrap(await request(`/messages/${enc(conversationId)}`, { method: "POST", json: { text } })));
            if (!message) throw new ApiError("The server sent an unexpected response.");
            return message;
        },
        async markConversationRead(conversationId) {
            await request(`/messages/${enc(conversationId)}/read`, { method: "PATCH" });
        },

        // ----- Notifications -----
        async getNotifications({ limit = 20, unread = false } = {}, options = {}) {
            const body = await request("/notifications", { query: { limit, unread: unread ? "true" : "" }, ...options });
            return {
                items: (Array.isArray(body?.data) ? body.data : []).map(normalizeNotification).filter(Boolean),
                unreadCount: Number(body?.meta?.unreadCount) || 0
            };
        },
        async markNotificationRead(id) {
            const result = await request(`/notifications/${enc(id)}/read`, { method: "PATCH" });
            return { unreadCount: Number(result?.unreadCount) || 0 };
        },
        async markAllNotificationsRead() {
            await request("/notifications/read-all", { method: "PATCH" });
        },

        async getStats(options = {}) {
            const data = unwrap(await request("/users/me/stats", options)) || {};
            return {
                totalProjects: Number(data.totalProjects) || 0,
                totalLikes: Number(data.totalLikes) || 0,
                followers: Number(data.followers) || 0,
                following: Number(data.following) || 0
            };
        },
        // query: { search, technology, difficulty, sort, page, limit }
        async getProjects(query, options = {}) {
            return listOf(await request("/projects", { query, ...options }));
        },
        async getMyProjects(query, options = {}) {
            return listOf(await request("/projects/my", { query, ...options }));
        },
        async getTechnologies({ mine = false } = {}, options = {}) {
            const body = await request("/projects/technologies", { query: { mine: mine ? "true" : "" }, ...options });
            return (Array.isArray(body?.data) ? body.data : []).filter((t) => typeof t === "string");
        },
        async createProject(input) {
            return toProject(await request("/projects", { method: "POST", form: projectForm(input) }));
        },
        async updateProject(id, input) {
            return toProject(await request(`/projects/${enc(id)}`, { method: "PUT", form: projectForm(input) }));
        },
        async deleteProject(id) {
            await request(`/projects/${enc(id)}`, { method: "DELETE" });
        },
        async setLike(id, liked) {
            const result = await request(`/projects/${enc(id)}/like`, { method: liked ? "POST" : "DELETE" });
            return { likes: Number(result?.likes ?? result?.likesCount) || 0, likedByMe: result?.likedByMe ?? liked };
        },
        async setFollow(userId, follow) {
            const result = await request(`/users/${enc(userId)}/follow`, { method: follow ? "POST" : "DELETE" });
            return { following: Boolean(result?.following), followersCount: Number(result?.followersCount) || 0 };
        }
    };

    window.DevHub = Object.freeze({ api, ApiError, config, session });
})();
