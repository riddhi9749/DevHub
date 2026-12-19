// Controllers handle HTTP only: read the request, call a service, send the response.
function check(req, res) {
    res.json({ status: "ok", uptimeSeconds: Math.round(process.uptime()) });
}

module.exports = { check };