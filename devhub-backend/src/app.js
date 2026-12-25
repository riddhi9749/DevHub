// Builds the Express app: security and performance middleware first, then routes, then error handlers.
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");

const routes = require("./routes");
const { corsOptions } = require("./config/cors");
const { isProduction } = require("./config/env");
const { requestContext } = require("./middleware/requestContext");
const { sanitizeInput } = require("./middleware/sanitize");
const { apiLimiter } = require("./middleware/rateLimit");
const { notFound, errorHandler } = require("./middleware/errors");
const { UPLOAD_ROOT } = require("./utils/imageUpload");

const app = express();

app.disable("x-powered-by");
// Render (and most hosts) put a proxy in front of the app. Trust the first one, so rate limits see the visitor's
// real IP address instead of the proxy's, and "secure" cookies work.
if (isProduction() || process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);

app.use(requestContext);

// Secure HTTP headers: HSTS, nosniff, frame protection, a strict default Content-Security-Policy and more.
// Images are loaded from this server by the frontend on another origin, so they must be allowed cross-origin.
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    referrerPolicy: { policy: "no-referrer" },
    hsts: isProduction() ? { maxAge: 15552000, includeSubDomains: true } : false
}));

app.use(cors(corsOptions));

// Smaller responses: JSON compresses about 5 to 10 times
app.use(compression({ threshold: 1024 }));

app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(sanitizeInput);

// Uploaded images. File names are random and never change, so browsers may cache them for a long time.
app.use("/uploads", express.static(UPLOAD_ROOT, {
    index: false,
    dotfiles: "ignore",
    maxAge: "30d",
    immutable: true,
    setHeaders(res) {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin"); // the frontend lives on another origin
    }
}));

// A friendly answer for anyone who opens the API address in a browser
app.get("/", (req, res) => {
    res.json({ name: "DevHub API", status: "running", health: "/api/health" });
});

app.use("/api", apiLimiter, routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
