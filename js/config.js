// Settings for the browser app. The right API address is chosen automatically:
//  - opened from localhost, 127.0.0.1 or your home network (phone testing): the backend on port 5000 of that machine
//  - opened from anywhere else (Vercel): PRODUCTION_API_URL below
// After you deploy the backend to Render, paste its address here (it must end with /api).
(function () {
    const PRODUCTION_API_URL =  "https://devhub-api-nkog.onrender.com/api";

    const host = window.location.hostname;
    const isLocal = !host || host === "localhost" || host === "127.0.0.1" || host.endsWith(".local") || /^(192\.168|10\.)\./.test(host);

    window.DEVHUB_CONFIG = Object.freeze({
        ENV: isLocal ? "development" : "production",
        API_BASE_URL: isLocal ? `http://${host || "localhost"}:5000/api` : PRODUCTION_API_URL,
        // Render's free plan puts an idle server to sleep; the first request after a break can take up to a minute
        REQUEST_TIMEOUT_MS: isLocal ? 15000 : 60000
    });
})();
