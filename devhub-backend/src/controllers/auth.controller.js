// Controllers handle HTTP only: read the request, call a service, send the response.
const service = require("../services/auth.service");
const { setAuthCookie, clearAuthCookie } = require("../utils/token");

async function register(req, res) {
    const user = await service.register(req.body);
    res.status(201).json({ message: "Account created successfully. You can now log in.", data: user });
}

async function login(req, res) {
    const { user, token } = await service.login(req.body);
    setAuthCookie(res, token, req.body.remember === true);
    res.json({ message: "Logged in successfully.", token, data: user });
}

function logout(req, res) {
    clearAuthCookie(res);
    res.json({ message: "Logged out successfully." });
}

module.exports = { register, login, logout };
