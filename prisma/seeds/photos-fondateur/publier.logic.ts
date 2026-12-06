/**
 * Logique pure du script de publication des photos du fondateur (sans base, sans service).
 * Importable par les tests ; `publier.run.ts` assemble le tout.
 */
import { ensureAsciiSlug } from "../../../src/server/image-bank/utils/slug";

export const NUMEROS_ATTENDUS = [4, 8, 10, 11, 12, 13, 14] as const;
export const LICENCE_ATTENDUE = "all-rights-reserved";
export const ALT_MIN = 30;
export const ALT_MAX = 125;

export interface PhotoManifeste {
  numero: number;
  fichier: string;
  titre: string;
  alt_fr: string;
  alt_en?: string;
  legende_fr: string;
  legende_en?: string;
}

export interface Options {
  ecrire: boolean;
  verifierHttp: string | null;
}

const MOTS_INTERDITS = [
  /mise en situation/i,
  /générée? par ia/i,
  /ia générative/i,
  /\d\s*(€|euros?)/i,
];

export function slugCanonique(titre: string): string {
  return ensureAsciiSlug(titre);
}

export function analyserArguments(argv: string[]): Options {
  const opts: Options = { ecrire: false, verifierHttp: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ecrire") opts.ecrire = true;
    else if (a === "--verifier-http") {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) throw new Error("--verifier-http demande une URL de base");
      opts.verifierHttp = v.replace(/\/+$/, "");
      i++;
    } else throw new Error(`Argument inconnu : ${a}`);
  }
  return opts;
}

/** Retourne la liste des problèmes (vide = manifeste conforme). */
export function validerManifeste(manifeste: { photos?: PhotoManifeste[] }): string[] {
  const problemes: string[] = [];
  const photos = manifeste.photos ?? [];
  const numeros = photos.map((p) => p.numero).sort((a, b) => a - b);
  if (JSON.stringify(numeros) !== JSON.stringify([...NUMEROS_ATTENDUS])) {
    problemes.push(`numéros attendus ${NUMEROS_ATTENDUS.join(",")}, trouvés ${numeros.join(",")}`);
  }
  for (const p of photos) {
    const n = `photo ${p.numero}`;
    if (!p.titre || !p.legende_fr) problemes.push(`${n} : titre ou légende FR vide`);
    if (!p.alt_fr || p.alt_fr.length < ALT_MIN || p.alt_fr.length > ALT_MAX) {
      problemes.push(`${n} : alt FR hors ${ALT_MIN}-${ALT_MAX} caractères`);
    }
    if (p.alt_en !== undefined && (p.alt_en.length < ALT_MIN || p.alt_en.length > ALT_MAX)) {
      problemes.push(`${n} : alt EN hors ${ALT_MIN}-${ALT_MAX} caractères`);
    }
    for (const [champ, texte] of Object.entries(p)) {
      if (typeof texte === "string" && MOTS_INTERDITS.some((re) => re.test(texte))) {
        problemes.push(`${n} : mot interdit dans ${champ}`);
      }
    }
  }
  return problemes;
}

/** Erreur réduite à nom, code et première ligne tronquée : jamais de requête ni de valeurs. */
export function nettoyerErreur(err: unknown): string {
  const e = err as { name?: unknown; code?: unknown; message?: unknown } | null;
  const nom = typeof e?.name === "string" ? e.name : "Error";
  const code = typeof e?.code === "string" ? e.code : "-";
  const brut = typeof e?.message === "string" ? e.message : "";
  const ligne = (brut.split("\n").find((l) => l.trim() !== "") ?? "").trim().slice(0, 200);
  return `${nom} code=${code} ${ligne}`.trim();
}

export function tronquer(texte: string | null | undefined, n = 40): string {
  const t = texte ?? "";
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

/** Vérifie une page publique : 200, Person présent, ni license ni creativecommons. */
export function analyserPage(statut: number, corps: string): { ok: boolean; detail: string } {
  const jsonld = [
    ...corps.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi),
  ]
    .map((m) => m[1])
    .join("\n");
  const code200 = statut === 200;
  const person = /"@type"\s*:\s*"Person"/.test(jsonld);
  const sansLicence = !/"license"/i.test(jsonld) && !/creativecommons/i.test(jsonld);
  return {
    ok: code200 && person && sansLicence,
    detail: `200:${code200 ? "oui" : "non"} Person:${person ? "oui" : "non"} sansLicence:${sansLicence ? "oui" : "non"}`,
  };
}
