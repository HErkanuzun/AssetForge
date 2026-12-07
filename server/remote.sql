-- SPDX-License-Identifier: AGPL-3.0-only
-- AssetForge: web sürümünden (ya da başka bir bilgisayardan) istenen üretimi hesabın masaüstüne iletir.
-- accounts.sql ve cloud.sql'den SONRA, Supabase → SQL Editor'da çalıştırın; yeniden çalıştırmak güvenlidir.
-- Uygulama tarafı: src/main/account/remote.ts (masaüstü), src/renderer/src/cloud/cloudBridge.ts (web).
--
-- Akış: web, bulut projesi için bir iş sıraya koyar (af_remote_enqueue). Aynı hesapla açık masaüstü birkaç saniyede
-- bir sorar (af_remote_claim), işi alır, projeyi bu bilgisayardaki klasörüne indirir / eşitler, üretir ve dosyaları
-- o bilgisayara kaydeder; durumu ve kısa bir özeti geri yazar (af_remote_update). Dosyalar sunucuya hiç gelmez.
-- Tablolara istemciden doğrudan erişim yoktur (RLS açık, politika yok): her işlev yalnızca çağıranın kendi
-- satırlarına dokunur. Kötüye kullanıma karşı: hesap başına en fazla 20 bekleyen iş, iş başına 16 KB; 30 günlük işler
-- ve 90 gün görünmeyen cihazlar silinir.

create schema if not exists af_private;
revoke all on schema af_private from public, anon, authenticated;

create table if not exists public.af_devices (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  platform text,
  app_version text,
  accepts boolean not null default true,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists af_devices_user on public.af_devices (user_id);

create table if not exists public.af_remote_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.af_projects (id) on delete cascade,
  device_id uuid references public.af_devices (id) on delete set null,
  kind text not null check (kind in ('run')),
  payload jsonb not null,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'canceled')),
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  claimed_at timestamptz,
  finished_at timestamptz
);
create index if not exists af_remote_jobs_user on public.af_remote_jobs (user_id, status, created_at);
create index if not exists af_remote_jobs_project on public.af_remote_jobs (project_id);
create index if not exists af_remote_jobs_device on public.af_remote_jobs (device_id);

alter table public.af_devices enable row level security;
alter table public.af_remote_jobs enable row level security;
revoke all on table public.af_devices, public.af_remote_jobs from public, anon, authenticated;

-- Satırın JSON hali (web ve masaüstü aynı biçimi okur)
create or replace function af_private.remote_row(j public.af_remote_jobs) returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'id', j.id, 'project_id', j.project_id,
    'project_name', (select p.name from public.af_projects p where p.id = j.project_id),
    'device_id', j.device_id,
    'device_name', (select d.name from public.af_devices d where d.id = j.device_id),
    'kind', j.kind, 'payload', j.payload, 'status', j.status, 'result', j.result, 'error', j.error,
    'created_at', j.created_at, 'updated_at', j.updated_at, 'finished_at', j.finished_at);
$$;

-- Masaüstü: "buradayım" (her yoklamada); bir cihaz kimliği yalnızca bir hesabın olabilir
create or replace function public.af_device_hello(p_device uuid, p_name text, p_platform text, p_version text, p_accepts boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if p_device is null then raise exception 'device id required' using errcode = '22023'; end if;
  insert into public.af_devices as d (id, user_id, name, platform, app_version, accepts, last_seen)
  values (p_device, me, left(coalesce(nullif(trim(p_name), ''), 'AssetForge'), 60), left(p_platform, 40), left(p_version, 32), coalesce(p_accepts, true), now())
  on conflict (id) do update set
    name = excluded.name, platform = excluded.platform, app_version = excluded.app_version,
    accepts = excluded.accepts, last_seen = now()
  where d.user_id = me;
  if not found then raise exception 'device belongs to another account' using errcode = '42501'; end if;
  -- 90 gün görünmeyen cihazlar silinir
  delete from public.af_devices d where d.user_id = me and d.last_seen < now() - interval '90 days';
end $$;

-- Hesabın masaüstleri: son 2 dakikada görüldüyse çevrimiçi
create or replace function public.af_devices_list() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
    'id', d.id, 'name', d.name, 'platform', d.platform, 'app_version', d.app_version, 'accepts', d.accepts,
    'last_seen', d.last_seen, 'online', d.last_seen > now() - interval '2 minutes') order by d.last_seen desc), '[]'::json)
  from public.af_devices d where d.user_id = auth.uid();
$$;

-- Web: iş sıraya koy. Proje çağıranın olmalı; en fazla 20 bekleyen iş, yük en fazla 16 KB
create or replace function public.af_remote_enqueue(p_project uuid, p_kind text, p_payload jsonb, p_device uuid default null)
returns json
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  j public.af_remote_jobs;
begin
  if me is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.af_projects p where p.id = p_project and p.owner = me) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;
  if p_device is not null and not exists (select 1 from public.af_devices d where d.id = p_device and d.user_id = me) then
    raise exception 'device not found' using errcode = 'P0002';
  end if;
  if p_kind is distinct from 'run' then raise exception 'unknown job kind' using errcode = '22023'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 16384 then
    raise exception 'job too large' using errcode = '54000';
  end if;
  if (select count(*) from public.af_remote_jobs r where r.user_id = me and r.status = 'queued') >= 20 then
    raise exception 'too many queued jobs' using errcode = '54000';
  end if;
  delete from public.af_remote_jobs r where r.user_id = me and r.created_at < now() - interval '30 days';
  insert into public.af_remote_jobs (user_id, project_id, device_id, kind, payload)
  values (me, p_project, p_device, p_kind, p_payload) returning * into j;
  return af_private.remote_row(j);
end $$;

-- Masaüstü: sıradaki işi al (aynı anda iki cihaz aynı işi alamaz). Uzun süre ses vermeyen "çalışıyor" işler düşer.
create or replace function public.af_remote_claim(p_device uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  j public.af_remote_jobs;
begin
  if me is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.af_devices d where d.id = p_device and d.user_id = me) then
    raise exception 'device not found' using errcode = 'P0002';
  end if;
  update public.af_remote_jobs r set status = 'failed', error = 'stale', finished_at = now(), updated_at = now()
  where r.user_id = me and r.status = 'running' and r.updated_at < now() - interval '6 hours';
  select * into j from public.af_remote_jobs r
  where r.user_id = me and r.status = 'queued' and (r.device_id is null or r.device_id = p_device)
  order by r.created_at limit 1 for update skip locked;
  if not found then return null; end if;
  update public.af_remote_jobs r set status = 'running', device_id = p_device, claimed_at = now(), updated_at = now()
  where r.id = j.id returning * into j;
  return af_private.remote_row(j);
end $$;

-- Masaüstü: ilerleme / sonuç (yalnızca o cihazın aldığı iş; özet en fazla 16 KB)
create or replace function public.af_remote_update(p_id uuid, p_device uuid, p_status text, p_result jsonb, p_error text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if p_status not in ('running', 'done', 'failed') then raise exception 'bad status' using errcode = '22023'; end if;
  if p_result is not null and octet_length(p_result::text) > 16384 then raise exception 'result too large' using errcode = '54000'; end if;
  update public.af_remote_jobs r set
    status = p_status, result = coalesce(p_result, r.result), error = left(p_error, 500), updated_at = now(),
    finished_at = case when p_status in ('done', 'failed') then now() else null end
  where r.id = p_id and r.user_id = me and r.device_id = p_device and r.status = 'running';
  return found;
end $$;

-- Hesabın son işleri (web ve masaüstü)
create or replace function public.af_remote_list() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(af_private.remote_row(t.r) order by (t.r).created_at desc), '[]'::json)
  from (select r from public.af_remote_jobs r where r.user_id = auth.uid() order by r.created_at desc limit 50) t;
$$;

-- Yalnızca henüz alınmamış iş iptal edilir (çalışanı masaüstündeki Üretim kuyruğu durdurur)
create or replace function public.af_remote_cancel(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.af_remote_jobs r set status = 'canceled', updated_at = now(), finished_at = now()
  where r.id = p_id and r.user_id = auth.uid() and r.status = 'queued';
  return found;
end $$;

revoke execute on function af_private.remote_row(public.af_remote_jobs) from public, anon, authenticated;
revoke execute on function
  public.af_device_hello(uuid, text, text, text, boolean),
  public.af_devices_list(),
  public.af_remote_enqueue(uuid, text, jsonb, uuid),
  public.af_remote_claim(uuid),
  public.af_remote_update(uuid, uuid, text, jsonb, text),
  public.af_remote_list(),
  public.af_remote_cancel(uuid)
from public, anon;
grant execute on function
  public.af_device_hello(uuid, text, text, text, boolean),
  public.af_devices_list(),
  public.af_remote_enqueue(uuid, text, jsonb, uuid),
  public.af_remote_claim(uuid),
  public.af_remote_update(uuid, uuid, text, jsonb, text),
  public.af_remote_list(),
  public.af_remote_cancel(uuid)
to authenticated;
