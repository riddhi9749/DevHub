// Fills MongoDB with demo data.
//   npm run seed          adds demo data only if the database has no users
//   npm run seed:reset    deletes ALL users and projects first, then adds demo data
require("dotenv").config({ quiet: true });
const { connectDB, disconnectDB } = require("../config/db");
const User = require("../models/User");
const Project = require("../models/Project");

const DEMO_PASSWORD = "Demo@12345";

const USERS = [
    { fullName: "Riddhi Ghosal", email: "riddhi@example.com", bio: "Aspiring full-stack developer building with the MERN stack.", skills: ["HTML", "CSS", "JavaScript", "Git"], github: "https://github.com", linkedin: "https://www.linkedin.com" },
    { fullName: "Asha Sen", email: "asha@example.com", bio: "Frontend developer who loves design systems.", skills: ["React", "CSS", "Figma"], github: "https://github.com" },
    { fullName: "Kabir Rao", email: "kabir@example.com", bio: "Backend learner exploring Node.js and databases.", skills: ["Node.js", "Express", "MongoDB"], github: "https://github.com" }
];

const day = (iso) => new Date(`${iso}T09:00:00.000Z`);

const PROJECTS = [
    { owner: 0, title: "DevHub", description: "Portfolio platform where developers showcase their projects.", technologies: ["HTML", "CSS", "JavaScript"], difficulty: "Beginner", githubUrl: "https://github.com", createdAt: day("2026-12-10"), likedBy: [1, 2] },
    { owner: 1, title: "Task Manager", description: "Kanban-style task board with sign in and drag and drop.", technologies: ["React", "Node.js", "MongoDB"], difficulty: "Intermediate", githubUrl: "https://github.com", createdAt: day("2026-11-22"), likedBy: [0] },
    { owner: 0, title: "Weather Now", description: "Live forecasts for any city using a public weather API.", technologies: ["JavaScript", "API"], difficulty: "Beginner", githubUrl: "https://github.com", createdAt: day("2026-10-30"), likedBy: [] },
    { owner: 2, title: "Chat Rooms", description: "Real-time group chat with rooms and typing indicators.", technologies: ["Node.js", "Socket.io"], difficulty: "Advanced", githubUrl: "https://github.com", createdAt: day("2026-12-02"), likedBy: [0, 1] },
    { owner: 1, title: "Expense Splitter", description: "Track shared bills and see who owes whom.", technologies: ["React", "MongoDB"], difficulty: "Intermediate", githubUrl: "https://github.com", createdAt: day("2026-09-14"), likedBy: [2] },
    { owner: 2, title: "Data Dashboard", description: "Charts and filters for exploring a CSV dataset.", technologies: ["Python", "JavaScript"], difficulty: "Advanced", githubUrl: "https://github.com", createdAt: day("2026-08-05"), likedBy: [] }
];

async function seed() {
    await connectDB();

    if (process.argv.includes("--reset")) {
        await Project.deleteMany({});
        await User.deleteMany({});
        console.log("Deleted all users and projects.");
    }

    if ((await User.countDocuments()) > 0) {
        console.log("The database already has users, so nothing was added. Run: npm run seed:reset");
        return;
    }

    // One at a time, so the first user is also the oldest one ("current user" for now)
    const users = [];
    for (const data of USERS) users.push(await User.create({ ...data, password: DEMO_PASSWORD }));

    for (const { owner, likedBy, ...data } of PROJECTS) {
        await Project.create({ ...data, author: users[owner]._id, likes: likedBy.map((index) => users[index]._id) });
    }

    console.log(`Added ${users.length} users and ${PROJECTS.length} projects.`);
    console.log(`Demo login: ${USERS[0].email} / ${DEMO_PASSWORD}`);
}

seed()
    .catch((error) => {
        console.error("Seeding failed:", error.message);
        process.exitCode = 1;
    })
    .finally(disconnectDB);
