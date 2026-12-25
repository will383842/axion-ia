/**
 * Garde sur le texte des envois — détection PURE (aucun import serveur, aucun déchiffrement).
 *
 * Reconnaît, dans un texte prêt à partir :
 *  - une valeur de `pii-crypto` (`enc:v<n>:<IV>:<chiffré>:<étiquette>`), ENTIÈRE OU COUPÉE : dès
 *    le préfixe suivi de 8 caractères hexadécimaux, le reste étant facultatif (des gabarits
 *    bornent la longueur d'un champ) ; y compris en majuscules ou avec `:` encodé `%3A` ;
 *  - le texte de remplacement `PII_DECRYPT_PLACEHOLDER`, brut, en entités HTML, échappé
 *    MarkdownV2 ou encodé dans une adresse, ENTIER OU COUPÉ : brut, dès le tiret long.
 * Une phrase qui cite seulement le préfixe n'est pas reconnue.
 *
 * Les motifs n'ont aucun quantificateur imbriqué et chaque répétition commence par un séparateur
 * absent de la classe qui suit : pas de retour arrière coûteux.
 */

import { PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";

const SEP = "(?::|%3a)";
const VALEUR_CHIFFREE = `enc${SEP}v\\d{1,3}${SEP}[0-9a-f]{8}[0-9a-f]*(?:${SEP}[0-9a-f]*){0,2}`;
const ESPACE_URL = "(?:%20|\\+)";
const REMPLACEMENT_ENCODE = `%5bencrypted${ESPACE_URL}(?:%e2%80%94(?:${ESPACE_URL}key(?:${ESPACE_URL}missing(?:%5d)?)?)?)?`;
// Coupé avant le tiret, le texte brut se confondrait avec une phrase ordinaire entre crochets.
const TIRET = "(?:—|&mdash;|&#8212;|&#x2014;)";
const REMPLACEMENT_COUPE = `\\\\?\\[encrypted ${TIRET}(?: key(?: missing(?:\\\\?\\])?)?)?`;

function motifRemplacement(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, "\\\\?\\$&").replace("—", TIRET);
}

function motif(drapeaux: string): RegExp {
  // Lu à l'appel : une doublure partielle de `pii-crypto` (tests) ne l'exporte pas.
  let remplacement: string | undefined;
  try {
    remplacement = PII_DECRYPT_PLACEHOLDER;
  } catch {
    remplacement = undefined;
  }
  const source = [
    VALEUR_CHIFFREE,
    REMPLACEMENT_ENCODE,
    motifRemplacement(remplacement || "[encrypted — key missing]"),
    REMPLACEMENT_COUPE,
  ];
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

/**
 * Les SEULS champs de charge dont le retrait peut laisser partir un e-mail : le prénom du
 * destinataire, sous les trois formes que les gabarits lisent pour saluer (`prenom`, la clé
 * `salutation` des e-mails de devis, et `contactName` dont ils prennent le premier mot). Le nom du
 * champ ne suffit pas : `seuleLaSalutationChange` vérifie que le gabarit sait s'en passer.
 */
const CHAMPS_SALUTATION: ReadonlySet<string> = new Set([
  "prenom",
  "salutation.prenom",
  "contactName",
]);

export function estChampSalutation(chemin: string): boolean {
  return CHAMPS_SALUTATION.has(chemin);
}

/** Prénom fictif du rendu témoin. */
export const PRENOM_TEMOIN = "Zzsentinelle";

/** Copie de la charge où chaque champ de salutation nommé reçoit `valeur`. */
export function poserSalutation(
  charge: Record<string, unknown>,
  champs: readonly string[],
  valeur: string,
): Record<string, unknown> {
  const copie: Record<string, unknown> = { ...charge };
  for (const chemin of champs) {
    if (chemin === "salutation.prenom") {
      copie["salutation"] = { ...(copie["salutation"] as object), prenom: valeur };
    } else {
      copie[chemin] = valeur;
    }
  }
  return copie;
}

interface PartiesRendues {
  subject: string;
  html: string;
  text: string;
}

/** Sans les différences de mise en page : commentaires de rendu, remplissage invisible, blancs. */
function normaliser(texte: string): string {
  return texte
    .replace(/<!-- -->/g, "")
    .replace(/&nbsp;|&#xa0;|&#160;|[\u00a0\u00ad\u034f\u200b-\u200f\u2007\u2060\ufeff]/gi, "")
    .replace(/\s+/g, " ");
}

export function memeRendu(a: PartiesRendues, b: PartiesRendues): boolean {
  return (["subject", "html", "text"] as const).every((k) => normaliser(a[k]) === normaliser(b[k]));
}

/**
 * Le gabarit sait-il se passer du prénom ? Vrai seulement si le rendu avec le prénom témoin, une
 * fois retiré « Bonjour <témoin> », est le rendu sans prénom : ni « Bonjour , », ni espace double,
 * ni prénom employé ailleurs que dans la salutation. Tout écart vaut non.
 */
export function seuleLaSalutationChange(avec: PartiesRendues, sans: PartiesRendues): boolean {
  const retirer = (t: string) =>
    normaliser(t).replace(new RegExp(`(Bonjour|Hello) ${PRENOM_TEMOIN}`, "g"), "$1");
  return (["subject", "html", "text"] as const).every(
    (k) => retirer(avec[k]) === normaliser(sans[k]),
  );
}
