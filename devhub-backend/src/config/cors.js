// Which frontend addresses may call the API and open a socket from a browser.
// An empty CLIENT_ORIGIN means "allow everything", which is fine while developing.
const origins = (process.env.CLIENT_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean);

module.exports = { corsOptions: { origin: origins.length ? origins : true, credentials: true } };
