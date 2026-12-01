-- FIRST create admin@accounts.example.com in Authentication > Users, with Auto Confirm enabled.
-- Then execute this SQL. No password in SQL.
insert into public.portal_profiles(id,username,role,clearance,enabled)
select id,'admin','owner',4,true from auth.users where lower(email)='admin@accounts.example.com'
on conflict(id) do nothing;
select username,role,enabled from public.portal_profiles where username='admin';
