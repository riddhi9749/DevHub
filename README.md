# DevHub

An AI-powered developer portfolio platform. Developers sign up, publish projects, follow each other, chat in real time and use AI tools to write descriptions, READMEs and tech stack plans.

**Stack:** HTML, CSS and vanilla JavaScript (frontend) · Node.js, Express 5, Socket.IO (backend) · MongoDB Atlas with Mongoose · JWT and bcrypt · Google Gemini (AI) · Vercel + Render (hosting)

## Features

- Landing page, signup, login, JWT authentication, "remember me"
- Dashboard with live stats, project CRUD with image upload, search, filters, sorting and pagination
- Like and save projects, public developer profiles, follow and unfollow
- Real-time chat with online status, unread badges and read receipts
- Notifications with a live bell
- AI project description, README generator and tech stack advisor
- Settings: profile, profile picture, Light/Dark/System theme, password change, account deletion
- Responsive, accessible, dark mode

## Project structure

```
DEVHUB/
├── devhub-backend/        Express API (deploys to Render)
│   ├── server.js          entry point
│   ├── scripts/check.js   pre-deployment check (npm run check)
│   └── src/
│       ├── config/        env validation, CORS, database
│       ├── middleware/    auth, rate limits, sanitizing, errors, uploads
│       ├── models/        Mongoose schemas
│       ├── routes/        URL -> controller
│       ├── controllers/   request and response handling
│       ├── services/      business logic (and the AI client)
│       ├── realtime/      Socket.IO
│       └── utils/         helpers (logger, images, tokens)
├── frontend/              static site (deploys to Vercel)
│   ├── index.html, login.html, signup.html, dashboard.html, profile.html, messages.html, settings.html, 404.html
│   ├── css/  js/
│   └── vercel.json
├── docs/                  API.md, ENVIRONMENT.md, DEPLOYMENT.md
└── render.yaml            Render blueprint
```

## Run it on your computer

Requirements: Node.js 20.19 or newer, and a MongoDB database (a free MongoDB Atlas cluster, or MongoDB installed locally).

```bash
# 1. Backend
cd devhub-backend
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
# open .env and set MONGODB_URI and JWT_SECRET (see docs/ENVIRONMENT.md)
npm run check               # confirms the settings and the database connection
npm run dev                 # API on http://localhost:5000

# 2. Frontend (a second terminal)
cd frontend
npx serve .                 # or open index.html with the VS Code "Live Server" extension
```

Open the address that `serve` prints (or Live Server's), create an account and start using the app. The frontend finds the API at `http://localhost:5000/api` automatically when it is opened from `localhost`.

Optional: `npm run seed` adds sample data.

## Deploy

Step-by-step guide for MongoDB Atlas, Render and Vercel: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

- [API reference](docs/API.md)
- [Environment variables](docs/ENVIRONMENT.md)
- [Deployment guide](docs/DEPLOYMENT.md)

## Security

Helmet security headers, CORS allow-list, rate limiting (global, login, password, chat, AI), bcrypt password hashing (12 rounds), JWT with pinned algorithm and instant logout of other devices after a password change, MongoDB operator-injection and HTML-tag sanitizing, validated and re-encoded image uploads, and no stack traces in API responses.

## License

MIT
