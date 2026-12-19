/*
 * DevHub API client. The ONLY file that talks to the server.
 * dashboard.js calls window.DevHub.api and never touches fetch or localStorage.
 *
 * Backend contract (what Day 8 must provide). JSON everywhere, "Authorization: Bearer <token>" if a token is stored.
 *
 *   GET    /projects        -> 200  [project] or { data: [project] }
 *   GET    /users/1         -> 200  user or { data: user }   { name, username, bio, skills: [string], followers, following }
 *   POST   /projects        -> 201  project  or { data: project }
 *                              body: { title, description, tech: [string], difficulty, github, demo }
 *   POST   /projects/:id/like   -> 200 { likes, likedByMe }   (like)
 *   DELETE /projects/:id/like   -> 200 { likes, likedByMe }   (unlike)
 *
 *   project = { id | _id, title, description, tech: [string], difficulty: "Beginner" | "Intermediate" | "Advanced",
 *               likes | likesCount, likedByMe, createdAt | date (ISO string), github, demo }
 *
 *   Errors: any non-2xx status with { message } and, for validation (422), { errors: { fieldName: "message" } }
 */
(function () {
    const config = window.DEVHUB_CONFIG;
    const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

    class ApiError extends Error {
        constructor(message, { status = 0, fields = null } = {}) {
            super(message);
            this.name = "ApiError";
            this.status = status;
            this.fields = fields; // { fieldName: message } for validation errors
        }
    }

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
            github: safeLink(raw.github),   // never trust links from storage or a server
            demo: safeLink(raw.demo)
        };
    }

    function normalizeProfile(raw) {
        if (!raw || typeof raw !== "object" || typeof raw.name !== "string") return null;
        return {
            name: raw.name,
            username: String(raw.username ?? ""),
            bio: String(raw.bio ?? ""),
            skills: Array.isArray(raw.skills) ? raw.skills.filter((s) => typeof s === "string") : [],
            followers: Number(raw.followers) || 0,
            following: Number(raw.following) || 0
        };
    }

    const unwrap = (body) => (body && typeof body === "object" && !Array.isArray(body) && "data" in body ? body.data : body);

    // ===== Real backend (used when USE_MOCK_API is false) =====
    function createHttpApi() {
        async function request(path, { method = "GET", body } = {}) {
            const headers = { Accept: "application/json" };
            if (body) headers["Content-Type"] = "application/json";
            let token = null;
            try { token = localStorage.getItem("token"); } catch (e) { /* storage blocked */ }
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
                throw new ApiError(data?.message || `Something went wrong (error ${response.status}).`,
                    { status: response.status, fields: data?.errors || null });
            }
            return data;
        }

        return {
            async getProjects() {
                const data = unwrap(await request("/projects"));
                return Array.isArray(data) ? data : data?.projects ?? [];
            },
            async getProfile() {
                return unwrap(await request("/users/1")); // becomes "the logged-in user" once login exists
            },
            async createProject(input) {
                const data = unwrap(await request("/projects", { method: "POST", body: input }));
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

    window.DevHub = Object.freeze({ api, ApiError, config });
})();