// Database logic for projects. Controllers call these functions; nothing here touches req or res.
const Project = require("../models/Project");
const HttpError = require("../utils/HttpError");

const { DIFFICULTIES } = Project;
const AUTHOR_FIELDS = "fullName profileImage";
const OBJECT_ID = /^[a-f\d]{24}$/i;

// Only these fields can be set from a request body (blocks mass assignment)
const EDITABLE = ["title", "description", "technologies", "difficulty", "githubUrl", "liveDemo"];

const pick = (body, keys) =>
    Object.fromEntries(keys.filter((key) => body && Object.prototype.hasOwnProperty.call(body, key)).map((key) => [key, body[key]]));

const isText = (value) => typeof value === "string";
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toPositiveInt = (value, fallback, max) => Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);

// What the client receives: likes as a count, plus whether the viewer (if logged in) liked it
function present(project, viewer) {
    return {
        ...project.toJSON(),
        likes: project.likes.length,
        likedByMe: viewer ? project.likes.some((userId) => userId.equals(viewer._id)) : false
    };
}

// Only the author may change or delete a project
function assertOwner(project, user) {
    if (!project.author.equals(user._id)) {
        throw new HttpError(403, "You can only edit or delete your own projects.", null, "FORBIDDEN");
    }
}

async function listProjects(query, viewer) {
    const filter = {};

    if (isText(query.difficulty) && query.difficulty) {
        if (!DIFFICULTIES.includes(query.difficulty)) throw new HttpError(400, "Invalid difficulty filter.");
        filter.difficulty = query.difficulty;
    }
    if (isText(query.technology) && query.technology) {
        filter.technologies = { $regex: `^${escapeRegex(query.technology)}$`, $options: "i" };
    }
    if (isText(query.search) && query.search.trim()) {
        const pattern = new RegExp(escapeRegex(query.search.trim()), "i");
        filter.$or = [{ title: pattern }, { description: pattern }, { technologies: pattern }];
    }
    if (isText(query.author) && query.author) {
        if (!OBJECT_ID.test(query.author)) throw new HttpError(400, "Invalid author id.");
        filter.author = query.author;
    }

    const sort = query.sort === "oldest" ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 };
    const page = toPositiveInt(query.page, 1, 10000);
    const limit = toPositiveInt(query.limit, 100, 200);

    const [projects, total] = await Promise.all([
        Project.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate("author", AUTHOR_FIELDS),
        Project.countDocuments(filter)
    ]);

    return {
        items: projects.map((project) => present(project, viewer)),
        meta: { total, page, limit, pages: Math.ceil(total / limit) }
    };
}

async function getProject(id, viewer) {
    const project = await Project.findById(id).populate("author", AUTHOR_FIELDS);
    if (!project) throw new HttpError(404, "Project not found.");
    return present(project, viewer);
}

async function createProject(body, user) {
    const project = await Project.create({ ...pick(body, EDITABLE), author: user._id });
    await project.populate("author", AUTHOR_FIELDS);
    return present(project, user);
}

async function updateProject(id, body, user) {
    const changes = pick(body, EDITABLE);
    if (!Object.keys(changes).length) throw new HttpError(400, "Send at least one field to update.");

    const project = await Project.findById(id);
    if (!project) throw new HttpError(404, "Project not found.");
    assertOwner(project, user);

    project.set(changes);
    await project.save(); // runs validation
    await project.populate("author", AUTHOR_FIELDS);
    return present(project, user);
}

async function deleteProject(id, user) {
    const project = await Project.findById(id);
    if (!project) throw new HttpError(404, "Project not found.");
    assertOwner(project, user);
    await project.deleteOne();
}

// $addToSet / $pull are atomic and make liking twice harmless
async function setLike(id, liked, user) {
    const update = liked ? { $addToSet: { likes: user._id } } : { $pull: { likes: user._id } };
    const project = await Project.findByIdAndUpdate(id, update, { returnDocument: "after" });
    if (!project) throw new HttpError(404, "Project not found.");
    return { likes: project.likes.length, likedByMe: liked };
}

module.exports = { listProjects, getProject, createProject, updateProject, deleteProject, setLike };
