/*
 * Fake backend that lives in the browser. DELETE THIS FILE on Day 8
 * (and its <script> tag) once the real server is running.
 * It answers exactly like the real API will: async, with delays and errors.
 */
window.DevHubMock = {
    create({ ApiError, config }) {
        const PROJECTS_KEY = "devhubProjects";
        const LIKES_KEY = "likedProjects";

        const SEED = [
            { id: 1, title: "DevHub", description: "Portfolio platform where developers showcase their projects.", tech: ["HTML", "CSS", "JavaScript"], difficulty: "Beginner", likes: 42, date: "2026-12-10", github: "https://github.com", demo: "" },
            { id: 2, title: "Task Manager", description: "Kanban-style task board with sign in and drag and drop.", tech: ["React", "Node.js", "MongoDB"], difficulty: "Intermediate", likes: 31, date: "2026-11-22", github: "https://github.com", demo: "" },
            { id: 3, title: "Weather Now", description: "Live forecasts for any city using a public weather API.", tech: ["JavaScript", "API"], difficulty: "Beginner", likes: 18, date: "2026-10-30", github: "https://github.com", demo: "" },
            { id: 4, title: "Chat Rooms", description: "Real-time group chat with rooms and typing indicators.", tech: ["Node.js", "Socket.io"], difficulty: "Advanced", likes: 57, date: "2026-12-02", github: "https://github.com", demo: "" },
            { id: 5, title: "Expense Splitter", description: "Track shared bills and see who owes whom.", tech: ["React", "MongoDB"], difficulty: "Intermediate", likes: 24, date: "2026-09-14", github: "https://github.com", demo: "" },
            { id: 6, title: "Data Dashboard", description: "Charts and filters for exploring a CSV dataset.", tech: ["Python", "JavaScript"], difficulty: "Advanced", likes: 39, date: "2026-08-05", github: "https://github.com", demo: "" }
        ];

        const wait = () => new Promise((resolve) => setTimeout(resolve, config.MOCK_DELAY_MS));
        const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
        const write = (key, value) => {
            try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {
                throw new ApiError("Your browser blocked saving, so this change was not stored.", { status: 507 });
            }
        };

        const projects = () => { const saved = read(PROJECTS_KEY); return Array.isArray(saved) ? saved : SEED; };
        const likedIds = () => { const saved = read(LIKES_KEY); return new Set(Array.isArray(saved) ? saved : []); };
        // Stored "likes" is the base count; the viewer's own like is added on the way out
        const view = (project, liked) => ({ ...project, likes: project.likes + (liked.has(project.id) ? 1 : 0), likedByMe: liked.has(project.id) });

        return {
            async getProjects() {
                await wait();
                const liked = likedIds();
                return projects().map((p) => view(p, liked));
            },
            async createProject(input) {
                await wait();
                const all = projects();
                const project = {
                    id: Math.max(0, ...all.map((p) => Number(p.id) || 0)) + 1,
                    ...input,
                    likes: 0,
                    date: new Date().toISOString()
                };
                write(PROJECTS_KEY, [project, ...all]);
                return view(project, likedIds());
            },
            async setLike(id, liked) {
                await wait();
                const project = projects().find((p) => String(p.id) === String(id));
                if (!project) throw new ApiError("That project no longer exists.", { status: 404 });
                const ids = likedIds();
                liked ? ids.add(project.id) : ids.delete(project.id);
                write(LIKES_KEY, [...ids]);
                return view(project, ids);
            }
        };
    }
};