-- Impede que um usuário logado altere o próprio papel (ex.: virar admin).
-- Pelo app, só o nome pode ser editado; o papel continua sendo atribuído via SQL Editor.
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;
