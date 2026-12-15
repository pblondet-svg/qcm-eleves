-- securite_2_fermeture.sql — À exécuter JUSTE APRÈS la mise en ligne de la nouvelle version (pas avant :
-- l'ancienne version du site cesserait de fonctionner).
--   1. ferme les accès directs à la base ; les élèves lisent seulement les contenus publics
--   2. supprime l'ancien code prof enregistré en clair
--   3. efface DÉFINITIVEMENT les adresses IP et les noms de plus de 30 jours dans usage_stats
--      (les lignes restent, pour les statistiques)
begin;

do $$
declare
  t text;
  p record;
begin
  if to_regclass('public.prof_acces') is null then
    raise exception 'Exécutez d''abord securite_1_preparation.sql';
  end if;
  if not exists (select 1 from public.prof_acces) then
    raise exception 'Aucun code prof enregistré : exécutez d''abord securite_1_preparation.sql';
  end if;

  foreach t in array array['config','textes','sujets_bac','resultats','dissertations','sessions_revision',
                           'connexions','usage_stats','faq_questions','faq_vues','productions_eleves','ai_cache',
                           'prof_acces','prof_essais'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Lecture publique : textes, sujets, et seulement les réglages utiles à l'affichage
grant select on public.textes, public.sujets_bac, public.config to anon, authenticated;
create policy "lecture publique" on public.textes     for select to anon, authenticated using (true);
create policy "lecture publique" on public.sujets_bac for select to anon, authenticated using (true);
create policy "lecture publique" on public.config     for select to anon, authenticated
  using (key in ('features_config', 'methode_content', 'faq_methode', 'cours_hlp1', 'cours_tle'));

delete from public.config where key = 'prof_code';

update public.usage_stats set ip = null, eleve_nom = null
where created_at < now() - interval '30 days' and (ip is not null or eleve_nom is not null);

commit;

-- Bilan : seules config, textes et sujets_bac doivent indiquer « lecture »
select c.relname as "table",
       case when c.relrowsecurity then 'oui' else 'NON' end as "protégée",
       case when has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete') then 'ÉCRITURE'
            when has_table_privilege('anon', c.oid, 'select') then 'lecture' else 'aucun' end as "accès public"
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1;
