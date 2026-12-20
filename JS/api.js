/*
 * DevHub API client. The ONLY file that talks to the server.
 * dashboard.js calls window.DevHub.api and never touches fetch or localStorage.
 *
 * Backend contract (MongoDB + Express). JSON everywhere, "Authorization: Bearer <token>" if a token is stored.
 *
 *   POST   /auth/register       -> 201  { message, data: user }   body: { fullName, email, password, confirmPassword }
 *   POST   /auth/login          -> 200  { message, token, data: user }   body: { email, password, remember }
 *   POST   /auth/logout         -> 200  { message }
 *   GET    /users/me            -> 200  { data: user }      (needs login)      user = { fullName, bio, skills: [string], github, linkedin, profileImage, ... }
 *   GET    /projects            -> 200  { data: [project], meta }
 *   POST   /projects            -> 201  { data: project }
 *                                  body: { title, description, technologies: [string], difficulty, githubUrl, liveDemo }
 *   POST   /projects/:id/like   -> 200  { likes, likedByMe }   (like)
 *   DELETE /projects/:id/like   -> 200  { likes, likedByMe }   (unlike)
 *
 *   project = { id | _id, title, description, technologies: [string], difficulty: "Beginner" | "Intermediate" | "Advanced",
 *               likes (count), likedByMe, createdAt (ISO string), githubUrl, liveDemo }
 *
 *   Errors: any non-2xx status with { message, code } and, for validation (422), { errors: { fieldName: "message" } }
 *   Login errors the UI reacts to: INVALID_CREDENTIALS, TOKEN_MISSING, TOKEN_EXPIRED, TOKEN_INVALID, USER_NOT_FOUND,
 *   EMAIL_TAKEN, RATE_LIMITED, FORBIDDEN
 *
 * The form uses the names tech / github / demo; the server uses technologies / githubUrl / liveDemo.
 * This file translates in both directions so the rest of the UI never has to care.
 */
(function () {
    const config = window.DEVHUB_CONFIG;
    const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

    class ApiError extends Error {
        constructor(message, { status = 0, fields = null, code = null } = {}) {
            super(message);
            this.name = "ApiError";
            this.status = status;
            this.fields = fields; // { fieldName: message } for validation errors
            this.code = code;     // short reason from the server, for example TOKEN_EXPIRED
        }
    }

    // ===== Login session =====
    // "Remember me" keeps the token in localStorage; otherwise it lives in sessionStorage and
    // disappears when the tab closes. The server also sets an httpOnly cookie for same-site deployments.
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

    // When the token stops working, according to the token itself (0 if it cannot be read)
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

    // ===== Turn whatever the server sends into the one shape the UI uses =====
    function safeLink(value) {
        if (typeof value !== "string" || !value || value === "#") return "";
        try { return ["http:", "https:"].includes(new URL(value).protocol) ? value : ""; } catch (e) { return ""; }
    }

    function normalizeProject(raw) {
        if (!raw || typeof raw !== "object") return null;
        const id = raw.id ?? raw._id;
        const tech = Array.isArray(raw.tech) ? raw.tech : raw.technologies;
        if ((typeof id !== "string" && !Number.isFinite(id)) || typeof raw.title !== "string"
            || typeof raw.description !== "string" || !Array.isArray(tech) || !DIFFICULTIES.includes(raw.difficulty)) return null;

        return {
            id,
            title: raw.title,
            description: raw.description,
            tech: tech.filter((t) => typeof t === "string"),
            difficulty: raw.difficulty,
            likes: Number(raw.likes ?? raw.likesCount) || 0,
            likedByMe: Boolean(raw.likedByMe),
            date: String(raw.createdAt ?? raw.date ?? ""),
            github: safeLink(raw.githubUrl ?? raw.github),   // never trust links from storage or a server
            demo: safeLink(raw.liveDemo ?? raw.demo)
        };
    }

    function normalizeProfile(raw) {
        const name = raw?.fullName ?? raw?.name;
        if (!raw || typeof raw !== "object" || typeof name !== "string") return null;
        return {
            name,
            username: String(raw.username ?? ""),
            bio: String(raw.bio ?? ""),
            skills: Array.isArray(raw.skills) ? raw.skills.filter((s) => typeof s === "string") : [],
            followers: Number(raw.followers) || 0,
            following: Number(raw.following) || 0
        };
    }

    const unwrap = (body) => (body && typeof body === "object" && !Array.isArray(body) && "data" in body ? body.data : body);

    // Server field names -> the form's field names, for validation errors
    const FORM_FIELDS = { technologies: "tech", githubUrl: "github", liveDemo: "demo" };
    const toFormFields = (errors) => (errors
        ? Object.fromEntries(Object.entries(errors).map(([name, message]) => [FORM_FIELDS[name] ?? name, message]))
        : null);

    // ===== Real backend (used when USE_MOCK_API is false) =====
    function createHttpApi() {
        async function request(path, { method = "GET", body, auth = true } = {}) {
            const headers = { Accept: "application/json" };
            if (body) headers["Content-Type"] = "application/json";
            const token = auth ? session.getToken() : null;
            if (token) headers.Authorization = `Bearer ${token}`;

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), config.REQUEST_TIMEOUT_MS);
            let response;
            try {
                response = await fetch(config.API_BASE_URL + path, {
                    method, headers, signal: controller.signal, body: body ? JSON.stringify(body) : undefined
                });
            } catch (e) {
                throw new ApiError("Can't reach the server. Check your connection and try again.");
            } finally {
                clearTimeout(timer);
            }

            const data = response.status === 204 ? null : await response.json().catch(() => null);
            if (!response.ok) {
                // A rejected login token (missing, expired, invalid) sends the user back to the login page
                if (response.status === 401 && auth && data?.code !== "INVALID_CREDENTIALS") {
                    session.expire(data?.code === "TOKEN_EXPIRED" ? "expired" : "login");
                }
                throw new ApiError(data?.message || `Something went wrong (error ${response.status}).`,
                    { status: response.status, fields: toFormFields(data?.errors), code: data?.code || null });
            }
            return data;
        }

        return {
            async register(input) {
                const body = { fullName: input.fullName, email: input.email, password: input.password, confirmPassword: input.confirmPassword };
                return unwrap(await request("/auth/register", { method: "POST", body, auth: false }));
            },
            async login({ email, password, remember }) {
                const result = await request("/auth/login", { method: "POST", body: { email, password, remember }, auth: false });
                if (typeof result?.token !== "string") throw new ApiError("The server sent an unexpected response.");
                return { token: result.token, user: result.data };
            },
            async logout() {
                await request("/auth/logout", { method: "POST", auth: false }).catch(() => {});
            },
            async getProjects() {
                const data = unwrap(await request("/projects"));
                return Array.isArray(data) ? data : data?.projects ?? [];
            },
            async getProfile() {
                return unwrap(await request("/users/me")); // the logged-in user once login exists (Day 9)
            },
            async createProject(input) {
                const body = {
                    title: input.title,
                    description: input.description,
                    technologies: input.tech,
                    difficulty: input.difficulty,
                    githubUrl: input.github,
                    liveDemo: input.demo
                };
                const data = unwrap(await request("/projects", { method: "POST", body }));
                return data?.project ?? data;
            },
            async setLike(id, liked) {
                return unwrap(await request(`/projects/${encodeURIComponent(id)}/like`, { method: liked ? "POST" : "DELETE" }));
            }
        };
    }

    const impl = config.USE_MOCK_API ? window.DevHubMock.create({ ApiError, config }) : createHttpApi();

    // ===== Public API used by the UI =====
    const api = {
        async register(input) {
            if (!impl.register) throw new ApiError("Signing up needs the real server. Set USE_MOCK_API to false in js/config.js.");
            return impl.register(input);
        },
        async login({ email, password, remember = false }) {
            if (!impl.login) throw new ApiError("Logging in needs the real server. Set USE_MOCK_API to false in js/config.js.");
            const { token, user } = await impl.login({ email, password, remember });
            session.save(token, user, remember);
            return user;
        },
        async logout() {
            try {
                if (impl.logout) await impl.logout();
            } finally {
                session.clear();
            }
        },
        async getProjects() {
            const list = await impl.getProjects();
            return (Array.isArray(list) ? list : []).map(normalizeProject).filter(Boolean);
        },
        async getProfile() {
            return normalizeProfile(await impl.getProfile());
        },
        async createProject(input) {
            const project = normalizeProject(await impl.createProject(input));
            if (!project) throw new ApiError("The server sent an unexpected response.");
            return project;
        },
        async setLike(id, liked) {
            const result = await impl.setLike(id, liked);
            return { likes: Number(result?.likes ?? result?.likesCount) || 0, likedByMe: result?.likedByMe ?? liked };
        }
    };

    window.DevHub = Object.freeze({ api, ApiError, config, session });
})();
