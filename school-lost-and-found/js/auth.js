import * as auth from './services/auth-service.js';
import { $, showMessage, friendlyError } from './ui.js';

const message = $('#message');

/** Wire a form: validate, disable the button while working, show errors. */
function handle(form, action) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage(message, '');
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    try {
      await action(Object.fromEntries(new FormData(form)));
    } catch (error) {
      showMessage(message, friendlyError(error));
    } finally {
      button.disabled = false;
    }
  });
}

function checkPasswords({ password, confirm }) {
  if (password.length < 8) throw new Error('Use a password of at least 8 characters.');
  if (password !== confirm) throw new Error('The two passwords do not match.');
}

const goToDashboard = () => location.replace('pages/dashboard.html');

async function init() {
  const page = document.body.dataset.page;

  if (page === 'login') {
    handle($('#login-form'), async ({ email, password }) => {
      await auth.signIn(email.trim(), password);
      goToDashboard();
    });
    if (new URLSearchParams(location.search).has('deactivated')) {
      showMessage(message, 'This account is deactivated. Contact the administrator.');
    } else if (await auth.getSession()) {
      goToDashboard();
    }
  }

  if (page === 'register') {
    handle($('#register-form'), async (values) => {
      const fullName = values.fullName.trim();
      if (!fullName) throw new Error('Enter your full name.');
      checkPasswords(values);
      const { session } = await auth.register({
        email: values.email.trim(),
        password: values.password,
        fullName,
        schoolId: values.schoolId.trim(),
      });
      if (session) goToDashboard();
      else showMessage(message, 'Account created. Check your email to confirm it, then log in.', 'success');
    });
  }

  if (page === 'reset') {
    const requestForm = $('#request-form');
    const updateForm = $('#update-form');
    handle(requestForm, async ({ email }) => {
      await auth.requestPasswordReset(email.trim(), new URL('reset-password.html', location.href).href);
      showMessage(message, 'If that email has an account, a reset link is on its way.', 'success');
    });
    handle(updateForm, async (values) => {
      checkPasswords(values);
      await auth.setNewPassword(values.password);
      goToDashboard();
    });
    // Opening the emailed link signs the user in, so offer the new-password form.
    if (await auth.getSession()) {
      requestForm.hidden = true;
      updateForm.hidden = false;
      $('#heading').textContent = 'Set a new password';
    }
  }
}

init().catch((error) => showMessage(message, friendlyError(error)));
