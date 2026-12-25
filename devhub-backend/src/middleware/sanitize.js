// Input sanitizing for everything that arrives in req.body, req.query and req.params.
//  1. MongoDB operator injection: keys that start with "$" or contain "." are removed,
//     so { "email": { "$gt": "" } } can never reach a query as an operator.
//  2. XSS: control characters are removed, and tags that can run code (<script>, <iframe>, ...) are stripped.
//     Output escaping in the browser is the main defence; this is a second layer. Ordinary text such as
//     "a < b" or "I <3 code" is left alone. Password fields are never touched.
const DANGEROUS_TAGS = /<\s*\/?\s*(script|iframe|object|embed|style|link|meta|base|form|svg|math)\b[^>]*>?/gi;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g; // keeps tab, new line and carriage return
const SECRET_KEYS = /pass(word)?|token|secret/i;
const MAX_DEPTH = 8;

const isBadKey = (key) => key.startsWith("$") || key.includes(".") || key === "__proto__" || key === "constructor" || key === "prototype";

function cleanString(value) {
    return value.replace(CONTROL_CHARS, "").replace(DANGEROUS_TAGS, "");
}

function clean(value, key = "", depth = 0) {
    if (typeof value === "string") return SECRET_KEYS.test(key) ? value : cleanString(value);
    if (depth >= MAX_DEPTH || value === null || typeof value !== "object") return depth >= MAX_DEPTH && typeof value === "object" ? undefined : value;

    if (Array.isArray(value)) return value.map((item) => clean(item, key, depth + 1));

    const result = {};
    for (const [childKey, childValue] of Object.entries(value)) {
        if (isBadKey(childKey)) continue;
        result[childKey] = clean(childValue, childKey, depth + 1);
    }
    return result;
}

function sanitizeInput(req, res, next) {
    if (req.body && typeof req.body === "object") req.body = clean(req.body);

    // Express 5 computes req.query on every access, so the cleaned copy is stored on the request itself
    Object.defineProperty(req, "query", { value: clean(req.query), writable: true, configurable: true, enumerable: true });

    if (req.params && typeof req.params === "object") req.params = clean(req.params);
    next();
}

module.exports = { sanitizeInput, clean };
