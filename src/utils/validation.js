const HttpError = require("./HttpError");

const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

const isWebUrl = (value) => {
    try { return ["http:", "https:"].includes(new URL(value).protocol); } catch (e) { return false; }
};

// Never trust the request body: check everything and report every problem at once
function validateProject(body = {}) {
    const errors = {};
    const tech = Array.isArray(body.tech) ? body.tech.map(text).filter(Boolean) : [];

    if (text(body.title).length < 3) errors.title = "Enter a title of at least 3 characters.";
    if (text(body.title).length > 60) errors.title = "Title must be 60 characters or fewer.";
    if (text(body.description).length < 10) errors.description = "Describe your project in at least 10 characters.";
    if (text(body.description).length > 200) errors.description = "Description must be 200 characters or fewer.";
    if (!tech.length) errors.tech = "Add at least one technology.";
    if (!DIFFICULTIES.includes(body.difficulty)) errors.difficulty = "Choose Beginner, Intermediate or Advanced.";
    for (const field of ["github", "demo"]) {
        if (text(body[field]) && !isWebUrl(text(body[field]))) errors[field] = "Enter a full link starting with https://";
    }

    if (Object.keys(errors).length) throw new HttpError(422, "Please fix the highlighted fields.", errors);

    return {
        title: text(body.title),
        description: text(body.description),
        tech: tech.filter((t, i) => tech.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i),
        difficulty: body.difficulty,
        github: text(body.github),
        demo: text(body.demo)
    };
}

module.exports = { validateProject };