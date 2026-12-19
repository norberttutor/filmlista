-- =========================================================
-- Filmlista – 43. lépés: felhasználói beállítások (terv-3 158.5)
-- A 42_overview_hash.sql UTÁN futtasd
-- =========================================================
-- A Beállítások ablak azon értékei, amelyek felhasználónként, minden eszközön ugyanazok (a téma, a sűrűség, a
-- lapméret, az animációk eszközönként a böngészőben maradnak). Felhasználónként egy sor; minden oszlop NULL-t enged,
-- a NULL az alapérték (így a régi mentések is visszaállíthatók, és az új oszlop sem kell, hogy kitöltődjön):
--   pick_source      A nap filmje: NULL / 'downloaded' – a letöltött, megnézendő filmek; 'all' – minden megnézendő film
--   default_filters  a lista alapszűrője ({ type, status, downloaded, genre, mama, franchise, provider }); NULL: az eredeti
--   discover         a Felfedezés szabályai ({ hu_only, other_lang, animation, docs } – logikai értékek); NULL: az alap
--   notify_off       a harangban kikapcsolt értesítésfajták: { fajta: mióta (ISO idő) }; NULL / {}: mind be
-- A mentésbe is bekerül (backup_snapshot version 5); a régebbi mentés visszaállításakor a mostani marad.


-- ---------- A tábla ----------
create table public.user_settings (
  user_id          uuid        primary key default auth.uid()
                   references auth.users (id) on delete cascade,
  pick_source      text        check (pick_source in ('downloaded', 'all')),
  default_filters  jsonb       check (default_filters is null or jsonb_typeof(default_filters) = 'object'),
  discover         jsonb       check (discover is null or jsonb_typeof(discover) = 'object'),
  notify_off       jsonb       check (notify_off is null or jsonb_typeof(notify_off) = 'object'),
  updated_at       timestamptz not null default now()
);

alter table public.user_settings enable row level security;

-- csak a saját sora (az anon írási és a TRUNCATE jogát a 36_k2_checks.sql alapértelmezett jogai már elveszik)
create policy "user_settings_own" on public.user_settings
  for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.user_settings_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger user_settings_touch
  before update on public.user_settings
  for each row execute function public.user_settings_touch();


-- ---------- Mentés: version 5 (+ user_settings) ----------
create or replace function public.backup_snapshot(p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'version', 5,
    'franchises', coalesce((
      select jsonb_agg(to_jsonb(f) order by f.id)
        from public.franchises f
       where f.user_id = p_user), '[]'),
    'titles', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.id)
        from public.titles t
       where t.user_id = p_user), '[]'),
    'title_genres', coalesce((
      select jsonb_agg(to_jsonb(tg) order by tg.title_id, tg.genre_id)
        from public.title_genres tg
        join public.titles t on t.id = tg.title_id
       where t.user_id = p_user), '[]'),
    'genres', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.id)
        from public.genres g
       where g.id in (select tg.genre_id
                        from public.title_genres tg
                        join public.titles t on t.id = tg.title_id
                       where t.user_id = p_user)), '[]'),
    'title_seasons', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.title_id, s.season_number)
        from public.title_seasons s
        join public.titles t on t.id = s.title_id
       where t.user_id = p_user), '[]'),
    'notifications', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.id)
        from public.notifications n
        join public.titles t on t.id = n.title_id
       where t.user_id = p_user), '[]'),
    'franchise_order', coalesce((
      select jsonb_agg(to_jsonb(o) order by o.franchise_id, o.position)
        from public.franchise_order o
        join public.titles t on t.id = o.title_id
       where t.user_id = p_user), '[]'),
    'hidden_suggestions', coalesce((
      select jsonb_agg(to_jsonb(h) order by h.created_at)
        from public.hidden_suggestions h
       where h.user_id = p_user), '[]'),
    'followed_people', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.created_at, p.person_id)
        from public.followed_people p
       where p.user_id = p_user), '[]'),
    -- egy sor vagy null (nincs saját beállítás)
    'user_settings', (
      select to_jsonb(s)
        from public.user_settings s
       where s.user_id = p_user)
  );
$$;


-- ---------- Visszaállítás: a beállítások is (version 5-től) ----------
create or replace function public.restore_my_backup(p_backup_id bigint)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  snap jsonb;
  tbl  text;
  seq  regclass;
  m    bigint;
begin
  if uid is null then
    raise exception 'Nincs bejelentkezve.' using errcode = '42501';
  end if;

  select b.data into snap
    from public.backups b
   where b.id = p_backup_id and b.user_id = uid;
  if snap is null then
    raise exception 'Nincs ilyen mentés.' using errcode = 'P0002';
  end if;

  perform public.write_backup(uid, 'before_restore');

  -- a triggerek ne írják át a visszatöltött sorokat (pl. a megnézett, de újra letöltöttnek
  -- jelölt cím „letöltve” jelét, az évad dátumát) – lásd a trigger-függvények elejét
  -- (12_backups.sql)
  perform set_config('filmlista.restoring', 'on', true);

  -- az évadok, a műfajkapcsolatok, az értesítések és a nézési sorrend kaszkádban törlődnek
  delete from public.titles t where t.user_id = uid;
  delete from public.franchises f where f.user_id = uid;

  insert into public.franchises overriding system value
  select * from jsonb_populate_recordset(null::public.franchises, (
    select coalesce(jsonb_agg(e || jsonb_build_object('user_id', uid)), '[]')
      from jsonb_array_elements(snap -> 'franchises') e));

  insert into public.titles overriding system value
  select * from jsonb_populate_recordset(null::public.titles, (
    select coalesce(jsonb_agg(e || jsonb_build_object('user_id', uid)), '[]')
      from jsonb_array_elements(snap -> 'titles') e));

  insert into public.genres
  select * from jsonb_populate_recordset(null::public.genres, snap -> 'genres')
  on conflict (id) do nothing;

  insert into public.title_genres
  select * from jsonb_populate_recordset(null::public.title_genres, snap -> 'title_genres');

  insert into public.title_seasons
  select * from jsonb_populate_recordset(null::public.title_seasons, (
    select coalesce(jsonb_agg(e || jsonb_build_object('user_id', uid)), '[]')
      from jsonb_array_elements(snap -> 'title_seasons') e));

  insert into public.notifications overriding system value
  select * from jsonb_populate_recordset(null::public.notifications, (
    select coalesce(jsonb_agg(e || jsonb_build_object('user_id', uid)), '[]')
      from jsonb_array_elements(snap -> 'notifications') e));

  insert into public.franchise_order
  select * from jsonb_populate_recordset(null::public.franchise_order, (
    select coalesce(jsonb_agg(e || jsonb_build_object('user_id', uid)), '[]')
      from jsonb_array_elements(coalesce(snap -> 'franchise_order', '[]')) e));

  -- az elrejtett ajánlások nem a címekhez kötődnek: csak akkor cseréljük, ha a mentésben
  -- vannak (version 3-tól); a régebbi mentés visszaállításakor a mostaniak maradnak
  if snap ? 'hidden_suggestions' then
    delete from public.hidden_suggestions h where h.user_id = uid;
    insert into public.hidden_suggestions
    select * from jsonb_populate_recordset(null::public.hidden_suggestions, (
      select coalesce(jsonb_agg(e || jsonb_build_object('user_id', uid)), '[]')
        from jsonb_array_elements(snap -> 'hidden_suggestions') e));
  end if;

  -- a követések is csak akkor (version 4-től); a törlés kaszkádban viszi az ismert filmeket, így a
  -- következő háttérellenőrzés „első” lesz (nem szól a régi filmekről)
  if snap ? 'followed_people' then
    delete from public.followed_people p where p.user_id = uid;
    insert into public.followed_people
    select * from jsonb_populate_recordset(null::public.followed_people, (
      select coalesce(jsonb_agg(e || jsonb_build_object('user_id', uid)), '[]')
        from jsonb_array_elements(snap -> 'followed_people') e));
  end if;

  -- a beállítások is csak akkor (version 5-től; null: a mentéskor nem volt saját beállítás – akkor az alapértékek)
  if snap ? 'user_settings' then
    delete from public.user_settings s where s.user_id = uid;
    if jsonb_typeof(snap -> 'user_settings') = 'object' then
      insert into public.user_settings
      select * from jsonb_populate_record(null::public.user_settings,
                                          (snap -> 'user_settings') || jsonb_build_object('user_id', uid));
    end if;
  end if;

  -- másik adatbázisba visszatöltve (GitHub-mentésből) a számlálók ne adjanak ki foglalt
  -- azonosítót
  foreach tbl in array array['public.franchises', 'public.titles', 'public.notifications'] loop
    seq := pg_get_serial_sequence(tbl, 'id')::regclass;
    execute format('select max(id) from %s', tbl) into m;
    if m > coalesce(pg_sequence_last_value(seq), 0) then
      perform setval(seq, m);
    end if;
  end loop;

  perform set_config('filmlista.restoring', 'off', true);
  return jsonb_array_length(snap -> 'titles');
end;
$$;
