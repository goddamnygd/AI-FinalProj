-- Run AFTER you have registered your own account.
-- Replace the email below with the one you registered, then click Run.
update public.profiles
set role_id = 3
where id = (select id from auth.users where email = 'your-email@example.com')
returning full_name, role_id;   -- one row back = success; no rows = email not found
