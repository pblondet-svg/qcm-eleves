// lib/prof-serveur.ts — SERVEUR UNIQUEMENT. Vérification du code professeur et de la session.
// Le code n'est jamais envoyé au navigateur : seule son empreinte est gardée, dans la table prof_acces
// (sql/securite_1_preparation.sql), inaccessible avec la clé publique du site.
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const COOKIE = "prof_session";
const DUREE = 8 * 3600; // une session dure 8 heures au plus
const ESSAIS_MAX = 10;
const PAUSE_MIN = 15;
export const LONGUEUR_MIN = 12;

export const dbServeur = () => {
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!cle) throw new Error("SUPABASE_SERVICE_ROLE_KEY absente");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, cle, { auth: { persistSession: false } });
};

const egal = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// ── Empreinte du code ────────────────────────────────────────────────────────
export function empreinte(code: string) {
  const sel = randomBytes(16).toString("hex");
  return `scrypt$${sel}$${scryptSync(code, sel, 32).toString("hex")}`;
}
// « sha256$… » : reprise de l'ancien code par le script SQL, en attendant que le professeur le change
function codeCorrespond(code: string, enregistre: string) {
  const [methode, sel, attendu] = enregistre.split("$");
  if (!sel || !attendu) return false;
  if (methode === "scrypt") return egal(scryptSync(code, sel, 32).toString("hex"), attendu);
  if (methode === "sha256") return egal(createHash("sha256").update(sel + code).digest("hex"), attendu);
  return false;
}

async function lireEmpreinte(): Promise<string | null> {
  const { data, error } = await dbServeur().from("prof_acces").select("empreinte").eq("id", 1).maybeSingle();
  if (error) throw new Error("prof_acces : " + error.message);
  return data?.empreinte || null;
}

// ── Session : cookie signé, illisible par le JavaScript de la page ───────────
// La signature dépend de l'empreinte : changer le code ferme toutes les sessions ouvertes ailleurs.
const signer = (fin: number, emp: string) =>
  createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!).update(`prof|${fin}|${emp}`).digest("hex");

const attributs = `Path=/api; HttpOnly; SameSite=Strict${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
export const cookieOuvert = (emp: string) => {
  const fin = Math.floor(Date.now() / 1000) + DUREE;
  return `${COOKIE}=${fin}.${signer(fin, emp)}; ${attributs}`; // sans date : effacé à la fermeture du navigateur
};
export const cookieFerme = () => `${COOKIE}=; ${attributs}; Max-Age=0`;

export async function estProf(req: Request): Promise<boolean> {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)prof_session=(\d+)\.([0-9a-f]{64})(?:;|$)/);
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  try {
    const emp = await lireEmpreinte();
    return !!emp && egal(signer(Number(m[1]), emp), m[2]);
  } catch { return false; }
}

// ── Essais : 10 erreurs au plus par connexion internet en 15 minutes ─────────
export type Verdict = { ok: true; empreinte: string } | { ok: false; statut: number; message: string };

export async function verifierCode(req: Request, code: string): Promise<Verdict> {
  const ip = (req.headers.get("x-forwarded-for") || "inconnue").split(",")[0].trim().slice(0, 64);
  const client = dbServeur();
  const emp = await lireEmpreinte();
  if (!emp) return { ok: false, statut: 503, message: "Aucun code enregistré : exécutez sql/securite_1_preparation.sql" };

  await client.from("prof_essais").delete().lt("created_at", new Date(Date.now() - 86400000).toISOString());
  // L'essai est inscrit avant la vérification, pour que des essais simultanés soient tous comptés
  const { data: essai, error } = await client.from("prof_essais").insert({ ip }).select("id").single();
  if (error) throw new Error("prof_essais : " + error.message);
  const { count, error: e2 } = await client.from("prof_essais").select("id", { count: "exact", head: true })
    .eq("ip", ip).gte("created_at", new Date(Date.now() - PAUSE_MIN * 60000).toISOString());
  if (e2) throw new Error("prof_essais");
  if ((count || 0) > ESSAIS_MAX) {
    await client.from("prof_essais").delete().eq("id", essai.id);
    return { ok: false, statut: 429, message: `Trop d'essais. Réessayez dans ${PAUSE_MIN} minutes.` };
  }
  if (!code || code.length > 200 || !codeCorrespond(code, emp)) return { ok: false, statut: 401, message: "Code incorrect" };
  await client.from("prof_essais").delete().eq("ip", ip);
  return { ok: true, empreinte: emp };
}
