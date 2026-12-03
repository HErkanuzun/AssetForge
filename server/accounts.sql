-- SPDX-License-Identifier: AGPL-3.0-only
-- AssetForge üyelik şeması (Supabase). Supabase → SQL Editor'da bir kez çalıştırın; yeniden çalıştırmak güvenlidir.
-- Kurulum: docs/guide/accounts.md. Uygulama tarafı: src/main/account/.
--
-- Tablolara istemciden doğrudan erişim yoktur (RLS açık, politika yok). Uygulama yalnızca aşağıdaki işlevleri çağırır;
-- her işlev giriş yapmış kullanıcının kendi kaydına dokunur, af_admin_users yalnızca yöneticiye açıktır.
-- İlk kayıt olan hesap kendiliğinden yönetici olur (henüz hiç profil yokken). Başka birini yönetici yapmak için:
--   update public.af_profiles set role = 'admin' where email = 'kisi@adresi';

create table if not exists public.af_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  -- Hangi sayfaların açıldığını paylaşmayı kabul etti (kayıtta sorulur, Ayarlar → Hesabım'dan değişir)
  usage_stats boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  app_version text,
  os text,
  locale text,
  opens integer not null default 0
);
alter table public.af_profiles enable row level security;

create table if not exists public.af_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- open: uygulama açıldı; active: o gün de açık; page: sayfa açıldı (yalnızca usage_stats açıkken)
  kind text not null check (kind in ('open', 'active', 'page')),
  name text,
  app_version text,
  created_at timestamptz not null default now()
);
create index if not exists af_usage_user_time on public.af_usage (user_id, created_at desc);
alter table public.af_usage enable row level security;

-- Yeni kayıtta profil (ad ve paylaşım tercihi kayıt formundan gelir); ilk profil yönetici
create or replace function public.af_on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.af_profiles (id, email, name, usage_stats, role)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'name', ''), 80),
    coalesce((new.raw_user_meta_data ->> 'usage_stats') = 'true', false),
    case when exists (select 1 from public.af_profiles) then 'user' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists af_on_signup on auth.users;
create trigger af_on_signup after insert on auth.users for each row execute function public.af_on_signup();

-- Şema kurulmadan önce kayıt olmuş kullanıcılar için profil
create or replace function public.af_ensure_profile(uid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.af_profiles (id, email, name, usage_stats)
  select u.id, coalesce(u.email, ''), left(coalesce(u.raw_user_meta_data ->> 'name', ''), 80),
         coalesce((u.raw_user_meta_data ->> 'usage_stats') = 'true', false)
  from auth.users u where u.id = uid
  on conflict (id) do nothing;
$$;

-- Uygulama açılışı ve günlük "açık" kaydı: son görülme, sürüm, işletim sistemi, dil. Rolü ve tercihleri döndürür
create or replace function public.af_checkin(p_version text, p_os text, p_locale text, p_open boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.af_profiles;
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  perform public.af_ensure_profile(uid);
  update public.af_profiles set
    last_seen_at = now(),
    app_version = left(p_version, 32),
    os = left(p_os, 64),
    locale = left(p_locale, 16),
    opens = opens + case when p_open then 1 else 0 end
  where id = uid
  returning * into r;
  insert into public.af_usage (user_id, kind, app_version)
  values (uid, case when p_open then 'open' else 'active' end, left(p_version, 32));
  return json_build_object('role', r.role, 'usage_stats', r.usage_stats, 'name', r.name);
end $$;

-- Sayfa açılışları (toplu, en çok 200). Paylaşım kapalıysa hiçbir şey yazılmaz
create or replace function public.af_track(p_events jsonb, p_version text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if not coalesce((select p.usage_stats from public.af_profiles p where p.id = uid), false) then return 0; end if;
  if jsonb_typeof(p_events) is distinct from 'array' then return 0; end if;
  insert into public.af_usage (user_id, kind, name, app_version, created_at)
  select uid, 'page', x.e ->> 'name', left(p_version, 32),
         case when (x.e ->> 'at') ~ '^\d{4}-\d{2}-\d{2}T[0-9:.]+Z$'
              then least(now(), greatest(now() - interval '30 days', (x.e ->> 'at')::timestamptz))
              else now() end
  from (select value as e from jsonb_array_elements(p_events) limit 200) x
  where (x.e ->> 'name') ~ '^[a-z][a-z0-9:_-]{0,39}$';
  get diagnostics n = row_count;
  return n;
end $$;

-- Ad ve paylaşım tercihi. Paylaşım kapatılınca geçmiş sayfa kayıtları da silinir
create or replace function public.af_set_profile(p_name text, p_usage_stats boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  perform public.af_ensure_profile(uid);
  update public.af_profiles set
    name = coalesce(nullif(left(btrim(p_name), 80), ''), name),
    usage_stats = coalesce(p_usage_stats, usage_stats)
  where id = uid;
  if p_usage_stats is false then
    delete from public.af_usage where user_id = uid and kind = 'page';
  end if;
end $$;

-- Hesabı sil: kimlik kaydı, profil ve tüm kullanım kayıtları (zincirleme)
create or replace function public.af_delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  delete from auth.users where id = uid;
end $$;

create or replace function public.af_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'admin' from public.af_profiles p where p.id = auth.uid()), false);
$$;

-- Yönetici görünümü: kullanıcılar, son görülme, sürüm, son 30 günde açık olunan gün ve sayfa açılışları
create or replace function public.af_admin_users()
returns table (
  id uuid, email text, name text, role text, confirmed boolean, usage_stats boolean, created_at timestamptz,
  last_seen_at timestamptz, app_version text, os text, locale text, opens integer, active_days_30 integer, pages_30 jsonb
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.af_is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return query
  select p.id, coalesce(nullif(u.email, ''), p.email), p.name, p.role, u.email_confirmed_at is not null, p.usage_stats,
         p.created_at, p.last_seen_at, p.app_version, p.os, p.locale, p.opens,
         (select count(distinct (a.created_at at time zone 'utc')::date)::integer
            from public.af_usage a where a.user_id = p.id and a.created_at > now() - interval '30 days'),
         coalesce((select jsonb_object_agg(t.name, t.c)
                     from (select a.name, count(*) as c from public.af_usage a
                            where a.user_id = p.id and a.kind = 'page' and a.created_at > now() - interval '30 days'
                            group by a.name order by count(*) desc limit 12) t), '{}'::jsonb)
  from public.af_profiles p
  join auth.users u on u.id = p.id
  order by p.last_seen_at desc nulls last, p.created_at desc;
end $$;

-- Yalnızca giriş yapmış kullanıcılar çağırabilir; yardımcı işlev dışarıya kapalı
revoke execute on function public.af_ensure_profile(uuid) from public, anon, authenticated;
-- Tetikleyici işlevi API'den çağrılamasın (tetikleyici yine çalışır: tetiklenirken EXECUTE yetkisine bakılmaz)
revoke execute on function public.af_on_signup() from public, anon, authenticated;
revoke execute on function
  public.af_checkin(text, text, text, boolean),
  public.af_track(jsonb, text),
  public.af_set_profile(text, boolean),
  public.af_delete_account(),
  public.af_is_admin(),
  public.af_admin_users()
from public, anon;
grant execute on function
  public.af_checkin(text, text, text, boolean),
  public.af_track(jsonb, text),
  public.af_set_profile(text, boolean),
  public.af_delete_account(),
  public.af_is_admin(),
  public.af_admin_users()
to authenticated;
