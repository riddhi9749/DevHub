// Confirmation dialog: const ok = await DevHubUI.confirm({ title, message, confirmText })
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});

    ui.confirm = function confirm({ title = "Are you sure?", message = "", confirmText = "Confirm", cancelText = "Cancel" } = {}) {
        const dialog = document.getElementById("confirm-dialog");
        if (!dialog || typeof dialog.showModal !== "function") return Promise.resolve(window.confirm(message || title));

        const ok = dialog.querySelector("#confirm-ok");
        const cancel = dialog.querySelector("#confirm-cancel");
        dialog.querySelector("#confirm-title").textContent = title;
        dialog.querySelector("#confirm-message").textContent = message;
        ok.textContent = confirmText;
        cancel.textContent = cancelText;

        return new Promise((resolve) => {
            let result = false;
            const finish = () => {
                ok.removeEventListener("click", onOk);
                cancel.removeEventListener("click", onCancel);
                dialog.removeEventListener("click", onBackdrop);
                dialog.removeEventListener("close", finish);
                resolve(result);
            };
            const onOk = () => { result = true; dialog.close(); };
            const onCancel = () => dialog.close();
            const onBackdrop = (event) => { if (event.target === dialog) dialog.close(); };

            ok.addEventListener("click", onOk);
            cancel.addEventListener("click", onCancel);
            dialog.addEventListener("click", onBackdrop);
            dialog.addEventListener("close", finish);
            dialog.showModal();
            cancel.focus(); // the safe choice is focused first
        });
    };
})();
