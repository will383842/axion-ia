/**
 * Téléchargement du relais du Studio (plan § 2.2, option C) : une seule fois, sans redirection,
 * avec délai, plafond de taille LU EN FLUX, et empreinte vérifiée.
 *
 * ⛔ On ne passe JAMAIS `req.signal` ici : un client du Studio qui coupe sa connexion ne doit pas
 * laisser un fichier à moitié écrit côté site. ⛔ L'URL complète porte le jeton : elle n'est
 * jamais journalisée (hôte et nom de fichier seulement, voir `descriptionSure`).
 */
import { createHash } from "node:crypto";
import { HOTE_RELAIS_STUDIO, TAILLE_MAX_IMAGE_OCTETS } from "./contrat";

export const DELAI_TELECHARGEMENT_MS = 10_000;

export type MotifTelechargement =
  "reseau" | "delai" | "statut" | "type" | "taille" | "sha256" | "corps_absent";

export type ResultatTelechargement =
  { ok: true; octets: Buffer; sha256: string } | { ok: false; motif: MotifTelechargement };

export interface DemandeTelechargement {
  url: string;
  mime: string;
  taille: number;
  sha256: string;
}

/** Hôte et nom de fichier seulement : jamais le jeton (chemin) ni la requête. */
export function descriptionSure(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname}/…/${u.pathname.split("/").pop() ?? ""}`;
  } catch {
    return "url_illisible";
  }
}

export async function telechargerImage(
  d: DemandeTelechargement,
  fetchImpl: typeof fetch = fetch,
): Promise<ResultatTelechargement> {
  const plafond = Math.min(d.taille, TAILLE_MAX_IMAGE_OCTETS);
  let reponse: Response;
  try {
    reponse = await fetchImpl(d.url, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(DELAI_TELECHARGEMENT_MS),
      headers: { accept: d.mime },
    });
  } catch (err) {
    const nom = (err as { name?: string } | null)?.name ?? "";
    return {
      ok: false,
      motif: nom === "TimeoutError" || nom === "AbortError" ? "delai" : "reseau",
    };
  }
  if (reponse.status !== 200) return { ok: false, motif: "statut" };
  const type = (reponse.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (type !== d.mime) return { ok: false, motif: "type" };
  const annonce = reponse.headers.get("content-length");
  if (annonce !== null) {
    const n = Number(annonce);
    if (!Number.isFinite(n) || n > TAILLE_MAX_IMAGE_OCTETS || n !== d.taille) {
      return { ok: false, motif: "taille" };
    }
  }
  if (!reponse.body) return { ok: false, motif: "corps_absent" };

  const lecteur = reponse.body.getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      total += value.byteLength;
      if (total > plafond) {
        await lecteur.cancel().catch(() => undefined);
        return { ok: false, motif: "taille" };
      }
      morceaux.push(value);
    }
  } catch (err) {
    const nom = (err as { name?: string } | null)?.name ?? "";
    return {
      ok: false,
      motif: nom === "TimeoutError" || nom === "AbortError" ? "delai" : "reseau",
    };
  }
  if (total !== d.taille) return { ok: false, motif: "taille" };
  const octets = Buffer.concat(morceaux);
  const sha256 = createHash("sha256").update(octets).digest("hex");
  if (sha256 !== d.sha256) return { ok: false, motif: "sha256" };
  return { ok: true, octets, sha256 };
}

/** Garde de syntaxe : l'hôte du relais est figé (une seconde barrière après le schéma). */
export function estHoteRelais(url: string): boolean {
  try {
    return new URL(url).hostname === HOTE_RELAIS_STUDIO;
  } catch {
    return false;
  }
}
