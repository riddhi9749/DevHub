// Temporary data. Replaced by a real database later; the API shape stays the same.
const projects = [
    { id: 1, title: "DevHub", description: "Portfolio platform where developers showcase their projects.", tech: ["HTML", "CSS", "JavaScript"], difficulty: "Beginner", likes: 42, createdAt: "2026-12-10T09:00:00.000Z", github: "https://github.com", demo: "" },
    { id: 2, title: "Task Manager", description: "Kanban-style task board with sign in and drag and drop.", tech: ["React", "Node.js", "MongoDB"], difficulty: "Intermediate", likes: 31, createdAt: "2026-11-22T09:00:00.000Z", github: "https://github.com", demo: "" },
    { id: 3, title: "Weather Now", description: "Live forecasts for any city using a public weather API.", tech: ["JavaScript", "API"], difficulty: "Beginner", likes: 18, createdAt: "2026-10-30T09:00:00.000Z", github: "https://github.com", demo: "" },
    { id: 4, title: "Chat Rooms", description: "Real-time group chat with rooms and typing indicators.", tech: ["Node.js", "Socket.io"], difficulty: "Advanced", likes: 57, createdAt: "2026-12-02T09:00:00.000Z", github: "https://github.com", demo: "" },
    { id: 5, title: "Expense Splitter", description: "Track shared bills and see who owes whom.", tech: ["React", "MongoDB"], difficulty: "Intermediate", likes: 24, createdAt: "2026-09-14T09:00:00.000Z", github: "https://github.com", demo: "" },
    { id: 6, title: "Data Dashboard", description: "Charts and filters for exploring a CSV dataset.", tech: ["Python", "JavaScript"], difficulty: "Advanced", likes: 39, createdAt: "2026-08-05T09:00:00.000Z", github: "https://github.com", demo: "" }
];

module.exports = { projects };