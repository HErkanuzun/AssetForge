-- SPDX-License-Identifier: AGPL-3.0-only
-- AssetForge bulut depolama şeması (Supabase): kullanıcı başına projeler ve ayarlar.
-- accounts.sql'den SONRA, Supabase → SQL Editor'da bir kez çalıştırın; yeniden çalıştırmak güvenlidir.
-- Uygulama tarafı: src/main/account/cloud.ts (masaüstü), src/renderer/src/cloudBridge.ts (web).
--
-- Saklananlar: proje dosyası (Proje Kitabı, asset listesi, hatlar, tasarım, evren, oyun verisi, yayın ayarları)
-- ve gizli olmayan ayarlar. API anahtarları, token'lar, model / görsel / ses dosyaları ve gömülü (data:) içerik
-- istemcide ayıklanır; sunucu da boyut sınırı koyar.
--
-- Tablolara istemciden doğrudan erişim yoktur (RLS açık, politika yok). Uygulama yalnızca aşağıdaki işlevleri
-- çağırır; her işlev giriş yapmış kullanıcının kendi kayıtlarına dokunur.

create table if not exists public.af_projects (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  data jsonb not null,
  -- Her kayıtta bir artar; istemci kaydederken bildiği sürümü gönderir, eskiyse çakışma döner (birleştirip yeniden dener)
  rev integer not null default 1,
  bytes integer not null default 0,
  -- Son kaydeden: 'desktop' ya da 'web'
  source text not null default 'desktop',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists af_projects_owner on public.af_projects (owner, updated_at desc);
alter table public.af_projects enable row level security;

create table if not exists public.af_user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.af_user_settings enable row level security;

-- Sınırlar: kullanıcı başına proje sayısı ve tek projenin JSON boyutu
create or replace function public.af_cloud_limits() returns json
language sql immutable set search_path = '' as $$
  select json_build_object('projects', 50, 'project_bytes', 4194304, 'settings_bytes', 65536);
$$;

-- Projelerim (içeriksiz liste)
create or replace function public.af_projects_list()
returns table (id uuid, name text, rev integer, bytes integer, source text, created_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  return query
  select p.id, p.name, p.rev, p.bytes, p.source, p.created_at, p.updated_at
  from public.af_projects p where p.owner = auth.uid()
  order by p.updated_at desc;
end $$;

-- Tek proje (içerikle)
create or replace function public.af_project_get(p_id uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.af_projects;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into r from public.af_projects p where p.id = p_id and p.owner = auth.uid();
  if r.id is null then raise exception 'project not found' using errcode = 'P0002'; end if;
  return json_build_object('id', r.id, 'name', r.name, 'rev', r.rev, 'data', r.data, 'source', r.source, 'updated_at', r.updated_at);
end $$;

-- Kaydet. p_id boşsa ya da kullanıcının böyle bir projesi yoksa yeni proje açar.
-- p_base_rev, istemcinin bildiği sürümdür: sunucudaki sürüm farklıysa hiçbir şey yazılmaz, {conflict: true, rev} döner.
create or replace function public.af_project_save(p_id uuid, p_name text, p_data jsonb, p_base_rev integer, p_source text default 'desktop')
returns json
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  lim json := public.af_cloud_limits();
  size integer;
  cur public.af_projects;
  src text := case when p_source in ('desktop', 'web') then p_source else 'desktop' end;
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'project must be an object' using errcode = '22023'; end if;
  size := octet_length(p_data::text);
  if size > (lim ->> 'project_bytes')::integer then
    raise exception 'project too large (% bytes)', size using errcode = '54000';
  end if;
  if p_id is not null then
    select * into cur from public.af_projects p where p.id = p_id and p.owner = uid for update;
  end if;
  if cur.id is null then
    if (select count(*) from public.af_projects p where p.owner = uid) >= (lim ->> 'projects')::integer then
      raise exception 'project limit reached' using errcode = '54000';
    end if;
    insert into public.af_projects (id, owner, name, data, rev, bytes, source)
    -- İstemcinin kimliği başka birine aitse (ya da yoksa) yeni kimlik verilir
    values (
      case when p_id is not null and not exists (select 1 from public.af_projects x where x.id = p_id) then p_id else gen_random_uuid() end,
      uid, left(coalesce(p_name, ''), 120), p_data, 1, size, src
    )
    returning * into cur;
    return json_build_object('id', cur.id, 'rev', cur.rev, 'conflict', false, 'created', true);
  end if;
  if p_base_rev is distinct from cur.rev then
    return json_build_object('id', cur.id, 'rev', cur.rev, 'conflict', true, 'created', false);
  end if;
  update public.af_projects set
    name = left(coalesce(p_name, name), 120),
    data = p_data,
    rev = rev + 1,
    bytes = size,
    source = src,
    updated_at = now()
  where id = cur.id
  returning * into cur;
  return json_build_object('id', cur.id, 'rev', cur.rev, 'conflict', false, 'created', false);
end $$;

create or replace function public.af_project_delete(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  delete from public.af_projects p where p.id = p_id and p.owner = auth.uid();
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Ayarlar (gizli olmayanlar): son kaydeden kazanır
create or replace function public.af_settings_get() returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.af_user_settings;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into r from public.af_user_settings s where s.user_id = auth.uid();
  return json_build_object('data', coalesce(r.data, '{}'::jsonb), 'updated_at', r.updated_at);
end $$;

create or replace function public.af_settings_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  at timestamptz;
begin
  if uid is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'settings must be an object' using errcode = '22023'; end if;
  if octet_length(p_data::text) > (public.af_cloud_limits() ->> 'settings_bytes')::integer then
    raise exception 'settings too large' using errcode = '54000';
  end if;
  insert into public.af_user_settings (user_id, data, updated_at) values (uid, p_data, now())
  on conflict (user_id) do update set data = excluded.data, updated_at = excluded.updated_at
  returning updated_at into at;
  return at;
end $$;

revoke execute on function
  public.af_projects_list(),
  public.af_project_get(uuid),
  public.af_project_save(uuid, text, jsonb, integer, text),
  public.af_project_delete(uuid),
  public.af_settings_get(),
  public.af_settings_save(jsonb)
from public, anon;
grant execute on function
  public.af_cloud_limits(),
  public.af_projects_list(),
  public.af_project_get(uuid),
  public.af_project_save(uuid, text, jsonb, integer, text),
  public.af_project_delete(uuid),
  public.af_settings_get(),
  public.af_settings_save(jsonb)
to authenticated;
