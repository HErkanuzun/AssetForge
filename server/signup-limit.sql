-- SPDX-License-Identifier: AGPL-3.0-only
-- AssetForge: aynı ağdan günde en fazla N yeni hesap (Supabase "Before User Created" kancası).
-- accounts.sql'den SONRA, Supabase → SQL Editor'da çalıştırın; yeniden çalıştırmak güvenlidir.
-- Sonra Authentication → Auth Hooks → Before User Created → Postgres → public.af_before_user_created.
--
-- Amaç: tek bir kişi sahte hesaplar açarak e-posta kotasını (Brevo ücretsiz: günde 300) bitiremesin.
-- IP adresi açık hâliyle saklanmaz: yalnızca özeti tutulur ve 24 saat sonra silinir.
-- IPv6'da tek bağlantı bir /64 bloğunun tamamını kullanabildiği için sayım /64 bloğu üzerinden yapılır.
-- Kanca hata verirse kayıt engellenmez (kayıtlar hiçbir zaman bu yüzden bozulmasın); saatlik e-posta
-- sınırı (Authentication → Rate Limits) her durumda geçerlidir.
-- Sınırı değiştirmek için aşağıdaki max_per_day değerini değiştirip dosyayı yeniden çalıştırın.

create schema if not exists af_private;
revoke all on schema af_private from public, anon, authenticated;
grant usage on schema af_private to supabase_auth_admin;

create table if not exists af_private.signup_attempts (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists signup_attempts_ip_at on af_private.signup_attempts (ip_hash, at);
alter table af_private.signup_attempts enable row level security;
revoke all on table af_private.signup_attempts from public, anon, authenticated;
grant select, insert, delete on table af_private.signup_attempts to supabase_auth_admin;
drop policy if exists signup_attempts_auth_admin on af_private.signup_attempts;
create policy signup_attempts_auth_admin on af_private.signup_attempts
  for all to supabase_auth_admin using (true) with check (true);

create or replace function public.af_before_user_created(event jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  max_per_day constant integer := 5;
  ip text := nullif(trim(event -> 'metadata' ->> 'ip_address'), '');
  addr inet;
  key text;
  h text;
  n integer;
begin
  if ip is null then return '{}'::jsonb; end if;
  begin
    addr := ip::inet;
    key := case when family(addr) = 6 then network(set_masklen(addr, 64))::text else host(addr) end;
  exception when others then
    key := ip;
  end;
  h := encode(sha256(convert_to('af-signup:' || key, 'UTF8')), 'hex');
  -- aynı ağdan eşzamanlı iki kayıt sınırı birlikte aşamasın
  perform pg_advisory_xact_lock(hashtext(h));
  delete from af_private.signup_attempts where at < now() - interval '1 day';
  select count(*) into n from af_private.signup_attempts where ip_hash = h;
  if n >= max_per_day then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Bu ağdan bugün çok fazla hesap açıldı: yarın yeniden deneyin. / Too many accounts were created from this network today: try again tomorrow.'
    ));
  end if;
  insert into af_private.signup_attempts (ip_hash) values (h);
  return '{}'::jsonb;
exception when others then
  -- sayım çalışmazsa kayıt yine açılır
  return '{}'::jsonb;
end $$;

revoke execute on function public.af_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.af_before_user_created(jsonb) to supabase_auth_admin;
