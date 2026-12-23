/**
 * R14 : relevé en LECTURE SEULE des réglages Cloudflare qui comptent pour l'exploration et le cache.
 * Jeton dédié `CLOUDFLARE_LECTURE_TOKEN` (jamais de repli sur le jeton de purge) et
 * `CLOUDFLARE_ZONE_ID`. Aucune valeur de référence dans ce dépôt : elle vit dans le dépôt privé.
 * Les règles de cache ne sont gardées que sous forme d'empreinte. Jamais le corps d'une réponse
 * dans un message.
 */
import { createHash } from "node:crypto";

type Env = Readonly<Record<string, string | undefined>>;
export type Reglages = Record<string, string>;

export type Releve =
  | {
      readonly statut: "ok";
      readonly reglages: Reglages;
      /** Réglages que le jeton n'a pas pu lire : ni comparés, ni supposés conformes. */
      readonly illisibles: readonly string[];
    }
  | { readonly statut: "indisponible"; readonly raison: string };

const API = "https://api.cloudflare.com/client/v4/zones";
const SIMPLES = ["ssl", "min_tls_version", "always_online"] as const;
const ROBOTS = ["fight_mode", "ai_bots_protection", "is_robots_txt_managed"] as const;
const CHEMIN_CACHE = "rulesets/phases/http_request_cache_settings/entrypoint";

type Lecture =
  { readonly ok: true; readonly result: unknown } | { readonly ok: false; code: number };

const champ = (o: unknown, cle: string): unknown =>
  typeof o === "object" && o !== null ? (o as Record<string, unknown>)[cle] : undefined;

function empreinteRegles(result: unknown): string {
  const regles = champ(result, "rules");
  if (!Array.isArray(regles) || regles.length === 0) return "aucune";
  // L'ordre compte : il fait partie du réglage. Dates et identifiants sont écartés.
  const utiles = regles.map((r) =>
    ["expression", "action", "action_parameters", "enabled"].map((c) => champ(r, c) ?? null),
  );
  return createHash("sha256").update(JSON.stringify(utiles)).digest("hex").slice(0, 16);
}

export async function releverReglages(
  deps: { readonly env?: Env; readonly fetchFn?: typeof fetch } = {},
): Promise<Releve> {
  const env = deps.env ?? process.env;
  const jeton = env["CLOUDFLARE_LECTURE_TOKEN"];
  const zone = env["CLOUDFLARE_ZONE_ID"];
  if (!jeton || !zone) {
    return {
      statut: "indisponible",
      raison: "Jeton de lecture ou zone Cloudflare non configurés.",
    };
  }
  const f = deps.fetchFn ?? fetch;
  const lire = async (chemin: string): Promise<Lecture> => {
    try {
      const r = await f(`${API}/${encodeURIComponent(zone)}/${chemin}`, {
        headers: { authorization: `Bearer ${jeton}` },
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
      if (!r.ok) return { ok: false, code: r.status };
      const json = (await r.json()) as { success?: boolean; result?: unknown };
      return json.success === true ? { ok: true, result: json.result } : { ok: false, code: 0 };
    } catch {
      return { ok: false, code: 0 };
    }
  };

  const reglages: Reglages = {};
  const illisibles: string[] = [];
  const poser = (nom: string, valeur: unknown): void => {
    if (typeof valeur === "string" || typeof valeur === "boolean") reglages[nom] = String(valeur);
    else illisibles.push(nom);
  };

  for (const nom of SIMPLES) {
    const r = await lire(`settings/${nom}`);
    poser(nom, r.ok ? champ(r.result, "value") : undefined);
  }
  const bots = await lire("bot_management");
  for (const nom of ROBOTS) poser(nom, bots.ok ? champ(bots.result, nom) : undefined);
  const cache = await lire(CHEMIN_CACHE);
  // 404 = aucune règle de cache posée : c'est un état, pas une panne.
  poser(
    "regles_de_cache",
    cache.ok ? empreinteRegles(cache.result) : cache.code === 404 ? "aucune" : undefined,
  );

  // Une zone injoignable rend 404 partout : « aucune règle » seule ne prouve rien.
  if (Object.keys(reglages).every((n) => n === "regles_de_cache")) {
    return { statut: "indisponible", raison: "Aucun réglage Cloudflare lisible avec ce jeton." };
  }
  return { statut: "ok", reglages, illisibles };
}

/** Noms seulement : un réglage absent de la référence ou illisible n'est pas un écart. */
export function comparerReglages(
  reference: Reglages,
  actuels: Reglages,
): { readonly ecarts: readonly string[]; readonly compares: number } {
  const communs = Object.keys(reference).filter((n) => Object.hasOwn(actuels, n));
  return { ecarts: communs.filter((n) => reference[n] !== actuels[n]), compares: communs.length };
}

export function lireReference(texte: string | undefined): Reglages | null {
  if (!texte) return null;
  try {
    const v: unknown = JSON.parse(texte);
    if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
    const entrees = Object.entries(v);
    return entrees.length > 0 && entrees.every(([, x]) => typeof x === "string")
      ? (Object.fromEntries(entrees) as Reglages)
      : null;
  } catch {
    return null;
  }
}
