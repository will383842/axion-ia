// Tous les textes de la page Backlinks. La copie envoie des CODES, le site possède les phrases.

import type { PossibleBacklinks, SiteBacklinks } from "@/server/backlinks/schema";
import type { Genre } from "./contenus";
import type { CaseSite, FiltreContenu, PublicVise } from "./filtrer";

export const GESTES: Readonly<Record<string, string>> = {
  "confirmer-adresse": "Confirmer l'adresse e-mail",
  "completer-fiche": "Compléter la fiche",
  "valider-fiche": "Valider la fiche",
  "verifier-fiche": "Vérifier que la fiche est en ligne",
  "publier-fiche": "Publier la fiche",
  "corriger-fiche": "Corriger la fiche",
  "publier-contenu": "Publier un nouveau contenu",
  "lire-reponse": "Lire la réponse du site",
  repondre: "Répondre au site",
  relancer: "Relancer le site",
  "se-connecter": "Se reconnecter au compte",
  decider: "Décider si on garde ce site",
  "attendre-reponse": "Attendre la réponse du site",
  "attendre-publication": "Attendre la mise en ligne",
};

export const REPONSES: Readonly<Record<string, string>> = {
  "inscription-recue": "Inscription bien reçue",
  "compte-cree": "Compte créé",
  "confirmation-demandee": "Une confirmation est demandée",
  "informations-demandees": "Des informations sont demandées",
  "fiche-validee": "Fiche acceptée",
  "en-ligne": "Fiche annoncée en ligne",
  refus: "Demande refusée",
  "paiement-demande": "Un paiement est demandé",
  "message-recu": "Message reçu",
};

// `Object.hasOwn` : un code comme « constructor » ne doit rien tirer du prototype.
const phrase = (table: Readonly<Record<string, string>>, code: string, neutre: string): string =>
  Object.hasOwn(table, code) ? (table[code] as string) : neutre;

export const phraseGeste = (code: string): string => phrase(GESTES, code, "À regarder");
export const phraseReponse = (code: string): string => phrase(REPONSES, code, "Message reçu");

/** 0 et 1 au singulier. */
export const accorder = (n: number, un: string, plusieurs: string): string =>
  n > 1 ? plusieurs : un;

/** Les nombres non nuls seulement. */
export function ditNombres(nb: SiteBacklinks["nb"]): string {
  const morceaux = [
    nb.publies > 0 ? `${nb.publies} ${accorder(nb.publies, "publié", "publiés")}` : null,
    nb.programmes > 0
      ? `${nb.programmes} ${accorder(nb.programmes, "programmé", "programmés")}`
      : null,
    nb.attente > 0 ? `${nb.attente} en attente` : null,
  ].filter((m): m is string => m !== null);
  return morceaux.length > 0 ? morceaux.join(" · ") : "Rien de publié";
}

/** Accorde une alerte qui commence par un nombre et écrit ses pluriels « (s) ». */
export function accorderAlerte(texte: string): string {
  const debut = /^\d+/.exec(texte);
  if (!debut) return texte;
  const plusieurs = Number(debut[0]) > 1;
  const accorde = texte.replaceAll("(s)", plusieurs ? "s" : "");
  return plusieurs ? accorde : accorde.replace(/qu(['’])ils sont sortis/g, "qu$1il est sorti");
}

export const LIBELLE_PUBLIC: Record<PublicVise, string> = {
  tous: "Tous",
  apporteurs: "Apporteurs",
  marque: "Axion-IA.com",
  dirigeant: "Williams Jullin",
};

export const LIBELLE_CONTENU: Record<FiltreContenu, string> = {
  tous: "Tous",
  articles: "Articles possibles",
  produits: "Produits possibles",
  "a-mettre": "Possible, rien mis",
};

export const LIBELLE_GENRE: Record<Genre, string> = {
  articles: "Articles",
  produits: "Produits",
};

export const PASTILLE_POSSIBLE: Record<
  PossibleBacklinks,
  {
    tone: "success" | "warning" | "neutral" | "outline";
    forme: "rond" | "carre" | "cercle";
    libelle: string;
  }
> = {
  oui: { tone: "success", forme: "rond", libelle: "Possible" },
  payant: { tone: "warning", forme: "carre", libelle: "Payant" },
  non: { tone: "neutral", forme: "cercle", libelle: "Pas possible" },
  "a-verifier": { tone: "outline", forme: "cercle", libelle: "À vérifier" },
};

/** « 3 en ligne · 2 programmés », ou « Aucun pour l'instant ». */
export function ditContenus(enLigne: number, programmes: number): string {
  const morceaux = [
    enLigne > 0 ? `${enLigne} en ligne` : null,
    programmes > 0 ? `${programmes} ${accorder(programmes, "programmé", "programmés")}` : null,
  ].filter((m): m is string => m !== null);
  return morceaux.length > 0 ? morceaux.join(" · ") : "Aucun pour l'instant";
}

/** État d'UN site. */
export const LIBELLE_CASE: Record<CaseSite, string> = {
  fait: "Fait",
  "en-cours": "En cours",
  "a-refaire": "À refaire",
  idee: "Idée",
  "mis-de-cote": "Mis de côté",
};

/** Le mot d'une case accordé à son nombre (tuile, titre de liste). */
export function motCase(c: CaseSite, n: number): string {
  if (c === "fait") return accorder(n, "Fait", "Faits");
  if (c === "idee") return accorder(n, "Idée", "Idées");
  return LIBELLE_CASE[c];
}

export const PASTILLE_CASE = {
  "a-refaire": { tone: "destructive", forme: "triangle" },
  "en-cours": { tone: "warning", forme: "carre" },
  fait: { tone: "success", forme: "rond" },
  idee: { tone: "neutral", forme: "cercle" },
  "mis-de-cote": { tone: "outline", forme: "cercle" },
} as const;

export const PASTILLE_ALERTE = {
  1: { tone: "destructive", forme: "triangle", libelle: "Urgent" },
  2: { tone: "warning", forme: "carre", libelle: "À voir" },
  3: { tone: "neutral", forme: "cercle", libelle: "Note" },
} as const;
