# Environment variables

Backend settings live in `devhub-backend/.env` for development, and in the Render dashboard for production. Never commit `.env`: it is listed in `.gitignore`.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | production | `development` | Set to `production` when deployed. Turns on secure cookies, HSTS, JSON logs and strict checks at startup. |
| `PORT` | no | `5000` | Port to listen on. Render sets this by itself. |
| `MONGODB_URI` | yes | none | MongoDB connection string. In production it must not point at localhost. |
| `JWT_SECRET` | yes | none | Random string of at least 32 characters used to sign login tokens. Changing it logs everyone out. |
| `JWT_EXPIRES_IN` | no | `7d` | How long a login token lasts (`15m`, `12h`, `7d`). |
| `CLIENT_ORIGIN` | production | empty | Frontend address(es) allowed by CORS, comma separated, no trailing slash. `*.vercel.app` allows preview deployments. Empty allows everything and is refused in production. |
| `COOKIE_SAMESITE` | no | `lax` | `lax`, `strict` or `none`. Use `none` when the frontend and API are on different domains. |
| `AUTH_RATE_LIMIT_MAX` | no | `20` | Failed logins or signups per IP every 15 minutes. |
| `API_RATE_LIMIT_MAX` | no | `600` | All API requests per IP every 15 minutes. |
| `MESSAGE_RATE_LIMIT_MAX` | no | `60` | Chat messages per user per minute. |
| `PASSWORD_RATE_LIMIT_MAX` | no | `5` | Password change and account delete attempts per user every 15 minutes. |
| `AI_RATE_LIMIT_MAX` | no | `10` | AI requests per user per minute. |
| `GEMINI_API_KEY` | no | empty | Google Gemini key (free at https://aistudio.google.com/apikey). Without it the AI tools say they are not set up. |
| `AI_MODEL` | no | `gemini-3.5-flash-lite` | Gemini model name. Change it if Google retires the model. |
| `AI_TIMEOUT_MS` | no | `45000` | How long to wait for the AI before giving up. |
| `UPLOAD_DIR` | no | `./uploads` | Folder for uploaded images. Point it at a persistent disk in production. |
| `MONGODB_POOL_SIZE` | no | `10` | Database connections kept open. |
| `MONGOOSE_AUTO_INDEX` | no | `true` | Create database indexes on startup. |
| `TRUST_PROXY` | no | `1` in production | Number of reverse proxies in front of the app (used for real client IPs). |

## Frontend

The frontend has no environment variables (it is a static site). The API address is chosen in `frontend/js/config.js`: `localhost` uses `http://localhost:5000/api`, every other address uses `PRODUCTION_API_URL`, which you edit once after deploying the backend.

## Generate a JWT secret

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```
