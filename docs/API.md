# API reference

Base URL: `http://localhost:5000/api` (development) or `https://<your-service>.onrender.com/api` (production).

## Conventions

- Bodies are JSON, except uploads (`multipart/form-data`).
- Protected routes need `Authorization: Bearer <token>`. The token comes from login or register.
- Success: `{ "data": ... }`, lists also include `"meta": { total, page, limit, pages, hasPrev, hasNext }`.
- Errors: `{ "message": "...", "errors": { "field": "..." }, "code": "..." }`. Server errors (5xx) also include a `requestId` that matches the `X-Request-Id` header and the server log.
- Status codes: `400` bad request, `401` not logged in or token invalid, `403` not allowed, `404` not found, `409` conflict (email taken), `413` too large, `422` validation failed, `429` rate limited, `5xx` server problem.
- Rate limits: 600 requests per 15 minutes per IP for the whole API, plus stricter limits listed below.

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | no | `200 {status:"ok", database:"connected"}`, or `503` when the database is down. |

## Authentication

| Method | Path | Auth | Body | Description |
| --- | --- | --- | --- | --- |
| POST | `/auth/register` | no | `fullName, email, password, confirmPassword` | Create an account. Password: 8 to 72 bytes, a letter and a number. Limited to 20 failures per 15 minutes. |
| POST | `/auth/login` | no | `email, password, remember?` | Returns `{ message, token, data: user }`. Limited like register. |
| POST | `/auth/logout` | no | none | Clears the login cookie. |

## Projects

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/projects` | optional | List all projects. Query: `search, difficulty, technology, author, sort (latest, oldest, liked), page, limit (max 50)`. |
| GET | `/projects/my` | yes | Your projects (same query). |
| GET | `/projects/technologies` | optional | Technologies for the filter (`?mine=true` for yours). |
| GET | `/projects/:id` | optional | One project. |
| POST | `/projects` | yes | Create. Multipart: `title, description (10 to 200), technologies (comma list), difficulty (Beginner, Intermediate, Advanced), githubUrl?, liveDemo?, thumbnail? (jpg, png, webp, max 2 MB)`. |
| PUT / PATCH | `/projects/:id` | owner | Update (same fields, `removeThumbnail=true` removes the image). |
| DELETE | `/projects/:id` | owner | Delete. |
| POST / DELETE | `/projects/:id/like` | yes | Like or unlike. |
| POST / DELETE | `/projects/:id/save` | yes | Save or unsave. |

## Users and settings

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/users` | no | Public profiles. Query: `page, limit`. |
| GET | `/users/:id` | optional | Public profile with follower counts. |
| POST / DELETE | `/users/:id/follow` | yes | Follow or unfollow. |
| GET | `/users/me` | yes | Your profile, including `theme`. |
| GET | `/users/me/stats` | yes | Dashboard numbers. |
| GET | `/users/me/saved` | yes | Your saved projects (same query as `/projects`). |
| PUT / PATCH | `/users/me` | yes | Update `fullName, bio (300), skills (20), github, linkedin`. |
| PUT | `/users/me/avatar` | yes | Multipart field `avatar` (jpg, png, webp, max 2 MB). Replaces the old picture. |
| DELETE | `/users/me/avatar` | yes | Remove the picture. |
| PUT | `/users/me/preferences` | yes | `{ theme: "light" \| "dark" \| "system" }`. |
| PUT | `/users/me/password` | yes | `{ currentPassword, newPassword, confirmPassword }`. Returns a fresh `token`; every older token stops working. 5 attempts per 15 minutes. |
| DELETE | `/users/me` | yes | `{ password }`. Permanently deletes the account and its data. 5 attempts per 15 minutes. |

## Messages (Socket.IO and REST)

| Method | Path | Description |
| --- | --- | --- |
| POST | `/messages/conversation` | `{ userId }` start or find a conversation. |
| GET | `/messages/conversations` | Your conversations with unread counts. |
| GET | `/messages/:conversationId` | Messages, newest page first. Query: `before, limit (max 100)`. |
| POST | `/messages/:conversationId` | `{ text }` send (60 per minute). |
| PATCH | `/messages/:conversationId/read` | Mark as read. |

Socket.IO connects to the API origin with `auth: { token }`. Events from the server: `message:new`, `messages:read`, `notification:new`, `presence:update`.

## Notifications

| Method | Path | Description |
| --- | --- | --- |
| GET | `/notifications` | Latest notifications and `meta.unreadCount`. |
| PATCH | `/notifications/read-all` | Mark all as read. |
| PATCH | `/notifications/:id/read` | Mark one as read. |

## AI (login required, 10 requests per minute per user)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/ai/project-description` | `title, technologies, idea` | `{ data: { description } }` (200 characters or fewer) |
| POST | `/ai/readme` | `title, description, technologies, features?, githubUrl?, liveDemo?` | `{ data: { readme } }` (Markdown) |
| POST | `/ai/tech-stack` | `idea, technologies?` | `{ data: { stack: { frontend, backend, database, authentication, deployment, libraries } } }` |

AI error codes: `AI_NOT_CONFIGURED` (503), `AI_AUTH` (502), `AI_BUSY` (429), `AI_TIMEOUT` (504), `AI_UNAVAILABLE` (502), `AI_BAD_RESPONSE` (502).
