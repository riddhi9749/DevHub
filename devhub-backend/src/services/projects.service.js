// Database logic for projects. Controllers call these functions; nothing here touches req or res.
const mongoose = require("mongoose");
const Project = require("../models/Project");
const User = require("../models/User");
const HttpError = require("../utils/HttpError");
const { saveProjectImage, deleteProjectImage } = require("../utils/imageUpload");
const Notification = require("../models/Notification");
const { notify } = require("./notifications.service");

const { DIFFICULTIES } = Project;
const AUTHOR_FIELDS = "fullName profileImage";
const OBJECT_ID = /^[a-f\d]{24}$/i;

// Only these fields can be set from a request body (blocks mass assignment).
// The thumbnail is set separately, from a checked upload.
const EDITABLE = ["title", "description", "technologies", "difficulty", "githubUrl", "liveDemo"];

const SORTS = {
    latest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    liked: { likesCount: -1, createdAt: -1, _id: -1 }
};

const pick = (body, keys) =>
    Object.fromEntries(keys.filter((key) => body && Object.prototype.hasOwnProperty.call(body, key)).map((key) => [key, body[key]]));

const isText = (value) => typeof value === "string";
const isTrue = (value) => value === true || value === "true";
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toPositiveInt = (value, fallback, max) => Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);

// "React, Node.js" or ["React", "Node.js"] -> ["React", "Node.js"]. Multipart forms send plain text.
const toList = (value) =>
    [].concat(value ?? [])
        .flatMap((item) => (typeof item === "string" ? item.split(",") : []))
        .map((item) => item.trim())
        .filter(Boolean);

function readChanges(body = {}) {
    const changes = pick(body, EDITABLE);
    if ("technologies" in changes) changes.technologies = toList(changes.technologies);
    return changes;
}

// What the client receives: likes as a count, plus what the viewer (if logged in) can do with it
function present(project, viewer) {
    const authorId = project.author && (project.author._id || project.author);
    return {
        ...project.toJSON(),
        likes: project.likes.length,
        likedByMe: viewer ? project.likes.some((userId) => userId.equals(viewer._id)) : false,
        savedByMe: viewer ? (viewer.saved || []).some((projectId) => projectId.equals(project._id)) : false,
        isOwner: viewer && authorId ? authorId.equals(viewer._id) : false,
        authorFollowed: viewer && authorId ? viewer.following.some((userId) => userId.equals(authorId)) : false
    };
}

// Only the author may change or delete a project
function assertOwner(project, user) {
    if (!project.author.equals(user._id)) {
        throw new HttpError(403, "You can only edit or delete your own projects.", null, "FORBIDDEN");
    }
}

// Explore (everyone's projects) and My Projects (mineOnly) share this one query.
// Filtering, sorting and paging all happen in MongoDB.
async function listProjects(query, viewer, { mineOnly = false, savedOnly = false } = {}) {
    const match = {};

    if (savedOnly) match._id = { $in: viewer.saved || [] };

    if (mineOnly) {
        match.author = viewer._id;
    } else if (isText(query.author) && query.author) {
        if (!OBJECT_ID.test(query.author)) throw new HttpError(400, "Invalid author id.");
        match.author = new mongoose.Types.ObjectId(query.author);
    }

    if (isText(query.difficulty) && query.difficulty) {
        if (!DIFFICULTIES.includes(query.difficulty)) throw new HttpError(400, "Invalid difficulty filter.");
        match.difficulty = query.difficulty;
    }
    if (isText(query.technology) && query.technology) {
        match.technologies = { $regex: `^${escapeRegex(query.technology)}$`, $options: "i" };
    }
    if (isText(query.search) && query.search.trim()) {
        const pattern = new RegExp(escapeRegex(query.search.trim().slice(0, 100)), "i");
        match.$or = [{ title: pattern }, { description: pattern }, { technologies: pattern }];
    }

    const sortName = isText(query.sort) && query.sort ? query.sort : "latest";
    if (!SORTS[sortName]) throw new HttpError(400, "Invalid sort option. Use latest, oldest or liked.");

    const page = toPositiveInt(query.page, 1, 100000);
    const limit = toPositiveInt(query.limit, 9, 50);

    // Newest/oldest can sort straight from the createdAt index; only "most liked" needs the computed count first
    const sortStages = sortName === "liked"
        ? [{ $addFields: { likesCount: { $size: { $ifNull: ["$likes", []] } } } }, { $sort: SORTS.liked }]
        : [{ $sort: SORTS[sortName] }];

    const [result] = await Project.aggregate([
        { $match: match },
        ...sortStages,
        { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "count" }] } }
    ]);

    const total = result.total[0] ? result.total[0].count : 0;
    const pages = Math.max(Math.ceil(total / limit), 1);

    const projects = result.items.map((raw) => Project.hydrate(raw));
    await Project.populate(projects, { path: "author", select: AUTHOR_FIELDS });

    return {
        items: projects.map((project) => present(project, viewer)),
        meta: { total, page, limit, pages, hasPrev: page > 1, hasNext: page < pages }
    };
}

// The technologies used across projects, for the filter dropdown (case-insensitive, sorted)
async function listTechnologies(viewer, { mine = false } = {}) {
    if (mine && !viewer) throw new HttpError(401, "You must be logged in to do that.", null, "TOKEN_MISSING");

    const all = await Project.distinct("technologies", mine ? { author: viewer._id } : {});
    const unique = new Map();
    for (const tech of all) {
        if (!unique.has(tech.toLowerCase())) unique.set(tech.toLowerCase(), tech);
    }
    return [...unique.values()].sort((a, b) => a.localeCompare(b));
}

async function getProject(id, viewer) {
    const project = await Project.findById(id).populate("author", AUTHOR_FIELDS);
    if (!project) throw new HttpError(404, "Project not found.");
    return present(project, viewer);
}

async function createProject(body, user, file) {
    const project = new Project({ ...readChanges(body), author: user._id });
    await project.validate(); // reject bad input before anything is written to disk

    if (file) project.thumbnail = await saveProjectImage(file);
    try {
        await project.save();
    } catch (error) {
        await deleteProjectImage(project.thumbnail); // do not leave an orphan file behind
        throw error;
    }

    await project.populate("author", AUTHOR_FIELDS);
    return present(project, user);
}

async function updateProject(id, body, user, file) {
    const project = await Project.findById(id);
    if (!project) throw new HttpError(404, "Project not found.");
    assertOwner(project, user);

    const changes = readChanges(body);
    const removeImage = isTrue(body && body.removeThumbnail);
    if (!Object.keys(changes).length && !file && !removeImage) {
        throw new HttpError(400, "Send at least one field to update.");
    }

    const oldImage = project.thumbnail;
    project.set(changes);
    await project.validate();

    let newImage = "";
    if (file) {
        newImage = await saveProjectImage(file);
        project.thumbnail = newImage;
    } else if (removeImage) {
        project.thumbnail = "";
    }

    try {
        await project.save();
    } catch (error) {
        await deleteProjectImage(newImage);
        throw error;
    }

    if (oldImage && oldImage !== project.thumbnail) await deleteProjectImage(oldImage);

    await project.populate("author", AUTHOR_FIELDS);
    return present(project, user);
}

async function deleteProject(id, user) {
    const project = await Project.findById(id);
    if (!project) throw new HttpError(404, "Project not found.");
    assertOwner(project, user);

    await project.deleteOne();
    await User.updateMany({ saved: project._id }, { $pull: { saved: project._id } }); // drop everyone's bookmark
    await Notification.deleteMany({ project: project._id });
    await deleteProjectImage(project.thumbnail);
}

// $addToSet / $pull are atomic and make liking twice harmless
async function setLike(id, liked, user) {
    const update = liked ? { $addToSet: { likes: user._id } } : { $pull: { likes: user._id } };
    const project = await Project.findByIdAndUpdate(id, update, { returnDocument: "before" });
    if (!project) throw new HttpError(404, "Project not found.");

    const hadLike = project.likes.some((userId) => userId.equals(user._id));
    const likes = project.likes.length + (liked && !hadLike ? 1 : 0) - (!liked && hadLike ? 1 : 0);
    if (liked && !hadLike) await notify({ recipient: project.author, actor: user._id, type: "like", project: project._id });

    return { likes, likedByMe: liked };
}

// Bookmarks live on the user. $addToSet / $pull make saving twice (or removing twice) harmless.
async function setSaved(id, saved, user) {
    const project = saved ? await Project.findById(id).select("author") : null;
    if (saved && !project) throw new HttpError(404, "Project not found.");

    const alreadySaved = (user.saved || []).some((projectId) => projectId.equals(id));
    await User.updateOne({ _id: user._id }, saved ? { $addToSet: { saved: id } } : { $pull: { saved: id } });
    if (saved && !alreadySaved) await notify({ recipient: project.author, actor: user._id, type: "save", project: project._id });

    return { saved };
}

module.exports = {
    setSaved,
    listProjects,
    listTechnologies,
    getProject,
    createProject,
    updateProject,
    deleteProject,
    setLike
};
