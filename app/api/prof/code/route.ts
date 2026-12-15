// app/api/prof/code/route.ts — changer le code professeur (session ouverte + ancien code exigés).
import { LONGUEUR_MIN, cookieOuvert, dbServeur, empreinte, estProf, verifierCode } from "@/lib/prof-serveur";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!(await estProf(req))) return Response.json({ error: "Session expirée : quittez le Mode Prof et reconnectez-vous" }, { status: 401 });
  try {
    const b = await req.json().catch(() => ({}));
    const nouveau = String(b?.nouveau ?? "");
    if (nouveau.length < LONGUEUR_MIN || nouveau.length > 200) return Response.json({ error: `Le nouveau code doit faire au moins ${LONGUEUR_MIN} caractères` }, { status: 400 });
    const v = await verifierCode(req, String(b?.ancien ?? ""));
    if (!v.ok) return Response.json({ error: v.statut === 401 ? "Ancien code incorrect" : v.message }, { status: v.statut });
    const emp = empreinte(nouveau);
    const { error } = await dbServeur().from("prof_acces").upsert({ id: 1, empreinte: emp, maj: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return Response.json({ ok: true }, { headers: { "Set-Cookie": cookieOuvert(emp) } });
  } catch (e) {
    console.error("code prof :", (e as Error).message);
    return Response.json({ error: "Erreur lors de la sauvegarde" }, { status: 503 });
  }
}
