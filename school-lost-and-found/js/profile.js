import { startPage } from './layout.js';
import * as auth from './services/auth-service.js';
import { $, showMessage, friendlyError } from './ui.js';

startPage('profile.html', async (user) => {
  const message = $('#message');
  const details = $('#details-form');
  const password = $('#password-form');
  const profile = await auth.getProfile(user.id);
  details.elements.fullName.value = profile.full_name;
  details.elements.schoolId.value = profile.school_id_no ?? '';

  function handle(form, action, done) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = $('button', form);
      button.disabled = true;
      showMessage(message, '');
      try {
        await action();
        showMessage(message, done, 'success');
      } catch (error) {
        showMessage(message, /duplicate key/i.test(error.message)
          ? 'That school ID number is already in use.' : friendlyError(error));
      } finally {
        button.disabled = false;
        message.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  handle(details, async () => {
    const name = details.elements.fullName.value.trim();
    if (!name) throw new Error('Enter your full name.');
    await auth.updateProfile(user.id, name, details.elements.schoolId.value.trim());
    $('#user-name').textContent = name;
  }, 'Profile saved.');

  handle(password, async () => {
    const { password: next, confirm } = password.elements;
    if (next.value.length < 8) throw new Error('Use a password of at least 8 characters.');
    if (next.value !== confirm.value) throw new Error('The two passwords do not match.');
    await auth.setNewPassword(next.value);
    password.reset();
  }, 'Password changed.');
});
