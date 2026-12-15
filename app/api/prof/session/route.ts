// app/api/prof/session/route.ts — POST : ouvrir le Mode Prof avec le code ; DELETE : le fermer.
import { cookieFerme, cookieOuvert, verifierCode } from "@/lib/prof-serveur";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const b = await req.json().catch(() => ({}));
    const v = await verifierCode(req, String(b?.code ?? ""));
    if (!v.ok) return Response.json({ error: v.message }, { status: v.statut });
    return Response.json({ ok: true }, { headers: { "Set-Cookie": cookieOuvert(v.empreinte) } });
  } catch (e) {
    console.error("session prof :", (e as Error).message);
    return Response.json({ error: "Vérification impossible pour le moment" }, { status: 503 });
  }
}

export async function DELETE() {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": cookieFerme() } });
}
