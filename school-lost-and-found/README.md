# School Lost and Found Management System

HTML5, CSS3, vanilla JavaScript and Supabase. A student project.

## Run it
The pages use JavaScript modules, so they must be served, not opened by double-click.

- VS Code: install the "Live Server" extension, right-click `index.html`, choose "Open with Live Server".
- Or, with Python, run `python -m http.server 5500` in this folder and open http://localhost:5500

## Design
A "property office" theme in css/style.css: item tags, stamp statuses and claim stubs. Icons are in js/icons.js.

## Supabase
1. Run `supabase/migrations/20261126000000_setup.sql` once in the SQL Editor (new projects only).
2. Create a user, then edit and run `supabase/make_admin.sql`.
3. Turn off "Confirm email" for class use.
4. For password reset links, add `http://localhost:5500/reset-password.html` (use your real address and port)
   under Authentication > URL Configuration > Redirect URLs.

## Built so far
Landing, register, log in, log out, password reset, dashboard, report item with photos,
lost, found and my-reports lists with search, item details with staff review.
Claims with proof, staff decisions and release, and finder responses.
Edit report, profile, user management, categories and settings, activity logs,
notifications page, reports with CSV export and printing, archive, restore and item history.
