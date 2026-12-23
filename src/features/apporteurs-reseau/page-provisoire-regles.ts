/**
 * Page provisoire à la contresignature — règles PURES (conception « page provisoire », PR 1).
 *
 * Module sans import serveur, sans base, sans horloge : l'heure vient de l'appelant. Aucun écran, aucun appel,
 * aucun changement de comportement tant qu'un lot suivant ne l'importe pas.
 *
 * Décisions de Will reprises (D1 à D19, toutes acceptées) :
 *  · D1  l'avatar est permis pour la provisoire SEULEMENT ; `PHOTO_OBLIGATOIRE_POUR_PUBLIER` (page-equipe-regles.ts)
 *        reste vrai pour la page définitive ;
 *  · D3  département par défaut, ville seulement si la personne la choisit ;
 *  · D5  remplacée : la page générique est indexée, au plan du site, citée par `llms` et annoncée à IndexNow et Bing
 *        (coupe-circuit `equipe.pages_generiques_retirees`) ;
 *  · D6  aucun mot « provisoire » sur le site ;
 *
 * Décisions de Will du 21/12/2026 (elles remplacent D3 pour le lieu, D8 et D19) :
 *  · la page générique est mise en ligne dès la contresignature, SANS accord préalable (intérêt légitime) ;
 *  · le lieu est le département seul, déduit côté serveur de l'adresse professionnelle du dossier quand aucun accord
 *    n'existe ; jamais la ville, l'adresse ni le code postal ;
 *  · plus de disparition après 90 jours : la page reste jusqu'à la page finale ou la fin du contrat ;
 *  · un refus ou un retrait EXPLICITE l'emporte toujours (page retirée, refus de page, accord retiré).
 */
import {
  duDepartement,
  localiserDansDepartement,
  NOMS_DEPARTEMENTS,
  nomDepartementSansArticle,
} from "@/lib/equipe/departements";
import { PHOTO_OBLIGATOIRE_POUR_PUBLIER } from "./page-equipe-regles";

/** D1 : l'avatar suffit pour la provisoire. Constante SÉPARÉE : la définitive garde la photo réelle validée. */
export const AVATAR_AUTORISE_EN_PROVISOIRE = true;

/** Rappel de la garde de la page définitive : tant qu'elle est vraie, la photo réelle validée reste exigée pour publier. */
export function photoExigeePourPublier(): boolean {
  return PHOTO_OBLIGATOIRE_POUR_PUBLIER;
}

/** `TeamMember.status` d'une fiche créée à la contresignature (chaîne : aucune migration). */
export const STATUT_PROVISOIRE = "provisoire";

/**
 * Statuts de parcours pendant lesquels la page provisoire reste visible : le questionnaire de « Ma page » réécrit
 * `status`, la provisoire ne doit pas disparaître pour autant (conception § 2.1).
 */
export const STATUTS_PARCOURS_PROVISOIRE: ReadonlySet<string> = new Set([
  STATUT_PROVISOIRE,
  "en_apercu",
  "en_preparation",
  "a_valider",
  // Renvoi en brouillon par la console : la page générique reste en ligne (`provisoireEnLigneAt` reste exigé).
  "brouillon",
]);

/** Version du texte de l'accord (figé : on ajoute une version, on ne modifie jamais). */
export const VERSION_ACCORD_PROVISOIRE = "team-publication-provisoire-v1";

/** `TeamMember.consentSource` d'une page créée à la contresignature, sans accord : la vraie source, jamais un accord. */
export const SOURCE_CONTRE_SIGNATURE = "contrat_contresigne";

/** `TeamMember.consentSource` d'une page créée avec l'accord facultatif donné dans l'espace (historique). */
export const SOURCE_ACCORD_SIGNATURE = "provisoire_signature";

/**
 * Première lettre du prénom en majuscule quand la saisie est toute en minuscules ou toute en majuscules
 * (« pierre » → « Pierre », « JEAN-MARC » → « Jean-Marc ») ; une saisie déjà mixte n'est pas touchée.
 */
export function prenomAvecMajuscule(prenom: string): string {
  const p = prenom.trim();
  if (p !== p.toLowerCase() && p !== p.toUpperCase()) return p;
  return p
    .toLowerCase()
    .replace(/(^|[\s'’-])(\p{L})/gu, (_m, sep: string, c: string) => `${sep}${c.toUpperCase()}`);
}

/** Intitulé public de la page générique (jamais le mot « apporteur »). */
export const ROLE_PROVISOIRE = "Collaborateur d'Axion-IA.com";

/** Version du gabarit de texte de la page (`TeamMember.provisoireGabarit`). */
export const GABARIT_PROVISOIRE = "provisoire-v1";

/* ───────────────────────── Création ───────────────────────── */

export interface AccordProvisoire {
  accordAt: Date | null;
  retireAt: Date | null;
  /** Département choisi à la signature (code). */
  departementCode: string | null;
}

export interface DossierPourProvisoire {
  /** `ApporteurReseauStatut` : seul `signe` ouvre droit à la page. */
  statut: string;
  /** Le contrat porte la contresignature de la Société (`signeParSocieteAt` posé). */
  contresigne: boolean;
  /** Dossier neutralisé (données personnelles vidées). */
  dossierEfface: boolean;
  /** Département déduit côté serveur de l'adresse professionnelle (code), sinon `null`. */
  departementDeduit: string | null;
  /** Préavis ou résiliation ouverts. */
  preavisOuvert: boolean;
  /** Une fiche équipe existe déjà pour cette personne (provisoire ou non). */
  ficheExistante: boolean;
  accord: AccordProvisoire | null;
  /** Interrupteur `equipe.page_provisoire`. */
  interrupteurAllume: boolean;
}

export type MotifNonCreation =
  | "interrupteur_eteint"
  | "contrat_non_signe"
  | "dossier_efface"
  | "preavis_ouvert"
  | "fiche_existante"
  | "accord_retire"
  | "sans_departement";

/** La fiche provisoire peut-elle être créée ? Le motif est fermé : il sert au journal, jamais à l'affichage. */
export function peutCreerProvisoire(
  d: DossierPourProvisoire,
): { ok: true } | { ok: false; motif: MotifNonCreation } {
  if (!d.interrupteurAllume) return { ok: false, motif: "interrupteur_eteint" };
  if (d.statut !== "signe" || !d.contresigne) return { ok: false, motif: "contrat_non_signe" };
  if (d.dossierEfface) return { ok: false, motif: "dossier_efface" };
  if (d.preavisOuvert) return { ok: false, motif: "preavis_ouvert" };
  if (d.ficheExistante) return { ok: false, motif: "fiche_existante" };
  // Pas d'accord n'est PAS un retrait : seul un retrait EXPLICITE (accord retiré) bloque.
  if (d.accord?.retireAt) return { ok: false, motif: "accord_retire" };
  const dep = d.accord?.departementCode || d.departementDeduit;
  if (!dep || !/^(?:\d{2,3}|2[AB])$/.test(dep)) return { ok: false, motif: "sans_departement" };
  return { ok: true };
}

/* ───────────────────────── Visibilité ───────────────────────── */

export interface FichePourEtatPublic {
  status: string;
  provisoireEnLigneAt: Date | null;
  erasureRequestedAt: Date | null;
}

export type EtatPublic = "publie" | "provisoire" | "invisible";

/**
 * Ce que le public voit. La visibilité et l'avancement du parcours sont deux informations distinctes (§ 2.2) :
 *  · `publie` : `status = "publie"` (inchangé) ;
 *  · `provisoire` : mise en ligne posée, statut de parcours, aucun effacement demandé, dossier signé, accord non retiré
 *    (l'absence d'accord n'est pas un retrait), pas de préavis ouvert ; aucune limite de durée ;
 *  · sinon `invisible` (404, comme aujourd'hui).
 */
/**
 * Démission NOTIFIÉE (initiative `apporteur`, pas encore exécutée) : la page provisoire est masquée tout de suite,
 * même si le retrait immédiat a échoué (D9). Une résiliation par la SOCIÉTÉ avec préavis, elle, garde la page
 * jusqu'à la prise d'effet (décision D9) : seule `resilieAt` la masque alors.
 */
export function demissionNotifiee(
  r: { initiative: string; executeeAt: Date | null } | null | undefined,
): boolean {
  return r != null && r.initiative === "apporteur" && r.executeeAt === null;
}

export function etatPublic(
  fiche: FichePourEtatPublic,
  contexte: {
    dossierSigne: boolean;
    maintenant: Date;
    /** Retrait de l'accord à la page provisoire : retrait immédiat de la provisoire (D9). */
    accordRetireAt?: Date | null;
    /** Préavis ouvert (démission) : retrait immédiat de la provisoire (D9). */
    preavisOuvert?: boolean;
    /** Refus actif de la personne (« Je ne souhaite pas de page ») : 404, hors carte (CARTE-2B, 2). */
    refusActif?: boolean;
    /** Dossier d'essai : jamais de page ni de point (CARTE-2B, C). */
    dossierEssai?: boolean;
  },
): EtatPublic {
  if (fiche.status === "publie") return "publie";
  if (!fiche.provisoireEnLigneAt) return "invisible";
  if (!STATUTS_PARCOURS_PROVISOIRE.has(fiche.status)) return "invisible";
  if (fiche.erasureRequestedAt) return "invisible";
  if (!contexte.dossierSigne) return "invisible";
  if (contexte.accordRetireAt || contexte.preavisOuvert) return "invisible";
  if (contexte.refusActif || contexte.dossierEssai) return "invisible";
  return "provisoire";
}

/* ───────────────────────── Gabarit de texte ───────────────────────── */

export interface LieuProvisoire {
  prenom: string;
  ville: string | null;
  codeDepartement: string;
  /** Vrai seulement si la personne a choisi sa ville (D3). */
  afficherVille: boolean;
}

export interface ContexteLocalProvisoire {
  /** Date de la contresignature. */
  signeAt: Date;
  /** Adresse de la page du département, si elle existe et est indexée. */
  urlDepartement?: string | null;
  /** Prénoms des collaborateurs proches publiés (jamais de nom de famille). */
  collaborateursProches?: readonly string[];
}

export interface BlocProvisoire {
  id: "arrivee" | "departement" | "proches";
  texte: string;
  lien?: string;
}

export interface GabaritProvisoire {
  gabarit: typeof GABARIT_PROVISOIRE;
  lieuAffiche: string;
  titre: string;
  h1: string;
  /** Ligne sous le titre : la même pour tout le monde, jamais un intitulé de poste propre à la personne. */
  role: typeof ROLE_PROVISOIRE;

  description: string;
  robots: "noindex, follow";
  blocs: BlocProvisoire[];
}

const MOIS = Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

/** « décembre 2026 ». */
export function moisEtAnnee(d: Date): string {
  return MOIS.format(d);
}

/** Le lieu montré : la ville seulement si choisie ET connue, sinon le département ; rien si aucun des deux. */
export function lieuAffiche(l: LieuProvisoire): string | null {
  const dep = nomDepartementSansArticle(l.codeDepartement);
  const ville = l.ville?.trim() ?? "";
  if (l.afficherVille && ville) return dep ? `${ville} (${dep})` : ville;
  return dep ?? null;
}

/**
 * Le lieu précédé de sa préposition : « à Annecy (Haute-Savoie) » avec la ville, « dans le Rhône », « à Paris »
 * avec le département seul (jamais « à Rhône », recette 3823 D5) ; `null` si aucun lieu n'est connu.
 */
export function lieuAvecPreposition(l: LieuProvisoire): string | null {
  const endroit = lieuAffiche(l);
  if (!endroit) return null;
  const ville = l.ville?.trim() ?? "";
  if (l.afficherVille && ville) return `à ${endroit}`;
  return localiserDansDepartement(l.codeDepartement) ?? `à ${endroit}`;
}

/**
 * Textes de la page provisoire. Seulement des FAITS tirés des données réelles (date d'arrivée, lien vers la page du
 * département, collaborateurs proches) : aucune phrase inventée sur la personne, aucun mot « provisoire » (D6),
 * aucun vocabulaire d'indépendance (`garde-independance`).
 */
export function gabaritProvisoire(
  lieu: LieuProvisoire,
  contexte: ContexteLocalProvisoire,
): GabaritProvisoire {
  const prenom = lieu.prenom.trim();
  const endroit = lieuAffiche(lieu);
  const ou = lieuAvecPreposition(lieu);
  const arrivee = moisEtAnnee(contexte.signeAt);
  const titre = ou ? `${prenom}, ${ou} · Axion-IA.com` : `${prenom} · Axion-IA.com`;
  const blocs: BlocProvisoire[] = [
    { id: "arrivee", texte: `Dans l'équipe Axion-IA.com depuis ${arrivee}.` },
  ];
  if (contexte.urlDepartement) {
    const dep = duDepartement(lieu.codeDepartement);
    blocs.push({
      id: "departement",
      texte: dep
        ? `Les pages d'Axion-IA.com du département ${dep}.`
        : "Les pages d'Axion-IA.com de ce département.",
      lien: contexte.urlDepartement,
    });
  }
  const proches = (contexte.collaborateursProches ?? []).map((p) => p.trim()).filter(Boolean);
  if (proches.length > 0) {
    blocs.push({ id: "proches", texte: `Aussi près de chez vous : ${proches.join(", ")}.` });
  }
  return {
    gabarit: GABARIT_PROVISOIRE,
    lieuAffiche: endroit ?? "",
    titre,
    h1: ou ? `${prenom}, ${ou}` : prenom,
    role: ROLE_PROVISOIRE,
    description: ou
      ? `${prenom}, ${ou}, a rejoint Axion-IA.com en ${arrivee}. Écrivez à ${prenom} depuis cette page : l'équipe Axion-IA.com vous répond.`
      : `${prenom} a rejoint Axion-IA.com en ${arrivee}. Écrivez à ${prenom} depuis cette page : l'équipe Axion-IA.com vous répond.`,
    robots: "noindex, follow",
    blocs,
  };
}

/** Départements proposés à la signature (code et nom sans article), dans l'ordre des codes. */
export function departementsProposes(): Array<{ code: string; nom: string }> {
  return Object.keys(NOMS_DEPARTEMENTS)
    .sort()
    .map((code) => ({ code, nom: nomDepartementSansArticle(code) ?? code }));
}
