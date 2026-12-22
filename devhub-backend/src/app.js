// Builds the Express app: middleware first, then routes, then error handlers.
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const routes = require("./routes");
const { notFound, errorHandler } = require("./middleware/errors");
const { UPLOAD_ROOT } = require("./utils/imageUpload");

const app = express();

app.disable("x-powered-by");

// Only these frontend addresses may call the API from a browser.
// An empty CLIENT_ORIGIN means "allow everything", which is fine while developing.
const origins = (process.env.CLIENT_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true, credentials: true }));

app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Uploaded thumbnails. File names are random and never change, so browsers may cache them for a long time.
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

app.use("/api", routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
