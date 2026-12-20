// Dashboard only: send visitors who are not logged in to the login page, and handle Logout.
(function () {
    const { api, session } = window.DevHub;

    if (!session.isLoggedIn()) {
        session.expire("login");
        return;
    }

    document.addEventListener("click", async (event) => {
        const link = event.target.closest('[data-action="logout"]');
        if (!link) return;
        event.preventDefault();
        await api.logout(); // clears the server cookie and the stored login
        window.location.replace("login.html?loggedout=1");
    });
})();
