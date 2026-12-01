-- =========================================================
-- Filmlista – 38. lépés: külső adatforrások figyelése – új hibafajta a hibanaplóban
-- A 37_ncore.sql UTÁN futtasd
-- =========================================================
-- Az app naponta egyszer megnézi (/api/sources/check), hogy a TMDB és az OMDb válaszában megvannak-e a mezők,
-- amelyekre épít (pl. az OMDb csendben elhagyta a Rotten Tomatoes-értéket). Ha valami hiányzik, a ⋮ „Hibák”
-- naplóba 'source' fajtával kerül („Külső adatforrás változott”). Itt csak a fajta engedélyezése változik: a
-- tábla ellenőrzése és a log_client_error() fajta-vizsgálata (a függvény többi része a 28_client_errors.sql-é).


alter table public.client_errors drop constraint client_errors_kind_check;
alter table public.client_errors
  add constraint client_errors_kind_check check (kind in ('error', 'rejection', 'render', 'save', 'source'));

create or replace function public.log_client_error(
  p_kind text,
  p_message text,
  p_stack text default null,
  p_url text default null,
  p_app_version text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
  v_message text := left(coalesce(nullif(trim(p_message), ''), '(üzenet nélkül)'), 500);
  v_stack text := left(p_stack, 4000);
  v_fingerprint text;
begin
  if v_user is null then
    return;
  end if;
  if p_kind not in ('error', 'rejection', 'render', 'save', 'source') then
    raise exception 'Érvénytelen hibafajta.';
  end if;

  -- Mama (néző) hibája a gazdája naplójába kerül
  select owner_id into v_owner from public.list_viewers where viewer_id = v_user;
  v_owner := coalesce(v_owner, v_user);

  -- a fajta, az üzenet és a verem első sora (a hely) azonosítja; a számok (azonosítók, sor:oszlop)
  -- nélkül, hogy ugyanaz a hiba más címnél is egy sor legyen
  v_fingerprint := md5(
    p_kind || '|' || regexp_replace(v_message, '\d+', '#', 'g') || '|'
    || regexp_replace(coalesce(split_part(v_stack, e'\n', 2), ''), '\d+', '#', 'g')
  );

  update public.client_errors
     set count = count + 1,
         last_at = now(),
         message = v_message,
         stack = coalesce(v_stack, stack),
         url = left(p_url, 500),
         app_version = left(p_app_version, 80),
         user_agent = left(p_user_agent, 300),
         seen_at = null
   where user_id = v_user and fingerprint = v_fingerprint;
  if found then
    return;
  end if;

  -- óránként legfeljebb 60 új sor (felhasználónként)
  if (select count(*) from public.client_errors
       where user_id = v_user and first_at > now() - interval '1 hour') >= 60 then
    return;
  end if;

  insert into public.client_errors
    (user_id, owner_id, kind, message, stack, url, app_version, user_agent, fingerprint)
  values
    (v_user, v_owner, p_kind, v_message, v_stack, left(p_url, 500), left(p_app_version, 80),
     left(p_user_agent, 300), v_fingerprint)
  on conflict (user_id, fingerprint) do update
    set count = public.client_errors.count + 1, last_at = now(), seen_at = null;

  -- takarítás: 30 napnál régebben nem ismétlődött sorok, és a 200 legfrissebb fölöttiek
  delete from public.client_errors
   where owner_id = v_owner and last_at < now() - interval '30 days';
  delete from public.client_errors
   where id in (select id from public.client_errors
                 where owner_id = v_owner
                 order by last_at desc
                 offset 200);
end;
$$;

revoke all on function public.log_client_error(text, text, text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text, text, text) to authenticated;
