// Services hold the business rules and know nothing about req or res.
// When MongoDB arrives, only this file changes.
const { projects } = require("../data/seed");
const HttpError = require("../utils/HttpError");
const { validateProject } = require("../utils/validation");

const likedByMe = new Set(); // one shared "user" until login exists

// What the client sees: the stored likes plus the viewer's own like
const present = (p) => ({ ...p, likes: p.likes + (likedByMe.has(p.id) ? 1 : 0), likedByMe: likedByMe.has(p.id) });

function findProject(id) {
    const project = projects.find((p) => String(p.id) === id);
    if (!project) throw new HttpError(404, "That project no longer exists.");
    return project;
}

function listProjects() {
    return projects.map(present);
}

function createProject(body) {
    const input = validateProject(body);
    const project = {
        id: Math.max(0, ...projects.map((p) => p.id)) + 1,
        ...input,
        likes: 0,
        createdAt: new Date().toISOString()
    };
    projects.unshift(project);
    return present(project);
}

function setLike(id, liked) {
    const project = findProject(id);
    liked ? likedByMe.add(project.id) : likedByMe.delete(project.id);
    return { likes: present(project).likes, likedByMe: liked };
}

module.exports = { listProjects, createProject, setLike };