// DOCUMENTS REMIS à l'apporteur (2026-11-25) : le registre UNIQUE de ce qu'il doit pouvoir
// retrouver — titre, phrase simple, chemin, condition d'affichage.
//
// Le guide de démarrage, la fiche des commissions et le livret (PDF) sont servis par des routes
// contrôlées de l'espace de l'apporteur, ouvertes par son lien personnel avant comme après la
// signature (dossier modifiable, à vérifier ou signé).
//
// Lu par la page « Mes documents » de son espace
// (`/apporteur/dossier/<apporteurId>/<jeton>/documents`) ; module PUR (ni base, ni disque, ni
// `server-only`), pour que les e-mails puissent le réutiliser plus tard.
//
//   · ce fichier ne contrôle AUCUN accès : il dit seulement quoi lister. Le lien personnel est
//     vérifié par `lireDossierParLien`, et chaque adresse listée refait son propre contrôle ;
//   · aucun montant, aucun pourcentage : les chiffres vivent dans les documents eux-mêmes ;
//   · le livret d'accueil n'est listé que si son fichier existe (`private/apporteurs/`) : c'est
//     l'appelant, côté serveur, qui le constate (`lireLivret() !== null`) et le dit par
//     `livretDisponible`.

import { dateEffetAvenant } from "./regle-attribution";
import { numeroDeVersionCible } from "./avenant/noms-pieces";
import { jourEnLettres, jourParisDe } from "./challenge-regles";

/** Ce qu'il faut savoir du dossier pour décider des lignes à montrer. */
export interface ContexteDocuments {
  /** Adresse de l'espace personnel, sans barre finale : `/apporteur/dossier/<id>/<jeton>`. */
  readonly espace: string;
  /** Le contrat est signé : la charte et les outils sont ouverts (art. 22 bis). */
  readonly sousContrat: boolean;
  /** Le PDF du contrat signé des deux parties existe et peut être téléchargé. */
  readonly contratSigneDisponible: boolean;
  /** Le fichier du livret d'accueil existe et est lisible (constaté côté serveur). */
  readonly livretDisponible: boolean;
  /**
   * Version du contrat signé d'origine, quand un avenant l'a remplacée. La ligne du contrat
   * signé reste listée et dit alors « contrat signé, version <x> ».
   */
  readonly versionSignee?: string | null;
}

export type CleDocument =
  "contrat" | "guide" | "fiche-commissions" | "livret" | "charte" | "outils";

export interface DocumentRemis {
  readonly cle: CleDocument;
  readonly titre: string;
  /** Une phrase simple : à quoi sert ce document. */
  readonly description: string;
  /** Texte du lien. */
  readonly action: string;
  /** Texte du second lien, quand le document s'enregistre aussi (PDF A4). */
  readonly actionTelechargement?: string;
  /** Adresse du document, relative au site. */
  readonly chemin: (espace: string) => string;
  /** Adresse d'enregistrement du document, relative au site. */
  readonly telechargement?: (espace: string) => string;
  /** Faut-il montrer la ligne à cet apporteur ? */
  readonly visible: (c: ContexteDocuments) => boolean;
  /** Fichier ou page à imprimer : s'ouvre dans un nouvel onglet, l'espace reste ouvert. */
  readonly nouvelOnglet: boolean;
}

/** Adresses des documents remis : des routes de l'espace personnel, jamais un fichier public. */
export const CHEMIN_FICHE_COMMISSIONS = (espace: string): string => `${espace}/fiche-commissions`;
export const CHEMIN_LIVRET = (espace: string): string => `${espace}/livret`;

export const DOCUMENTS_REMIS: readonly DocumentRemis[] = [
  {
    cle: "contrat",
    titre: "Mon contrat signé",
    description: "Votre contrat d'apporteur d'affaires, signé par vous et par Axion-IA.com.",
    action: "Télécharger mon contrat (PDF)",
    chemin: (espace) => `${espace}/contrat?dl=1`,
    visible: (c) => c.sousContrat && c.contratSigneDisponible,
    nouvelOnglet: true,
  },
  {
    cle: "guide",
    titre: "Votre guide de démarrage",
    description:
      "Ce guide vous est remis avec votre contrat : une idée par page, vous piochez ce qui vous plaît, à votre rythme.",
    action: "Ouvrir le guide (PDF)",
    actionTelechargement: "Télécharger le guide (PDF A4)",
    chemin: (espace) => `${espace}/guide`,
    telechargement: (espace) => `${espace}/guide?dl=1`,
    visible: () => true,
    nouvelOnglet: true,
  },
  {
    cle: "fiche-commissions",
    titre: "La fiche des commissions",
    description: "Comment vos commissions sont calculées et versées, expliqué simplement.",
    action: "Ouvrir la fiche (PDF)",
    chemin: CHEMIN_FICHE_COMMISSIONS,
    visible: () => true,
    nouvelOnglet: true,
  },
  {
    cle: "livret",
    titre: "Le livret d'accueil",
    description: "Le guide pour bien démarrer dans le réseau, étape par étape.",
    action: "Ouvrir le livret (PDF)",
    chemin: CHEMIN_LIVRET,
    visible: (c) => c.livretDisponible,
    nouvelOnglet: true,
  },
  {
    cle: "charte",
    titre: "La charte de marque",
    description: "Les règles à suivre quand vous parlez d'Axion-IA.com.",
    action: "Ouvrir la charte",
    chemin: (espace) => `${espace}/charte`,
    visible: (c) => c.sousContrat,
    nouvelOnglet: true,
  },
  {
    cle: "outils",
    titre: "Mes outils de communication",
    description: "Bannière, visuels, textes et logo, prêts à l'emploi.",
    action: "Ouvrir mes outils",
    chemin: (espace) => `${espace}/outils`,
    visible: (c) => c.sousContrat,
    nouvelOnglet: false,
  },
];

/** Une ligne prête à afficher. */
export interface DocumentAffiche {
  readonly cle: CleDocument;
  readonly titre: string;
  readonly description: string;
  readonly action: string;
  readonly actionTelechargement?: string;
  readonly href: string;
  readonly telechargement?: string;
  readonly nouvelOnglet: boolean;
}

/** La phrase du contrat signé d'origine, version citée quand un avenant l'a remplacée. */
export function descriptionContratSigne(versionSignee?: string | null): string {
  const base = "Votre contrat d'apporteur d'affaires, signé par vous et par Axion-IA.com.";
  const version = versionSignee?.trim();
  return version ? `${base} Contrat signé, version ${version}.` : base;
}

/** Les documents à montrer à CET apporteur, dans l'ordre du registre. */
export function documentsRemis(c: ContexteDocuments): DocumentAffiche[] {
  return DOCUMENTS_REMIS.filter((d) => d.visible(c)).map((d) => ({
    cle: d.cle,
    titre: d.titre,
    description: d.cle === "contrat" ? descriptionContratSigne(c.versionSignee) : d.description,
    action: d.action,
    href: d.chemin(c.espace),
    ...(d.telechargement && d.actionTelechargement
      ? {
          actionTelechargement: d.actionTelechargement,
          telechargement: d.telechargement(c.espace),
        }
      : {}),
    nouvelOnglet: d.nouvelOnglet,
  }));
}

/** Textes de la page « Mes documents ». */
export const DOCUMENTS_TITRE = "Mes documents";
export const DOCUMENTS_INTRO =
  "Tous les documents que nous vous avons remis, réunis au même endroit.";
/** Dossier pas encore signé : ce qui viendra s'ajouter. */
export const DOCUMENTS_NON_SIGNE =
  "Votre contrat signé, la charte de marque et vos outils de communication s'ajouteront ici dès que votre contrat sera signé.";

/** Ce que voit qui ouvre la page sans lien personnel valide : aucun document. */
export const DOCUMENTS_RESERVES = {
  titre: "Vos documents sont dans votre espace",
  texte: "Ouvrez cette page depuis votre lien personnel pour retrouver vos documents.",
} as const;

// ── Avenant 2.8 ─────────────────────────────────────────────────────────

/** La ligne d'avenant lue en base, réduite aux colonnes dont la page a besoin. */
export interface VueAvenant28 {
  readonly statut: string;
  readonly accepteAt: Date | null;
  readonly enregistreAt: Date | null;
  readonly versionDepart: string;
  readonly versionCible: string;
  readonly preuve: unknown;
}

/** Date d'acceptation et empreinte courte du texte rempli, telles qu'affichées. */
export interface PreuveAvenantAffichee {
  /** Jour de l'acceptation, à l'heure de Paris. */
  readonly date: Date;
  /** Les 12 premiers caractères de l'empreinte, suivis de « … ». */
  readonly empreinteTexteRempli: string;
}

export interface Avenant28Affiche {
  readonly statut: "propose" | "accepte" | "enregistre";
  readonly titre: string;
  readonly description: string;
  /** Texte du lien ; `null` quand le PDF n'est pas disponible. */
  readonly action: string | null;
  /** Page d'acceptation (proposé) ou PDF (accepté, enregistré). */
  readonly href: string | null;
  readonly nouvelOnglet: boolean;
  readonly preuve: PreuveAvenantAffichee | null;
  /** Contrat 2.8 en vigueur à partir de la date d'effet (avenant enregistré). */
  readonly contratEnVigueur: { readonly date: Date; readonly version: string } | null;
}

/** L'encart d'un avenant encore à accepter. */
export const AVENANT_ATTENTE = {
  titre: "Un avenant vous attend",
  description:
    "Une mise à jour de votre contrat vous est proposée. Vous pouvez l'accepter, ou garder votre version actuelle : cela n'a aucune conséquence.",
  /** Avenant n° 4 : la conséquence d'un refus se lit sur la page (article 8.3). */
  descriptionQuatre:
    "Une mise à jour de votre contrat vous est proposée. Vous pouvez l'accepter, ou garder votre version actuelle : ce n'est pas une faute.",
  action: "Lire et accepter l'avenant",
} as const;

/** Page d'acceptation de l'avenant, dans l'espace personnel. */
export const CHEMIN_AVENANT = (espace: string): string => `${espace}/avenant`;

/** Les 12 premiers caractères hexadécimaux d'une empreinte, suivis de « … ». */
export function empreinteCourte(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const propre = valeur.trim().toLowerCase();
  if (!/^[0-9a-f]{12}/.test(propre)) return null;
  return `${propre.slice(0, 12)}…`;
}

/**
 * La preuve d'acceptation telle que la page la montre : le jour de l'acceptation et
 * l'empreinte courte du texte rempli. Aucune autre donnée (ni IP, ni navigateur, ni nom).
 */
export function preuveAvenant(
  preuve: unknown,
  accepteAt: Date | null,
): PreuveAvenantAffichee | null {
  if (typeof preuve !== "object" || preuve === null || Array.isArray(preuve)) return null;
  const p = preuve as Record<string, unknown>;
  const lue = accepteAt instanceof Date && Number.isFinite(accepteAt.getTime()) ? accepteAt : null;
  const date = lue ?? dateIso(p["accepteAt"]);
  const empreinte = empreinteCourte(p["texteRempliSha256"]);
  if (!date || !empreinte) return null;
  return { date, empreinteTexteRempli: empreinte };
}

function dateIso(valeur: unknown): Date | null {
  if (typeof valeur !== "string") return null;
  const d = new Date(valeur);
  return Number.isFinite(d.getTime()) ? d : null;
}

/**
 * Ce que « Mes documents » montre de l'avenant : rien pour `decline`/`retire`, l'encart
 * d'attente pour `propose`, et la ligne avec preuve (et date d'effet quand il est enregistré)
 * pour `accepte`/`enregistre`.
 */
export function avenant28Affiche(
  avenant: VueAvenant28,
  e: { readonly espace: string; readonly lienPdf: string | null },
): Avenant28Affiche | null {
  if (avenant.statut === "propose") {
    return {
      statut: "propose",
      titre: AVENANT_ATTENTE.titre,
      description:
        avenant.versionCible === "2.13"
          ? AVENANT_ATTENTE.descriptionQuatre
          : AVENANT_ATTENTE.description,
      action: AVENANT_ATTENTE.action,
      href: CHEMIN_AVENANT(e.espace),
      nouvelOnglet: false,
      preuve: null,
      contratEnVigueur: null,
    };
  }
  if (avenant.statut !== "accepte" && avenant.statut !== "enregistre") return null;
  if (!avenant.accepteAt || !Number.isFinite(avenant.accepteAt.getTime())) return null;

  const effet = avenant.statut === "enregistre" ? dateEffetAvenant(avenant) : null;
  return {
    statut: avenant.statut,
    titre: `Avenant 2.8 (accepté le ${jourEnLettres(jourParisDe(avenant.accepteAt), true)})`,
    description: "La version 2.8 de votre contrat, avec la preuve de votre acceptation.",
    action: e.lienPdf ? "Ouvrir l'avenant (PDF)" : null,
    href: e.lienPdf,
    nouvelOnglet: true,
    preuve: preuveAvenant(avenant.preuve, avenant.accepteAt),
    contratEnVigueur: effet ? { date: effet, version: avenant.versionCible } : null,
  };
}

/**
 * Contrat 2.11 allumé : ce que « Mes documents » montre d'UNE ligne d'avenant, quel que soit son numéro. L'avenant
 * n° 1 (2.8) garde exactement `avenant28Affiche` ; les n° 2, 3 et 4 ont leurs propres titres (jamais « 2.8 »).
 * Version inconnue : erreur.
 */
export function avenantAffiche(
  avenant: VueAvenant28,
  e: { readonly espace: string; readonly lienPdf: string | null },
): Avenant28Affiche | null {
  const vue = avenant28Affiche(avenant, e);
  if (vue === null || vue.statut === "propose") return vue;
  const numero = numeroDeVersionCible(avenant.versionCible);
  if (numero === 1) return vue;
  return {
    ...vue,
    titre: `Avenant n° ${numero}, version ${avenant.versionCible} (accepté le ${jourEnLettres(jourParisDe(avenant.accepteAt as Date), true)})`,
    description: `La version ${avenant.versionCible} de votre contrat, avec la preuve de votre acceptation.`,
  };
}
