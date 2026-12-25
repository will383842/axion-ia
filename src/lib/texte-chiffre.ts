/**
 * Garde sur le texte des envois — détection PURE (aucun import serveur, aucun déchiffrement).
 *
 * Reconnaît, dans un texte prêt à partir :
 *  - une valeur au format de `pii-crypto` : `enc:v<n>:<IV 24 hex>:<chiffré hex>:<étiquette 32 hex>`
 *    (y compris mise en majuscules par un rendu, ou `:` encodé `%3A` dans une adresse) ;
 *  - le texte de remplacement `PII_DECRYPT_PLACEHOLDER`, brut, en entités HTML ou échappé
 *    MarkdownV2.
 * Une phrase qui cite seulement le préfixe n'est pas reconnue.
 *
 * Les motifs n'ont aucun quantificateur imbriqué et chaque segment est borné par un séparateur
 * absent de sa classe : pas de retour arrière coûteux.
 */

import { PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";

const SEP = "(?::|%3a)";
const VALEUR_CHIFFREE = `enc${SEP}v\\d{1,3}${SEP}[0-9a-f]{24}${SEP}[0-9a-f]+${SEP}[0-9a-f]{32}`;

function motifRemplacement(texte: string): string {
  return texte
    .replace(/[.*+?^${}()|[\]\\]/g, "\\\\?\\$&")
    .replace("—", "(?:—|&mdash;|&#8212;|&#x2014;)");
}

function motif(drapeaux: string): RegExp {
  // Lu à l'appel : une doublure partielle de `pii-crypto` (tests) ne l'exporte pas.
  let remplacement: string | undefined;
  try {
    remplacement = PII_DECRYPT_PLACEHOLDER;
  } catch {
    remplacement = undefined;
  }
  const source = [VALEUR_CHIFFREE, motifRemplacement(remplacement || "[encrypted — key missing]")];
  return new RegExp(source.join("|"), drapeaux);
}

export function contientTexteChiffre(texte: string): boolean {
  return motif("i").test(texte);
}

/** Noms des parties d'un envoi qui portent un texte illisible. */
export function champsTouches(parties: Record<string, string | undefined>): string[] {
  return Object.entries(parties)
    .filter(([, texte]) => contientTexteChiffre(texte ?? ""))
    .map(([nom]) => nom);
}

/** Sans caractère réservé MarkdownV2 : le remplacement ne casse pas un message échappé. */
export const MENTION_NON_COMMUNIQUE = "non communiqué";

export function masquerTexteChiffre(texte: string): string {
  return texte.replace(motif("gi"), MENTION_NON_COMMUNIQUE);
}

/**
 * Copie de `valeur` où chaque champ texte touché devient une chaîne vide, avec le chemin des
 * champs vidés (noms seulement). L'original n'est pas modifié.
 */
export function retirerTexteChiffre<T>(valeur: T): { valeur: T; champs: string[] } {
  const champs: string[] = [];
  const parcourir = (v: unknown, chemin: string[]): unknown => {
    if (typeof v === "string") {
      if (!contientTexteChiffre(v)) return v;
      champs.push(chemin.join("."));
      return "";
    }
    // Une clé qui n'a pas la forme d'un nom de champ peut être une donnée : elle n'est pas citée.
    const nom = (cle: string) => (/^\w{1,60}$/.test(cle) ? cle : "?");
    if (Array.isArray(v)) return v.map((x, i) => parcourir(x, [...chemin, String(i)]));
    if (v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
      return Object.fromEntries(
        Object.entries(v).map(([cle, x]) => [cle, parcourir(x, [...chemin, nom(cle)])]),
      );
    }
    return v;
  };
  return { valeur: parcourir(valeur, []) as T, champs };
}
