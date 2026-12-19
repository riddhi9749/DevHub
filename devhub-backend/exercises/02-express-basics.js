// Exercise 2: Express basics.
// Run it:  node exercises/02-express-basics.js     (stop it with Ctrl+C)
const express = require("express");

const app = express();
const PORT = 4001;

// Middleware: reads a JSON request body and puts it on req.body
app.use(express.json());

// 1. The simplest route. app.get(path, handler)
app.get("/", (req, res) => {
    res.send("Hello from Express");
});

// 2. Send JSON. The status code is 200 unless you set another one.
app.get("/hello", (req, res) => {
    res.json({ message: "Hello from Express" });
});

// 3. Route parameter. Visit /greet/Riddhi and req.params.name is "Riddhi".
app.get("/greet/:name", (req, res) => {
    res.json({ message: `Hello, ${req.params.name}!` });
});

// 4. Query string. Visit /search?term=react&limit=5. Query values are always strings.
app.get("/search", (req, res) => {
    const { term = "", limit = "10" } = req.query;
    res.json({ term, limit: Number(limit) });
});

// 5. Request body and status codes: 201 = created, 400 = the client sent bad data.
app.post("/notes", (req, res) => {
    const { text } = req.body ?? {}; // req.body is undefined when no JSON was sent
    if (typeof text !== "string" || text.trim() === "") {
        return res.status(400).json({ message: "text is required" });
    }
    res.status(201).json({ id: 1, text: text.trim() });
});

// 6. Runs only when no route above matched.
app.use((req, res) => {
    res.status(404).json({ message: `No route for ${req.method} ${req.originalUrl}` });
});

// Start listening for requests on this port
app.listen(PORT, () => {
    console.log(`Practice server at http://localhost:${PORT}`);
});