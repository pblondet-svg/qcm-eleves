// app/api/travaux/route.ts — enregistre le travail d'un élève (QCM, dissertation, séance de révision).
// Les élèves peuvent seulement ajouter : ils ne lisent pas ces tables (lecture en Mode Prof, via /api/prof/db).
import { dbServeur } from "@/lib/prof-serveur";

export const dynamic = "force-dynamic";

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return Response.json({ error: "requête invalide" }, { status: 400 }); }
  const commun = { id: uid(), eleve_nom: txt(b?.eleve_nom, 60).trim() || "Anonyme" };
  let table: string, ligne: Record<string, unknown>;

  if (b?.type === "resultat") {
    table = "resultats";
    ligne = { ...commun, chapter: txt(b.chapter, 300), score: num(b.score, 200), total: num(b.total, 200), pourcentage: num(b.pourcentage, 100) };
  } else if (b?.type === "dissertation") {
    table = "dissertations";
    ligne = {
      ...commun, sujet: txt(b.sujet, 1000), matiere: txt(b.matiere, 30) || "philosophie",
      notions: Array.isArray(b.notions) ? b.notions.slice(0, 20).map((n) => txt(n, 100)) : [],
      notion_principale: txt(b.notion_principale, 200), texte_eleve: txt(b.texte_eleve, 40000),
      corrige_ia: txt(b.corrige_ia, 20000), mode_travail: txt(b.mode_travail, 30) || "corrige", created_at: Date.now(),
    };
  } else if (b?.type === "session") {
    table = "sessions_revision";
    ligne = {
      ...commun, texte_id: txt(b.texte_id, 80), texte_titre: txt(b.texte_titre, 300), chapitre: txt(b.chapitre, 300),
      matiere: txt(b.matiere, 30) || "hlp", notion_principale: txt(b.notion_principale, 200),
      duree_secondes: num(b.duree_secondes, 86400), nb_messages: num(b.nb_messages, 1000), created_at: Date.now(),
    };
  } else return Response.json({ error: "requête invalide" }, { status: 400 });

  try {
    const { error } = await dbServeur().from(table).insert(ligne);
    if (error) throw new Error(error.message);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("travaux :", (e as Error).message);
    return Response.json({ error: "enregistrement impossible" }, { status: 500 });
  }
}
