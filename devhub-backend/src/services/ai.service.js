// The three AI features: validate the input, build the prompt, clean up the answer.
const HttpError = require("../utils/HttpError");
const { isWebUrl } = require("../utils/schemaHelpers");
const ai = require("./ai/client");

const DESCRIPTION_MAX = 200; // the Project model's limit
const LIMITS = { title: [3, 60], idea: [10, 500], technologies: 12, tech: 30, features: 10, feature: 120, note: 600 };

// ===== Input checks (field names match the frontend form inputs) =====
function invalid(errors) {
    return new HttpError(422, "Please fix the highlighted fields.", errors, "VALIDATION_ERROR");
}

function cleanText(value, { min = 0, max, label, field }, errors) {
    if (value === undefined || value === null || value === "") {
        if (min > 0) errors[field] = `Enter ${label}.`;
        return "";
    }
    if (typeof value !== "string") { errors[field] = `${label[0].toUpperCase()}${label.slice(1)} must be text.`; return ""; }
    const text = value.replace(/\s+/g, " ").trim();
    if (text.length < min) errors[field] = `Use at least ${min} characters for ${label}.`;
    else if (text.length > max) errors[field] = `Use ${max} characters or fewer for ${label}.`;
    return text;
}

// Accepts ["React","Node"] or "React, Node"
function cleanList(value, { field, max, itemMax, required, label }, errors) {
    const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
    if (value !== undefined && !Array.isArray(value) && typeof value !== "string") { errors[field] = `${label} must be a list.`; return []; }

    const seen = new Set();
    const list = raw
        .map((item) => (typeof item === "string" ? item.replace(/\s+/g, " ").trim() : ""))
        .filter((item) => item && !seen.has(item.toLowerCase()) && seen.add(item.toLowerCase()));

    if (required && !list.length) errors[field] = `Add at least one ${field === "technologies" ? "technology" : "item"}.`;
    else if (list.length > max) errors[field] = `Use ${max} items or fewer.`;
    else if (list.some((item) => item.length > itemMax)) errors[field] = `Each item must be ${itemMax} characters or fewer.`;
    return list;
}

const throwIfAny = (errors) => { if (Object.keys(errors).length) throw invalid(errors); };

// ===== Cleaning the model's answer =====
function trimToLength(text, max) {
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("."));
    if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
    return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:\s]+$/, "")}.`;
}

const stripFences = (text) => text.replace(/^```[a-z]*\s*\n/i, "").replace(/\n```\s*$/, "").trim();

// ===== 1. Project description =====
async function generateDescription(body = {}) {
    const errors = {};
    const title = cleanText(body.title, { min: LIMITS.title[0], max: LIMITS.title[1], label: "a project title", field: "title" }, errors);
    const technologies = cleanList(body.technologies, { field: "technologies", max: LIMITS.technologies, itemMax: LIMITS.tech, required: true, label: "Technologies" }, errors);
    const idea = cleanText(body.idea, { min: LIMITS.idea[0], max: LIMITS.idea[1], label: "the short idea", field: "idea" }, errors);
    throwIfAny(errors);

    const text = await ai.complete({
        system: "You write project descriptions for a developer's portfolio. Reply with the description only: plain text, no quotes, no markdown, no emojis, no title. Use one or two confident sentences in the present tense. Mention the most important technologies naturally. The whole reply must be at most 180 characters.",
        prompt: `Project title: ${title}\nTechnologies: ${technologies.join(", ")}\nIdea: ${idea}`,
        maxTokens: 160,
        temperature: 0.7
    });

    const description = trimToLength(text.replace(/^["'“”]+|["'“”]+$/g, "").replace(/\s+/g, " ").trim(), DESCRIPTION_MAX);
    if (description.length < 10) throw new HttpError(502, "The AI returned an unusable answer. Please try again.", null, "AI_BAD_RESPONSE");
    return { description };
}

// ===== 2. README =====
async function generateReadme(body = {}) {
    const errors = {};
    const title = cleanText(body.title, { min: LIMITS.title[0], max: LIMITS.title[1], label: "a project title", field: "title" }, errors);
    const technologies = cleanList(body.technologies, { field: "technologies", max: LIMITS.technologies, itemMax: LIMITS.tech, required: true, label: "Technologies" }, errors);
    const description = cleanText(body.description, { min: 10, max: LIMITS.note, label: "the description", field: "description" }, errors);
    const features = cleanList(body.features, { field: "features", max: LIMITS.features, itemMax: LIMITS.feature, required: false, label: "Features" }, errors);
    const githubUrl = typeof body.githubUrl === "string" ? body.githubUrl.trim() : "";
    const liveDemo = typeof body.liveDemo === "string" ? body.liveDemo.trim() : "";
    if (githubUrl && !isWebUrl(githubUrl)) errors.githubUrl = "Enter a full link starting with https://";
    if (liveDemo && !isWebUrl(liveDemo)) errors.liveDemo = "Enter a full link starting with https://";
    throwIfAny(errors);

    const text = await ai.complete({
        system: "You write professional README.md files for GitHub projects. Reply with the Markdown only (no code fence around the whole file). Use exactly these sections as level-2 headings, in this order: Project Overview, Features, Tech Stack, Installation, Usage, Screenshots, Future Improvements, License. Start with a level-1 heading containing the project name and a one-line tagline. Rules: only describe what the input supports and keep installation steps generic for the listed technologies (clone, install dependencies, configure environment variables, run); never invent URLs, API keys, statistics or contributors; under Screenshots write a short placeholder note with an example image tag such as ![Home page](docs/screenshots/home.png); under License write MIT unless told otherwise; keep it concise and well formatted.",
        prompt: [
            `Project name: ${title}`,
            `Description: ${description}`,
            `Technologies: ${technologies.join(", ")}`,
            features.length ? `Key features:\n${features.map((feature) => `- ${feature}`).join("\n")}` : "Key features: (not provided, infer a few sensible ones from the description)",
            githubUrl ? `Repository: ${githubUrl}` : "",
            liveDemo ? `Live demo: ${liveDemo}` : ""
        ].filter(Boolean).join("\n"),
        maxTokens: 2200,
        temperature: 0.5
    });

    const readme = stripFences(text);
    if (!/^#\s/m.test(readme)) throw new HttpError(502, "The AI returned an unusable answer. Please try again.", null, "AI_BAD_RESPONSE");
    return { readme };
}

// ===== 3. Tech stack =====
const STACK_CATEGORIES = ["frontend", "backend", "database", "authentication", "deployment", "libraries"];

function parseStack(text) {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    let data;
    try {
        data = JSON.parse(text.slice(start, end + 1));
    } catch (error) {
        return null;
    }

    const stack = {};
    for (const category of STACK_CATEGORIES) {
        const items = Array.isArray(data?.[category]) ? data[category] : null;
        if (!items) return null;
        stack[category] = items
            .map((item) => (typeof item === "string" ? { name: item, reason: "" } : item))
            .filter((item) => item && typeof item.name === "string" && item.name.trim())
            .slice(0, 5)
            .map((item) => ({
                name: item.name.trim().slice(0, 60),
                reason: typeof item.reason === "string" ? item.reason.replace(/\s+/g, " ").trim().slice(0, 160) : ""
            }));
        if (!stack[category].length && category !== "libraries") return null;
    }
    return stack;
}

async function suggestTechStack(body = {}) {
    const errors = {};
    const idea = cleanText(body.idea, { min: LIMITS.idea[0], max: LIMITS.idea[1], label: "the project idea", field: "idea" }, errors);
    const preferences = cleanList(body.technologies, { field: "technologies", max: LIMITS.technologies, itemMax: LIMITS.tech, required: false, label: "Technologies" }, errors);
    throwIfAny(errors);

    const text = await ai.complete({
        system: `You are a senior software architect advising a student building a portfolio project. Reply with one JSON object and nothing else (no Markdown). Keys: ${STACK_CATEGORIES.join(", ")}. Each key holds an array of 1 to 3 items shaped {"name": "...", "reason": "..."}; "reason" is one short sentence (under 120 characters) explaining the fit. "libraries" holds optional helpful libraries (0 to 5 items). Prefer mainstream, well documented, free-to-start technologies. If the user lists preferred technologies, use them where they make sense.`,
        prompt: `Project idea: ${idea}${preferences.length ? `\nTechnologies I already like: ${preferences.join(", ")}` : ""}`,
        maxTokens: 1200,
        temperature: 0.4
    });

    const stack = parseStack(text);
    if (!stack) throw new HttpError(502, "The AI returned an unexpected answer. Please try again.", null, "AI_BAD_RESPONSE");
    return { stack };
}

module.exports = { generateDescription, generateReadme, suggestTechStack };
