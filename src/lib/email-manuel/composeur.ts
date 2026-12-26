/**
 * Règles PURES du composeur d'e-mails écrits à la main : aucune importation d'exécution,
 * utilisable par le navigateur (composeur) comme par le serveur.
 */

/** La clé tirée à l'ouverture du composeur : un double clic retrouve la même ligne. */
export const FORME_CLE_IDEMPOTENCE = /^[A-Za-z0-9_-]{16,64}$/;

/** Bornes des colonnes (`emails_manuels`). */
export const OBJET_MAX = 200;
export const CORPS_MAX = 20_000;

/** Phrase de blocage : une personne opposée ne reçoit JAMAIS d'e-mail écrit à la main (règle QD2). */
export const MESSAGE_PERSONNE_OPPOSEE =
  "Cette personne s'est opposée à nos messages. Aucun e-mail ne peut lui être envoyé.";

/** Nettoie un objet saisi : une seule ligne, sans retour chariot, espaces compactés. */
export function nettoyerObjet(brut: string): string {
  return brut
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const SALUTATION = /^(bonjour|bonsoir|hello|salut)\b[^\n]{0,120},$/i;

/** Le corps ne porte-t-il rien d'autre qu'une salutation ? Alors il est « sans texte ». */
export function corpsSansTexte(corps: string): boolean {
  const lignes = corps
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");
  if (lignes[0] !== undefined && SALUTATION.test(lignes[0])) lignes.shift();
  return lignes.join("").length < 2;
}

const LIEN_MARKDOWN = /\[[^\]]+\]\(([^)]+)\)/g;
const ADRESSE_AVEC_PREFIXE = /(?:https?:\/\/|www\.)[^\s<>()[\]"']+/gi;
/** Domaine écrit seul : les messageries en font aussi un lien. */
const DOMAINE_NU =
  /(?<![@\w.-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:fr|com|org|net|io|eu|be|ch|ai|co|info|biz|app|dev|me|ly)(?![\w@-])(?:\/[^\s<>()[\]"']*)?/gi;
/** Le nom de la marque, seul et sans chemin, n'est pas compté comme une adresse web. */
const MARQUE = "axion-ia.com";

/**
 * Les adresses web DISTINCTES d'un texte saisi : liens « [libellé](adresse) » et adresses écrites en
 * clair. `compterLaMarque` : compter aussi « Axion-IA.com » écrit seul.
 */
export function adressesWeb(texte: string, compterLaMarque = false): ReadonlyArray<string> {
  const trouvees = new Set<string>();
  const ajouter = (brute: string) => {
    const a = brute
      .trim()
      .replace(/[.,;:!?…]+$/, "")
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .replace(/\/+$/, "")
      .toLowerCase();
    if (a !== "" && (compterLaMarque || a !== MARQUE)) trouvees.add(a);
  };
  let reste = texte.replace(LIEN_MARKDOWN, (_m, href: string) => {
    const a = href.trim();
    // Un lien vers la marque reste un lien : il est compté.
    trouvees.add(
      a
        .replace(/^https?:\/\//i, "")
        .replace(/\/+$/, "")
        .toLowerCase(),
    );
    return " ";
  });
  reste = reste.replace(ADRESSE_AVEC_PREFIXE, (m) => {
    ajouter(m);
    return " ";
  });
  for (const m of reste.matchAll(DOMAINE_NU)) ajouter(m[0]);
  return [...trouvees];
}

/** Une adresse proposée au composeur (jamais plus que nécessaire). */
export interface DestinatairePossible {
  /** Identifiant de l'ADRESSE (`client_contact_adresses.id`) : le choix se fait sur elle. */
  readonly adresseId: string;
  readonly contactId: string | null;
  readonly nom: string;
  readonly email: string;
  readonly salutation: string;
  readonly avertissement: string | null;
  readonly origineInformation: string | null;
  /** Non nul : on ne peut pas lui écrire, et pourquoi. */
  readonly blocage: string | null;
}

/** Personne dont l'effacement est demandé : ni nom ni adresse ne sortent du serveur. */
export interface DestinataireMasque {
  readonly adresseId: string;
  readonly blocage: string;
  readonly contactId?: never;
  readonly nom?: never;
  readonly email?: never;
  readonly salutation?: never;
  readonly avertissement?: never;
  readonly origineInformation?: never;
}

/** Ce que l'ouverture rend au composeur, une entrée par adresse de la fiche. */
export type DestinataireDuComposeur = DestinatairePossible | DestinataireMasque;

export type EtatBrouillon = "brouillon" | "en_file" | "envoye" | "echec" | "retenu" | "rebondi";

export const LIBELLE_STATUT_EMAIL: Readonly<Record<EtatBrouillon, string>> = {
  brouillon: "Brouillon",
  en_file: "En cours d'envoi",
  envoye: "Envoyé",
  echec: "Échec",
  retenu: "Retenu (non envoyé)",
  rebondi: "Rebondi",
};
