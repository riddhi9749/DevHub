// App settings. This is the only file you change to switch from fake data to a real server.
window.DEVHUB_CONFIG = Object.freeze({
    // true  = use the browser-based mock API (js/mock-api.js)
    // false = call the real backend at API_BASE_URL
    USE_MOCK_API: false,
    API_BASE_URL: "http://localhost:5000/api",
    REQUEST_TIMEOUT_MS: 10000,
    MOCK_DELAY_MS: 400
});