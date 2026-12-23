/*
 * Quote form: sends the form without leaving the page.
 *
 * Works on any <form data-quote-form> that posts to https://formsubmit.co/<address>.
 * The same section needs a [data-form-success] and a [data-form-error] message.
 * With JavaScript off, the form still posts normally and lands on thanks.html.
 *
 * FormSubmit answers "200 OK" even when it did NOT deliver the message, and puts
 * the real result in the reply as success: "true" or "false" (text, not a
 * true/false value). So we check that word before saying thank you.
 */
(function () {
    document.querySelectorAll('form[data-quote-form]').forEach(function (form) {
        const section = form.closest('section');
        const success = section.querySelector('[data-form-success]');
        const error = section.querySelector('[data-form-error]');
        const button = form.querySelector('button[type="submit"]');
        const buttonText = button.querySelector('span') || button;
        const idleText = buttonText.textContent;
        const endpoint = form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/');

        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            button.disabled = true;
            buttonText.textContent = 'Sending...';
            success.classList.remove('show');
            error.classList.remove('show');

            let message = error;
            try {
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Accept': 'application/json' },
                    body: new FormData(form)
                });
                const result = await response.json();
                if (response.ok && String(result.success) === 'true') {
                    form.reset();
                    message = success;
                }
            } catch (err) {
                // No connection or an unreadable reply: keep the error message.
            }
            message.classList.add('show');
            message.scrollIntoView({ block: 'nearest' });
            button.disabled = false;
            buttonText.textContent = idleText;
        });
    });
})();
