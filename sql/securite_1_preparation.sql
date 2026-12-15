-- securite_1_preparation.sql — À exécuter AVANT d'essayer la nouvelle version du site.
-- Sans effet sur le site actuel : crée deux tables fermées et y reprend votre code actuel sous forme d'empreinte.
-- Peut être exécuté plusieurs fois.
begin;

create table if not exists public.prof_acces (
  id        integer primary key check (id = 1),
  empreinte text not null,
  maj       timestamptz not null default now()
);
create table if not exists public.prof_essais (
  id         bigint generated always as identity primary key,
  ip         text not null,
  created_at timestamptz not null default now()
);
create index if not exists prof_essais_ip on public.prof_essais (ip, created_at);

alter table public.prof_acces  enable row level security;
alter table public.prof_essais enable row level security;
revoke all on public.prof_acces, public.prof_essais from anon, authenticated;
grant select, insert, update, delete on public.prof_acces, public.prof_essais to service_role;

do $$
declare
  v_code text;
  v_sel  text := replace(gen_random_uuid()::text, '-', '');
begin
  if exists (select 1 from public.prof_acces where empreinte like 'scrypt$%') then
    return; -- code déjà changé dans la nouvelle version : on n'y touche pas
  end if;
  select value into v_code from public.config where key = 'prof_code';
  if v_code is null or v_code in ('', 'prof1234') then
    raise exception 'Le code prof est encore le code par défaut. Changez-le d''abord sur le site (Mode Prof, bouton « Code »), puis relancez ce script.';
  end if;
  insert into public.prof_acces (id, empreinte)
  values (1, 'sha256$' || v_sel || '$' || encode(sha256(convert_to(v_sel || v_code, 'UTF8')), 'hex'))
  on conflict (id) do update set empreinte = excluded.empreinte, maj = now();
end $$;

commit;

select 'Préparation terminée' as resultat;
