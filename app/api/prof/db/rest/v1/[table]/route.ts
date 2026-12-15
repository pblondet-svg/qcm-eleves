// Relais du Mode Prof vers la base : vérifie la session du professeur, puis transmet la demande
// avec la clé serveur. Limité aux tables ci-dessous (prof_acces et prof_essais en sont exclues).
import { NextRequest } from "next/server";
import { estProf } from "@/lib/prof-serveur";

export const dynamic = "force-dynamic";

const TABLES = ["config", "textes", "sujets_bac", "resultats", "dissertations", "sessions_revision", "usage_stats"];
const ALLER = ["accept", "content-type", "prefer", "range", "range-unit"];
const RETOUR = ["content-type", "content-range"];

async function relais(req: NextRequest, { params }: { params: Promise<{ table: string }> }) {
  const { table } = await params;
  if (!(await estProf(req))) return Response.json({ message: "Réservé au professeur" }, { status: 401 });
  if (!TABLES.includes(table)) return Response.json({ message: "Table non autorisée" }, { status: 403 });

  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const headers = new Headers({ apikey: cle, Authorization: `Bearer ${cle}` });
  for (const h of ALLER) { const v = req.headers.get(h); if (v) headers.set(h, v); }
  const corps = req.method === "GET" || req.method === "HEAD" ? undefined : await req.text();
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${table}${req.nextUrl.search}`,
    { method: req.method, headers, body: corps || undefined, cache: "no-store" });

  const retour = new Headers({ "Cache-Control": "no-store" });
  for (const h of RETOUR) { const v = r.headers.get(h); if (v) retour.set(h, v); }
  const vide = req.method === "HEAD" || r.status === 204;
  return new Response(vide ? null : await r.text(), { status: r.status, headers: retour });
}

export { relais as GET, relais as HEAD, relais as POST, relais as PATCH, relais as DELETE };
