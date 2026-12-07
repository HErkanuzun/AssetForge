-- SPDX-License-Identifier: AGPL-3.0-only
-- AssetForge: hesapsız (misafir) kullanım için anonim kurulum sayımı ve ilk giriş soruları.
-- accounts.sql'den SONRA, Supabase → SQL Editor'da çalıştırın; yeniden çalıştırmak güvenlidir.
-- Uygulama tarafı: src/main/account/account.ts (pingInstall, submitSurvey), seçenekler: src/shared/survey.ts.
--
-- Uygulama her kurulum için rastgele bir kimlik (UUID) üretir. Gönderilen: bu kimlik, sürüm, işletim sistemi,
-- arayüz dili, hesapla mı açıldığı ve (yalnızca kullanıcı doldurursa) ilk giriş soruları. Ad, e-posta ve IP adresi
-- saklanmaz; kimlik hesapla da eşleştirilmez.
-- Tablolar af_private şemasında: istemci (anon / authenticated) onlara hiç erişemez, yalnızca aşağıdaki işlevlerle
-- yazar. Okuma yalnızca yöneticiye açık af_admin_installs ile.
-- Kötüye kullanım sınırı: aynı ağdan günde en fazla 20, toplamda günde en fazla 5000 yeni kurulum. IP yalnızca
-- özetlenir ve 24 saat sonra silinir. 13 ay hiç açılmayan kurulumun kaydı silinir.

create schema if not exists af_private;
revoke all on schema af_private from public, anon, authenticated;

create table if not exists af_private.installs (
  id uuid primary key,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  last_open timestamptz,
  app_version text,
  os text,
  locale text,
  opens integer not null default 0,
  days integer not null default 1,
  last_day date not null default (now() at time zone 'utc')::date,
  member boolean not null default false,
  was_guest boolean not null default false
);
create index if not exists installs_last_seen on af_private.installs (last_seen);
create index if not exists installs_first_seen on af_private.installs (first_seen);

create table if not exists af_private.surveys (
  install_id uuid primary key references af_private.installs (id) on delete cascade,
  purpose text[] not null default '{}',
  org_size text,
  org_name text,
  heard text,
  heard_other text,
  member boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists surveys_updated_at on af_private.surveys (updated_at);

create table if not exists af_private.install_attempts (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists install_attempts_ip_at on af_private.install_attempts (ip_hash, at);
create index if not exists install_attempts_at on af_private.install_attempts (at);

alter table af_private.installs enable row level security;
alter table af_private.surveys enable row level security;
alter table af_private.install_attempts enable row level security;
revoke all on table af_private.installs, af_private.surveys, af_private.install_attempts from public, anon, authenticated;

-- Kurulum kaydı var mı; yoksa sınırlar içindeyse açılır. Yalnızca aşağıdaki işlevler çağırır.
create or replace function af_private.admit_install(p_install uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  max_per_ip constant integer := 20;
  max_per_day constant integer := 5000;
  h jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  ip text := nullif(trim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1))), '');
  addr inet;
  key text;
  hash text;
begin
  if p_install is null then return false; end if;
  if exists (select 1 from af_private.installs i where i.id = p_install) then return true; end if;
  if ip is not null then
    begin
      addr := ip::inet;
      key := case when family(addr) = 6 then network(set_masklen(addr, 64))::text else host(addr) end;
    exception when others then
      key := left(ip, 64);
    end;
    hash := encode(sha256(convert_to('af-install:' || key, 'UTF8')), 'hex');
  end if;
  -- yeni kurulumlar seyrek: tek sıra, sınır eşzamanlı isteklerle aşılmasın
  perform pg_advisory_xact_lock(hashtext('af-install'));
  delete from af_private.install_attempts a where a.at < now() - interval '1 day';
  delete from af_private.installs i where i.last_seen < now() - interval '13 months';
  if hash is not null and (select count(*) from af_private.install_attempts a where a.ip_hash = hash) >= max_per_ip then
    return false;
  end if;
  if (select count(*) from af_private.install_attempts) >= max_per_day then return false; end if;
  insert into af_private.install_attempts (ip_hash) values (coalesce(hash, 'unknown'));
  insert into af_private.installs (id) values (p_install) on conflict (id) do nothing;
  return true;
end $$;

-- Açılış ve günde bir "hâlâ kullanılıyor": sürüm, işletim sistemi, dil, hesapla mı açık
create or replace function public.af_guest_ping(
  p_install uuid, p_version text, p_os text, p_locale text, p_member boolean, p_open boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text := nullif(left(regexp_replace(coalesce(p_version, ''), '[^0-9A-Za-z.+-]', '', 'g'), 32), '');
  o text := nullif(left(trim(regexp_replace(coalesce(p_os, ''), '[[:cntrl:]]', ' ', 'g')), 64), '');
  l text := nullif(left(lower(regexp_replace(coalesce(p_locale, ''), '[^A-Za-z-]', '', 'g')), 8), '');
  m boolean := coalesce(p_member, false);
  op boolean := coalesce(p_open, false);
  d date := (now() at time zone 'utc')::date;
begin
  if not af_private.admit_install(p_install) then return; end if;
  update af_private.installs i set
    last_seen = now(),
    app_version = coalesce(v, i.app_version),
    os = coalesce(o, i.os),
    locale = coalesce(l, i.locale),
    member = m,
    was_guest = i.was_guest or not m,
    opens = i.opens + case when op and (i.last_open is null or i.last_open < now() - interval '1 minute') then 1 else 0 end,
    last_open = case when op then now() else i.last_open end,
    days = i.days + case when i.last_day < d then 1 else 0 end,
    last_day = greatest(i.last_day, d)
  where i.id = p_install;
end $$;

-- İlk giriş soruları (hepsi isteğe bağlı); yalnızca tanınan seçenekler ve en fazla 80 karakterlik metin saklanır
create or replace function public.af_guest_survey(
  p_install uuid, p_purpose text[], p_org_size text, p_org_name text, p_heard text, p_heard_other text, p_member boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  purposes text[] := array(
    select distinct x from unnest(coalesce(p_purpose[1:20], '{}'::text[])) x
    where x = any (array['game', 'studio', 'freelance', 'learning', 'mod', 'prototype', 'other']) order by x
  );
  sz text := case when p_org_size = any (array['solo', '2-5', '6-20', '21-100', '100+']) then p_org_size end;
  hd text := case when p_heard = any (array['friend', 'youtube', 'reddit', 'discord', 'github', 'x', 'search', 'ai', 'other']) then p_heard end;
  org text := nullif(left(trim(regexp_replace(coalesce(p_org_name, ''), '[[:cntrl:]]', ' ', 'g')), 80), '');
  oth text := nullif(left(trim(regexp_replace(coalesce(p_heard_other, ''), '[[:cntrl:]]', ' ', 'g')), 80), '');
begin
  if cardinality(purposes) = 0 and sz is null and org is null and hd is null and oth is null then return; end if;
  if not af_private.admit_install(p_install) then return; end if;
  insert into af_private.surveys as s (install_id, purpose, org_size, org_name, heard, heard_other, member)
  values (p_install, purposes, sz, org, hd, oth, coalesce(p_member, false))
  on conflict (install_id) do update set
    purpose = excluded.purpose, org_size = excluded.org_size, org_name = excluded.org_name,
    heard = excluded.heard, heard_other = excluded.heard_other, member = excluded.member, updated_at = now();
end $$;

-- Kullanıcı sayımı kapatınca bu kurulumun kaydı ve yanıtları silinir
create or replace function public.af_guest_forget(p_install uuid) returns void
language sql security definer set search_path = '' as $$
  delete from af_private.installs i where i.id = p_install;
$$;

-- Yönetici görünümü: kurulumlar (misafir / hesaplı), etkinlik, sürümler ve soruların özeti
create or replace function public.af_admin_installs() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb;
begin
  if not public.af_is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  select jsonb_build_object(
    'installs', count(*),
    'guests', count(*) filter (where not i.member),
    'members', count(*) filter (where i.member),
    'converted', count(*) filter (where i.member and i.was_guest),
    'active7', count(*) filter (where i.last_seen > now() - interval '7 days'),
    'active30', count(*) filter (where i.last_seen > now() - interval '30 days'),
    'guests7', count(*) filter (where not i.member and i.last_seen > now() - interval '7 days'),
    'new7', count(*) filter (where i.first_seen > now() - interval '7 days')
  ) into r from af_private.installs i;
  return r || jsonb_build_object(
    'versions', coalesce((select jsonb_object_agg(t.k, t.c) from (
      select coalesce(i.app_version, '?') k, count(*) c from af_private.installs i
      where i.last_seen > now() - interval '30 days' group by 1) t), '{}'::jsonb),
    'locales', coalesce((select jsonb_object_agg(t.k, t.c) from (
      select coalesce(i.locale, '?') k, count(*) c from af_private.installs i
      where i.last_seen > now() - interval '30 days' group by 1) t), '{}'::jsonb),
    'answered', (select count(*) from af_private.surveys),
    'purpose', coalesce((select jsonb_object_agg(t.k, t.c) from (
      select p k, count(*) c from af_private.surveys s, unnest(s.purpose) p group by 1) t), '{}'::jsonb),
    'orgSize', coalesce((select jsonb_object_agg(t.k, t.c) from (
      select s.org_size k, count(*) c from af_private.surveys s where s.org_size is not null group by 1) t), '{}'::jsonb),
    'heard', coalesce((select jsonb_object_agg(t.k, t.c) from (
      select s.heard k, count(*) c from af_private.surveys s where s.heard is not null group by 1) t), '{}'::jsonb),
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('name', t.org_name, 'size', t.org_size, 'member', t.member, 'at', t.updated_at)
      order by t.updated_at desc) from (
      select s.org_name, s.org_size, s.member, s.updated_at from af_private.surveys s
      where s.org_name is not null order by s.updated_at desc limit 100) t), '[]'::jsonb),
    'heardOther', coalesce((select jsonb_agg(t.heard_other order by t.updated_at desc) from (
      select s.heard_other, s.updated_at from af_private.surveys s
      where s.heard_other is not null order by s.updated_at desc limit 50) t), '[]'::jsonb)
  );
end $$;

revoke execute on function af_private.admit_install(uuid) from public, anon, authenticated;
revoke execute on function
  public.af_guest_ping(uuid, text, text, text, boolean, boolean),
  public.af_guest_survey(uuid, text[], text, text, text, text, boolean),
  public.af_guest_forget(uuid),
  public.af_admin_installs()
from public, anon;
grant execute on function
  public.af_guest_ping(uuid, text, text, text, boolean, boolean),
  public.af_guest_survey(uuid, text[], text, text, text, text, boolean),
  public.af_guest_forget(uuid)
to anon, authenticated;
grant execute on function public.af_admin_installs() to authenticated;
