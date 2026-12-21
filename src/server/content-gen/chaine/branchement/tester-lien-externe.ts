/**
 * Test d'un lien externe (R6), extrait de `ports-io.ts` SANS changement de comportement : ce module
 * n'importe ni Prisma ni Redis, ce qui permet à la répétition hors prod (`scripts/content-gen/
 * repetition-chaine.ts`) de le réutiliser. `ports-io.ts` le réexporte sous les mêmes noms.
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { hotePublic, type ResultatLien } from "../roles/verificateur-faits";

const DELAI_LIEN_MS = 5000;
const REDIRECTIONS_MAX = 3;

/** Adresse résolue privée, locale ou réservée : refusée à chaque saut (anti-SSRF). */
export function adressePrivee(adresse: string): boolean {
  const v = isIP(adresse);
  if (v === 4) {
    const [a = 0, b = 0] = adresse.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 192 && b === 0 && Number(adresse.split(".")[2]) === 0) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  if (v === 6) {
    const m = adresse.toLowerCase();
    return (
      m === "::1" ||
      m === "::" ||
      m.startsWith("fc") ||
      m.startsWith("fd") ||
      m.startsWith("fe8") ||
      m.startsWith("fe9") ||
      m.startsWith("fea") ||
      m.startsWith("feb") ||
      m.startsWith("::ffff:") ||
      m.startsWith("64:ff9b:") ||
      m.startsWith("2002:")
    );
  }
  return true; // illisible : refusé
}

export type Resolveur = (hote: string) => Promise<ReadonlyArray<string>>;
export type Requeteur = (
  url: string,
  methode: "HEAD" | "GET",
) => Promise<{ status: number; location: string | null }>;

/**
 * Suit les redirections À LA MAIN (3 au plus). À chaque saut : hôte public (`hotePublic`) ET toutes
 * les adresses résolues publiques. Lève en cas d'erreur réseau ou d'hôte refusé (jamais « ok »).
 */
export async function testerLienExterne(
  urlDepart: string,
  deps: { readonly resoudre?: Resolveur; readonly requeter?: Requeteur } = {},
): Promise<ResultatLien> {
  const resoudre: Resolveur =
    deps.resoudre ??
    (async (h) => (await lookup(h, { all: true })).map((a: { address: string }) => a.address));
  const requeter: Requeteur =
    deps.requeter ??
    (async (url, methode) => {
      const r = await fetch(url, {
        method: methode,
        redirect: "manual",
        signal: AbortSignal.timeout(DELAI_LIEN_MS),
        headers: { "user-agent": "Axion-IA-verification-liens/1.0" },
      });
      // Le corps n'est jamais lu : la connexion est libérée.
      await r.body?.cancel().catch(() => undefined);
      return { status: r.status, location: r.headers.get("location") };
    });

  let url = urlDepart;
  for (let saut = 0; saut <= REDIRECTIONS_MAX; saut++) {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("schéma refusé");
    if (!hotePublic(url)) throw new Error("hôte non public");
    const adresses = await resoudre(u.hostname);
    if (adresses.length === 0 || adresses.some(adressePrivee)) {
      throw new Error("adresse résolue non publique");
    }
    let r = await requeter(url, "HEAD");
    // HEAD refusé ou en erreur côté serveur : le GET tranche.
    if (r.status === 405 || r.status === 501 || r.status === 403) r = await requeter(url, "GET");
    if (r.status >= 300 && r.status < 400) {
      if (!r.location) return { statut: r.status, urlFinale: url };
      url = new URL(r.location, url).toString();
      continue;
    }
    return { statut: r.status, urlFinale: url };
  }
  return { statut: 310, urlFinale: url }; // trop de redirections : jamais « 200 »
}
