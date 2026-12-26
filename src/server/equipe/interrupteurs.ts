// Interrupteurs du chantier « pages des collaborateurs » (INT-1).
//
// Clé `equipe.<nom>` dans `SiteSetting`, valeur `{ "actif": true|false, "depuis": "<ISO>" | null }`.
// Sûreté : clé absente, valeur mal formée, erreur de base ou build (stub.invalid) = ÉTEINT.
// Lu par l'app ET par le worker : pas de `server-only`, pas de `next/*`.
// Deux voies d'écriture : la commande `cli/interrupteur.ts` (pilote) et l'écran « Interrupteurs » de la console
// (`actions/apporteurs/interrupteurs.ts`, super administrateur seul, 52 clés de la liste fermée). Les deux passent
// par `ecrireInterrupteurEquipe`.

import { prisma } from "@/lib/prisma";

export const CLES_EQUIPE = {
  maPageV2: "equipe.ma_page_v2",
  redactionAuto: "equipe.redaction_auto",
  signalementMoteurs: "equipe.signalement_moteurs",
  controleApresPublication: "equipe.controle_apres_publication",
  invitationAuto: "equipe.invitation_auto",
  rappels: "equipe.rappels",
  invitationGroupee: "equipe.invitation_groupee",
  contactPage: "equipe.contact_page",
  informerCollaborateur: "equipe.informer_collaborateur",
  relancesEntreprise: "equipe.relances_entreprise",
  visioRattachee: "equipe.visio_rattachee",
  fenetreDeclarationPage: "equipe.fenetre_declaration_page",
  affectationForcee: "equipe.affectation_forcee",
  logoPhoto: "equipe.logo_photo",
  antiDoublon: "equipe.anti_doublon",
  miniFicheCarte: "equipe.mini_fiche_carte",
  llmsCollaborateurs: "equipe.llms_collaborateurs",
  blocRegions: "equipe.bloc_regions",
  chiffresPage: "equipe.chiffres_page",
  listePourStudio: "equipe.liste_pour_studio",
  etatPostsStudio: "equipe.etat_posts_studio",
  examenPages: "equipe.examen_pages",
  fenetreRappel: "equipe.fenetre_rappel",
  /** F1 : page de Williams refaite (`/fr/equipe/williams`). */
  pageFondateurV2: "equipe.page_fondateur_v2",
  /** F2 : hubs par type (`/fr/equipe/<hub_slug>`). */
  hubsParType: "equipe.hubs_par_type",
  /** F3 : page « Rejoindre l'équipe » (`/fr/devenir-commercial-ia`). */
  pageRejoindre: "equipe.page_rejoindre",
  /** Kit réseaux : la carte « Google (fiche d'Axion-IA.com) » et ses visuels. Éteint par défaut (décision de Will, 09/12). */
  kitGoogleFicheOfficielle: "equipe.kit_google_fiche_officielle",
  /** A0-01 : la photo de l'apporteur est publiée après vérification automatique. Éteint par défaut. */
  photoAuto: "equipe.photo_auto",
  /** « Ma page web » (lot 4) : le chef prépare la page et s'arrête à « prête » ; rien ne se publie sans le clic « Valider et publier » d'Axion-IA.com. Éteint par défaut. */
  preparationAuto: "equipe.preparation_auto",
  /** Analyste local (mots-clés de la ville). Éteint par défaut. */
  analyseLocale: "equipe.analyse_locale",
  /** Anti-doublon actif (réécriture ciblée puis blocage). Éteint par défaut. */
  antiDoublonActif: "equipe.anti_doublon_actif",
  /** Accord v3 (« nos agents IA rédigent »). Éteint par défaut. */
  accordV3: "equipe.accord_v3",
  /** Choix à cliquer dans les questions de rédaction. Éteint par défaut. */
  redactionChoix: "equipe.redaction_choix",
  /** Consigne du rédacteur v3 (`pc-redaction-v3`, Journée IA d'abord) et contrôles de formation. Éteint par défaut. */
  redactionV3: "equipe.redaction_v3",
  /** « Demander une modification » d'une page en ligne. Éteint par défaut. */
  modificationPage: "equipe.modification_page",
  /**
   * L'AFFICHE A4 de la Journée IA dans « Mes supports » (PDF rempli au nom de l'apporteur). Éteint par défaut, à
   * n'allumer qu'une fois les quatre conditions réunies : Le Bras droit IA réel et nom vérifié (INPI), page
   * entreprise livrée, axion-ia.com/appel réel, CGV 47.7 et 47.10 basculées.
   */
  afficheJourneeIaApporteur: "equipe.apporteur_affiche_journee_ia",
  /** Socle page provisoire : case facultative « page provisoire » à la signature. Éteint par défaut. */
  accordProvisoireSignature: "equipe.accord_provisoire_signature",
  /** Socle page provisoire : création de la page provisoire à la contresignature. Éteint par défaut. */
  pageProvisoire: "equipe.page_provisoire",
  /** Socle page provisoire : la page provisoire visible figure sur la carte et les pages de département. Éteint par défaut. */
  provisoireSurCarte: "equipe.provisoire_sur_carte",
  /** Affectation automatique des demandes de page. Sans effet : aucun code ne lit cette clé. Éteint par défaut. */
  affectationAutoPage: "equipe.affectation_auto_page",
  /** Suivi des demandes de page par la personne (geste, choix, note, rappel prévu). Éteint par défaut. */
  suiviDemandePage: "equipe.suivi_demande_page",
  /** Demandes de clients : offre de priorité (« Je prends cette demande » avant une heure limite). Éteint par défaut. */
  gardeDemandes: "equipe.garde_demandes",
  /** Demandes de clients : réception sous le régime « appel » (offre, appel réel). Éteint par défaut. */
  appelReception: "equipe.appel_reception",
  /** Avenant « option d'appel » (`option-appel-v1`) : proposition et acceptation en ligne. Éteint par défaut. */
  avenantAppel: "equipe.avenant_appel",
  /** « Ma page » : droit d'accès du collaborateur sur les demandes de contact (liste, export, demande d'effacement = mise à l'écart). Éteint par défaut. */
  accesDemandesContact: "equipe.acces_demandes_contact",
  /** Mention « Vient de rejoindre Axion-IA.com » (60 jours après la contresignature) sur les cartes et la page. Éteint par défaut. */
  nouvelArrivant: "equipe.nouvel_arrivant",
  /** Console des demandes : écran « À appeler maintenant » (file des clients à appeler). Éteint par défaut. */
  consoleAppels: "equipe.console_appels",
  /** E-mails de suivi des demandes d'appel (rappel avant la fin de l'offre, question, décision). Éteint par défaut. */
  emailsDemandeAppel: "equipe.e_mails_demande_appel",
  /** E-mail à l'apporteur « l'entreprise vous a répondu », à son interrupteur propre. Éteint par défaut. */
  emailReponseClient: "equipe.e_mail_reponse_client",
  /** Fiche locale par département : la recherche (compte désigné, sous plafonds). Éteint par défaut. */
  fichesDepartement: "equipe.fiches_departement",
  /** Fiche locale par département : l'affichage sur les pages. Éteint par défaut. */
  fichesDepartementAffichage: "equipe.fiches_departement_affichage",
  /**
   * COUPE-CIRCUIT : retire les pages génériques de Google (noindex, hors plan du site, hors ItemList). Éteint par
   * défaut : les pages génériques sont indexées. Ne sert qu'à éteindre ; il ne touche pas à la liste visible.
   */
  pagesGeneriquesRetirees: "equipe.pages_generiques_retirees",
} as const;

export type CleEquipe = (typeof CLES_EQUIPE)[keyof typeof CLES_EQUIPE];

/**
 * Registre de l'ALLUMAGE DES PAGES des collaborateurs : les interrupteurs que la commande
 * `cli/interrupteur.ts pages allumer` pose ensemble, dans cet ordre. Rien ne s'allume tout seul :
 * éteints par défaut, seule la commande du pilote (avec `--appliquer`) les écrit ensemble (l'écran de la console
 * les bascule un par un).
 * Les trois derniers (signalement aux moteurs, logo sur les photos, section « Collaborateurs »
 * du `llms.txt`) font partie de l'allumage : sans eux, des pages en ligne ne seraient ni
 * signalées à IndexNow/Bing, ni marquées, ni citées dans `llms.txt`.
 */
export const ALLUMAGE_PAGES_COLLABORATEURS: readonly CleEquipe[] = [
  "equipe.contact_page",
  "equipe.mini_fiche_carte",
  "equipe.bloc_regions",
  "equipe.signalement_moteurs",
  "equipe.logo_photo",
  "equipe.llms_collaborateurs",
];

/**
 * Réglages hors de la liste fermée : même valeur JSON qu'un interrupteur, éteints par défaut,
 * posés par la même commande (option `--reglage`). Ils ne figurent pas dans `CLES_EQUIPE`.
 */
export const REGLAGES_EQUIPE = {
  /** Regard visuel de la photo ; lu seulement si `equipe.examen_pages` est allumé. */
  examenPagesVision: "equipe.examen_pages.vision",
  /** 2e relecture d'écriture par un autre modèle ; lue seulement si `equipe.examen_pages` est allumé. */
  examenPagesRelectureEcriture: "equipe.examen_pages.relecture_ecriture",
  /** A0-01 : regard visuel sur la photo déposée ; lu seulement si `equipe.photo_auto` est allumé. Éteint par défaut. */
  photoAutoVision: "equipe.photo_auto.vision",
} as const;

export type CleReglageEquipe = (typeof REGLAGES_EQUIPE)[keyof typeof REGLAGES_EQUIPE];
type CleLue = CleEquipe | CleReglageEquipe;

/**
 * Prérequis d'allumage : un interrupteur « enfant » n'a d'effet que si son « parent » est allumé (le code ne
 * lit l'enfant qu'à cette condition). Allumer l'enfant parent éteint ne ferait rien et laisserait croire le
 * contraire : l'écran de la console et la commande du pilote refusent. Éteindre n'est jamais refusé.
 * Aucune valeur déjà posée n'est modifiée par cette règle.
 */
export const PREREQUIS_ALLUMAGE: Readonly<
  Partial<Record<CleLue, CleEquipe | readonly CleEquipe[]>>
> = {
  [REGLAGES_EQUIPE.examenPagesVision]: CLES_EQUIPE.examenPages,
  [REGLAGES_EQUIPE.examenPagesRelectureEcriture]: CLES_EQUIPE.examenPages,
  [REGLAGES_EQUIPE.photoAutoVision]: CLES_EQUIPE.photoAuto,
  [CLES_EQUIPE.provisoireSurCarte]: CLES_EQUIPE.pageProvisoire,
};

/**
 * Message de refus si `cle` ne peut pas être allumé parce que son parent est éteint, sinon `null`.
 * Lit l'état du parent à l'instant (cache vidé par l'appelant s'il veut un état frais).
 */
export async function refusPrerequisAllumage(
  cle: CleLue,
  lire: (cles: readonly CleEquipe[]) => Promise<Readonly<Record<CleEquipe, { actif: boolean }>>> = (
    c,
  ) => lireInterrupteursEquipe(c),
): Promise<string | null> {
  const declare = PREREQUIS_ALLUMAGE[cle];
  if (!declare) return null;
  const parents: readonly CleEquipe[] = typeof declare === "string" ? [declare] : declare;
  if (parents.length === 0) return null;
  const etats = await lire(parents);
  const parent = parents.find((p) => !etats[p].actif);
  if (!parent) return null;
  return `Impossible d'allumer ${cle} : ${parent} est éteint. Allumez d'abord ${parent}.`;
}

/** Réglage (valeur `{ "adminIds": ["<uuid>"] }`) : qui peut publier une page malgré l'examen. */
export const CLE_AUTORISES_FORCAGE = "equipe.publication_forcee.autorises";

export interface EtatInterrupteur {
  actif: boolean;
  depuis: Date | null;
  modifieLe: Date | null;
  modifiePar: string | null;
}

export const ETEINT: EtatInterrupteur = {
  actif: false,
  depuis: null,
  modifieLe: null,
  modifiePar: null,
};

const TTL_MS = 30 * 1000;
const cache = new Map<string, { at: number; etat: EtatInterrupteur }>();

type Db = Pick<typeof prisma, "siteSetting">;

function isStubBuild(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

/** Vide le cache mémoire du processus (écriture, tests). */
export function viderCacheInterrupteursEquipe(): void {
  cache.clear();
}

function dateIsoValide(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function lireValeur(value: unknown): { actif: boolean; depuis: Date | null } {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return { actif: false, depuis: null };
  }
  const v = value as { actif?: unknown; depuis?: unknown };
  const depuis = dateIsoValide(v.depuis);
  // Un oui net seulement : booléen JSON vrai ET date valide.
  return { actif: v.actif === true && depuis !== null, depuis };
}

/** Un seul `findMany` pour toutes les clés demandées (hors cache). Jamais d'exception. */
export async function lireInterrupteursEquipe<K extends CleLue>(
  cles: readonly K[],
  db: Db = prisma,
): Promise<Readonly<Record<K, EtatInterrupteur>>> {
  const resultat = {} as Record<K, EtatInterrupteur>;
  for (const c of cles) resultat[c] = ETEINT;
  if (isStubBuild()) return resultat;

  const maintenant = Date.now();
  const manquantes: K[] = [];
  for (const c of cles) {
    const k = cache.get(c);
    if (k && maintenant - k.at < TTL_MS) resultat[c] = k.etat;
    else manquantes.push(c);
  }
  if (manquantes.length === 0) return resultat;

  try {
    const lignes = await db.siteSetting.findMany({
      where: { key: { in: manquantes } },
      select: { key: true, value: true, updatedAt: true, updatedByAdminId: true },
    });
    const parCle = new Map(lignes.map((l) => [l.key, l]));
    for (const c of manquantes) {
      const l = parCle.get(c);
      const etat: EtatInterrupteur = l
        ? {
            ...lireValeur(l.value),
            modifieLe: l.updatedAt ?? null,
            modifiePar: l.updatedByAdminId ?? null,
          }
        : ETEINT;
      resultat[c] = etat;
      cache.set(c, { at: maintenant, etat });
    }
  } catch {
    // Base indisponible : éteint, et rien n'est gardé en cache.
    for (const c of manquantes) resultat[c] = ETEINT;
  }
  return resultat;
}

export async function interrupteurEquipeActif(cle: CleLue, db: Db = prisma): Promise<boolean> {
  const etats = await lireInterrupteursEquipe([cle], db);
  return etats[cle].actif;
}

/** Vision de la photo : vrai seulement si l'examen ET son sous-réglage sont allumés. */
export async function examenVisionActif(db: Db = prisma): Promise<boolean> {
  const etats = await lireInterrupteursEquipe(
    [CLES_EQUIPE.examenPages, REGLAGES_EQUIPE.examenPagesVision],
    db,
  );
  return etats[CLES_EQUIPE.examenPages].actif && etats[REGLAGES_EQUIPE.examenPagesVision].actif;
}

/** A0-01 : le circuit « photo de l'apporteur » est-il allumé ? Éteint par défaut (clé absente, erreur, build). */
export async function photoAutoActive(db: Db = prisma): Promise<boolean> {
  return interrupteurEquipeActif(CLES_EQUIPE.photoAuto, db);
}

/** A0-01 : vision de la photo déposée : vrai seulement si le circuit ET son réglage de vision sont allumés. */
export async function examenPhotoVisionActif(db: Db = prisma): Promise<boolean> {
  const etats = await lireInterrupteursEquipe(
    [CLES_EQUIPE.photoAuto, REGLAGES_EQUIPE.photoAutoVision],
    db,
  );
  return etats[CLES_EQUIPE.photoAuto].actif && etats[REGLAGES_EQUIPE.photoAutoVision].actif;
}

/** Relecture d'écriture : vrai seulement si l'examen ET son sous-réglage sont allumés. */
export async function relectureEcritureActive(db: Db = prisma): Promise<boolean> {
  const etats = await lireInterrupteursEquipe(
    [CLES_EQUIPE.examenPages, REGLAGES_EQUIPE.examenPagesRelectureEcriture],
    db,
  );
  return (
    etats[CLES_EQUIPE.examenPages].actif &&
    etats[REGLAGES_EQUIPE.examenPagesRelectureEcriture].actif
  );
}

/** Lit la liste brute de `{ "adminIds": [...] }` ; tout ce qui n'est pas lisible = personne. */
export function adminIdsDepuisValeur(value: unknown): string[] {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return [];
  const ids = (value as { adminIds?: unknown }).adminIds;
  if (!Array.isArray(ids)) return [];
  if (!ids.every((i) => typeof i === "string" && i.length > 0)) return [];
  return [...new Set(ids as string[])];
}

/** Identifiants autorisés à forcer une mise en ligne. Vide, absent, illisible, erreur ou build = personne. */
export async function lireAutorisesForcage(db: Db = prisma): Promise<string[]> {
  if (isStubBuild()) return [];
  try {
    const l = await db.siteSetting.findUnique({
      where: { key: CLE_AUTORISES_FORCAGE },
      select: { value: true },
    });
    return adminIdsDepuisValeur(l?.value);
  } catch {
    return [];
  }
}

/** Ajoute un compte à la liste des autorisés (commande du pilote seulement : aucun écran ne l'écrit). */
export async function autoriserForcage(adminId: string, par: string | null): Promise<string[]> {
  const avant = await prisma.siteSetting.findUnique({
    where: { key: CLE_AUTORISES_FORCAGE },
    select: { value: true },
  });
  const adminIds = [...new Set([...adminIdsDepuisValeur(avant?.value), adminId])];
  const commun = {
    category: "general" as const,
    description: "Chantier pages des collaborateurs — " + CLE_AUTORISES_FORCAGE,
    updatedByAdminId: par,
  };
  await prisma.siteSetting.upsert({
    where: { key: CLE_AUTORISES_FORCAGE },
    create: { key: CLE_AUTORISES_FORCAGE, value: { adminIds }, ...commun },
    update: { value: { adminIds }, ...commun },
  });
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: par,
        action: "equipe.forcage.autorise",
        targetType: "site_setting",
        changes: { cle: CLE_AUTORISES_FORCAGE },
      },
    });
  } catch {
    // Journal en échec : ignoré.
  }
  return adminIds;
}

/**
 * Allume ou éteint (commande du pilote ou écran de la console). `depuis` est posé au passage
 * éteint → allumé et gardé sinon. `adminId` nul = commande du pilote.
 *
 * Une seule trace par bascule : par défaut celle-ci (`equipe.interrupteur.allume|eteint`, tolérante). L'écran
 * de la console passe `tracer: false` : il journalise lui-même, AVANT l'écriture et de façon exigée, l'ancien
 * et le nouvel état (`apporteurs.interrupteur_bascule`). Jamais les deux.
 */
export async function ecrireInterrupteurEquipe(
  cle: CleLue,
  actif: boolean,
  adminId: string | null,
  maintenant: Date = new Date(),
  options: { tracer?: boolean } = {},
): Promise<void> {
  const avant = await prisma.siteSetting.findUnique({
    where: { key: cle },
    select: { value: true },
  });
  const precedent = lireValeur(avant?.value);
  const depuis = actif && !precedent.actif ? maintenant : precedent.depuis;
  const value = { actif, depuis: depuis ? depuis.toISOString() : null };
  const commun = {
    category: "general" as const,
    description: "Chantier pages des collaborateurs — " + cle,
    updatedByAdminId: adminId,
  };
  await prisma.siteSetting.upsert({
    where: { key: cle },
    create: { key: cle, value, ...commun },
    update: { value, ...commun },
  });
  if (options.tracer !== false) {
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: adminId,
          action: actif ? "equipe.interrupteur.allume" : "equipe.interrupteur.eteint",
          targetType: "site_setting",
          changes: { cle },
        },
      });
    } catch {
      // Journal en échec : ignoré, l'interrupteur est déjà écrit.
    }
  }
  viderCacheInterrupteursEquipe();
}

/**
 * Dépendance annoncée par la commande des interrupteurs (et par le libellé de `equipe.appel_reception` à l'écran) : la réception « appel » n'est en service que si
 * `equipe.garde_demandes` ET `equipe.appel_reception` sont allumés (`reception-en-service.ts`).
 */
export const PHRASE_DEPENDANCE_RECEPTION_APPEL =
  "La réception « appel » ne fonctionne que si « Demandes de clients : offre de priorité » (equipe.garde_demandes) et « Demandes de clients : réception sous le régime appel » (equipe.appel_reception) sont allumés ensemble : sans le premier, aucune offre ne naît.";

export const LIBELLES_INTERRUPTEURS: Record<
  CleEquipe,
  { nom: string; allume: string; eteint: string }
> = {
  [CLES_EQUIPE.fichesDepartement]: {
    nom: "Fiche locale par département : recherche",
    allume:
      "à la contresignature, puis au passage quotidien (5 départements au plus), une recherche PAYANTE sur des sources officielles crée la fiche d'un département qui n'en a pas (plafonds de dépense obligatoires : sans plafond, aucune recherche ; compte désigné seulement)",
    eteint: "aucune recherche, aucun appel payant ; les fiches existantes ne bougent pas",
  },
  [CLES_EQUIPE.fichesDepartementAffichage]: {
    nom: "Fiche locale par département : affichage",
    allume:
      "la page du département et les pages des personnes montrent la fiche locale publiée (secteurs, métiers, villes, chiffres sourcés) ; un département qui en a une compte comme ayant du contenu pour les moteurs de recherche",
    eteint: "aucune fiche affichée : pages inchangées",
  },
  [CLES_EQUIPE.pagesGeneriquesRetirees]: {
    nom: "Retirer les pages génériques de Google (coupe-circuit)",
    allume:
      "les pages génériques passent en noindex et sortent du plan du site et des listes pour les moteurs ; elles restent visibles sur le site",
    eteint:
      "les pages génériques sont indexées, dans le plan du site et dans les listes (état normal)",
  },
  [CLES_EQUIPE.nouvelArrivant]: {
    nom: "Mention « Vient de rejoindre Axion-IA.com »",
    allume:
      "point framboise et mention sur les cartes, la liste, la légende et la page de la personne, 60 jours après la contresignature",
    eteint: "aucune mention, cartes et pages inchangées",
  },
  [CLES_EQUIPE.accordProvisoireSignature]: {
    nom: "Page provisoire : case à la signature",
    allume:
      "l'écran de signature propose la case facultative « page provisoire » et le choix du lieu public",
    eteint: "aucune case, aucun accord provisoire demandé",
  },
  [CLES_EQUIPE.pageProvisoire]: {
    nom: "Page provisoire à la contresignature",
    allume:
      "la contresignature crée la page générique (avatar, prénom, département) de chaque personne contresignée, sauf refus ou retrait de sa part",
    eteint: "aucune page provisoire n'est créée ; les pages existantes ne bougent pas",
  },
  [CLES_EQUIPE.provisoireSurCarte]: {
    nom: "Page provisoire sur la carte",
    allume: "la page provisoire visible apparaît sur la carte et sur la page de son département",
    eteint: "seules les pages publiées figurent sur la carte",
  },
  [CLES_EQUIPE.affectationAutoPage]: {
    nom: "Affectation automatique des demandes de page",
    allume: "sans effet aujourd'hui : aucun code ne lit cet interrupteur",
    eteint: "sans effet : allumé ou éteint, rien ne change",
  },
  [CLES_EQUIPE.suiviDemandePage]: {
    nom: "Suivi des demandes de page par la personne",
    allume:
      "sans effet aujourd'hui : aucun code ne lit cet interrupteur (prévu, pas encore en service : suivi des demandes de page noté par la personne)",
    eteint: "sans effet : allumé ou éteint, rien ne change",
  },
  [CLES_EQUIPE.gardeDemandes]: {
    nom: "Demandes de clients : offre de priorité",
    allume:
      "une demande reçue par la page d'une personne lui est proposée jusqu'à une heure limite ; elle peut la prendre en un clic, sinon, une fois l'heure limite passée, Axion-IA.com s'en occupe",
    eteint: "aucune offre : comportement actuel, aucune heure limite posée",
  },
  [CLES_EQUIPE.appelReception]: {
    nom: "Demandes de clients : réception sous le régime appel",
    allume:
      "une demande reçue par la page d'une personne ayant signé l'avenant appel est reçue sous ce régime : offre posée, ou demande rendue à Axion-IA.com si l'entreprise est déjà occupée ; ne vaut que si « Demandes de clients : offre de priorité » (equipe.garde_demandes) est aussi allumé, sinon aucune offre ne naît",
    eteint: "aucune demande n'est reçue sous ce régime : comportement actuel, rien n'est écrit",
  },
  [CLES_EQUIPE.avenantAppel]: {
    nom: "Avenant « option d'appel » : proposition et acceptation en ligne",
    allume:
      "la fiche de l'apporteur permet de lui proposer l'avenant de l'option d'appel ; il le lit et l'accepte depuis son espace ; l'avenant prend effet à l'envoi réussi de l'e-mail de confirmation",
    eteint:
      "aucune proposition ni acceptation de cet avenant : la fiche et l'espace restent comme avant ; un avenant déjà accepté reste lu tel quel",
  },
  [CLES_EQUIPE.accesDemandesContact]: {
    nom: "Ma page : accès du collaborateur à ses demandes de contact",
    allume:
      "le collaborateur voit la liste des demandes reçues par sa page, télécharge ses données et peut demander l'effacement (mise à l'écart, jamais de suppression, alerte à Axion-IA.com)",
    eteint: "l'écran, l'export et la demande d'effacement n'existent pas (page neutre)",
  },
  [CLES_EQUIPE.photoAuto]: {
    nom: "Photo des apporteurs publiée après vérification automatique",
    allume:
      "l'apporteur change sa photo depuis son espace : elle est examinée en quelques secondes puis publiée partout (3 changements par jour) ; retour à la photo précédente ; le retrait depuis la console garde la photo à l'écart avec un motif",
    eteint:
      "aucune photo d'apporteur ne passe par ce circuit : actions de l'espace « indisponible », retrait console par masquage comme avant ; rien ne change pour les photos en place",
  },
  [CLES_EQUIPE.kitGoogleFicheOfficielle]: {
    nom: "Kit réseaux : fiche Google officielle",
    allume:
      "la carte « Google (fiche d'Axion-IA.com) » et la photo d'équipe Google apparaissent dans le kit (si le lien de la fiche est renseigné)",
    eteint: "l'apporteur ne voit rien de Google dans son kit ; les visuels Google répondent 404",
  },
  [CLES_EQUIPE.preparationAuto]: {
    nom: "Préparation automatique par les agents",
    allume:
      "la tâche `chef` prépare la page et s'arrête à « prête » ; rien ne se publie sans le clic « Valider et publier » d'Axion-IA.com",
    eteint:
      "aucune préparation : la tâche `chef` rend « éteinte », aucun appel au modèle, aucune écriture",
  },
  [CLES_EQUIPE.analyseLocale]: {
    nom: "Analyste local des mots-clés",
    allume: "la tâche `analyse_locale` lit les données de recherche internes pour la page",
    eteint:
      "la tâche `analyse_locale` rend « éteinte » : la ligne en attente passe à « éteinte », aucune autre écriture, aucun appel au modèle",
  },
  [CLES_EQUIPE.antiDoublonActif]: {
    nom: "Anti-doublon actif",
    allume:
      "sans effet aujourd'hui : aucun code ne lit cet interrupteur (prévu, pas encore en service : réécriture ciblée puis blocage d'une page trop ressemblante)",
    eteint: "sans effet : allumé ou éteint, rien ne change",
  },
  [CLES_EQUIPE.accordV3]: {
    nom: "Accord v3 de publication",
    allume:
      "sans effet aujourd'hui : aucun code ne lit cet interrupteur (prévu, pas encore en service : accord de publication v3)",
    eteint: "sans effet : allumé ou éteint, rien ne change",
  },
  [CLES_EQUIPE.redactionChoix]: {
    nom: "Choix à cliquer pour la rédaction",
    allume: "les questions de rédaction proposent des choix à cliquer",
    eteint: "questions de rédaction actuelles, texte libre",
  },
  [CLES_EQUIPE.redactionV3]: {
    nom: "Consigne du rédacteur v3",
    allume:
      "la rédaction met la Journée IA d'abord, puis les solutions concrètes, la formation en dernier",
    eteint: "consigne de rédaction précédente",
  },
  [CLES_EQUIPE.afficheJourneeIaApporteur]: {
    nom: "Affiche Journée IA des apporteurs",
    allume: "l'affiche A4 (PDF à son nom) apparaît dans « Mes supports » et se télécharge",
    eteint: "affiche absente de « Mes supports », son adresse répond 404",
  },
  [CLES_EQUIPE.modificationPage]: {
    nom: "Demander une modification de sa page",
    allume:
      "sans effet aujourd'hui : aucun code ne lit cet interrupteur (prévu, pas encore en service : demander une modification de sa page)",
    eteint: "sans effet : allumé ou éteint, rien ne change",
  },
  [CLES_EQUIPE.maPageV2]: {
    nom: "« Ma page » v2",
    allume:
      "la personne utilise la nouvelle « Ma page » : questions avec exemples, brouillon, aperçu avant la mise en ligne, puis « C'est bon pour moi » ou refus ; le nouvel e-mail « page en ligne » part à la mise en ligne",
    eteint:
      "« Ma page » v1 actuelle ; à la mise en ligne, l'ancien e-mail « page en ligne » part comme aujourd'hui",
  },
  [CLES_EQUIPE.redactionAuto]: {
    nom: "Amélioration automatique des textes",
    allume: "mise en forme automatique à l'envoi, sous plafonds",
    eteint: "textes tels qu'écrits, aucun appel payant",
  },
  [CLES_EQUIPE.signalementMoteurs]: {
    nom: "Signalement aux moteurs de recherche",
    allume: "IndexNow et signalements à la mise en ligne et au retrait",
    eteint: "aucun signalement",
  },
  [CLES_EQUIPE.controleApresPublication]: {
    nom: "Contrôle après mise en ligne",
    allume:
      "contrôle de la page publique (200, robots, canonique, plan du site) + alerte à Axion-IA.com",
    eteint: "aucun contrôle",
  },
  [CLES_EQUIPE.invitationAuto]: {
    nom: "Invitation automatique",
    allume:
      "e-mail d'invitation à J+2 de la contresignature, pour les contrats contresignés après la date d'allumage",
    eteint: "aucun envoi automatique ; bouton manuel inchangé",
  },
  [CLES_EQUIPE.rappels]: {
    nom: "Rappels de l’invitation",
    allume: "rappels de l'invitation à J+5 et J+12, puis rien",
    eteint: "aucun rappel",
  },
  [CLES_EQUIPE.invitationGroupee]: {
    nom: "Invitation groupée",
    allume: "envoi groupé (10 par heure) depuis la console",
    eteint: "cases et bouton groupé absents",
  },
  [CLES_EQUIPE.contactPage]: {
    nom: "Contact depuis la page",
    allume:
      "bouton « Écrire à {Prénom} » et sous-page de contact de la personne ; accusé de réception à l'entreprise fusionné",
    eteint:
      "boutons V1a (`/fr/contact?depuis=…`, `/fr/appel?depuis=…`), sous-page de contact introuvable (404)",
  },
  [CLES_EQUIPE.informerCollaborateur]: {
    nom: "Information du collaborateur sur les demandes",
    allume: "e-mail d'information du collaborateur, avec ou sans coordonnées du client",
    eteint: "aucune information ; écran : « non envoyé : interrupteur éteint »",
  },
  [CLES_EQUIPE.relancesEntreprise]: {
    nom: "Relances de l’entreprise",
    allume: "relances de l'entreprise à J+2 et J+7 ouvrés, avec leurs règles d'arrêt",
    eteint: "aucune relance",
  },
  [CLES_EQUIPE.visioRattachee]: {
    nom: "Visio rattachée à la page",
    allume: "visio réservée depuis une page rattachée à la demande (`utm_term`)",
    eteint: "aucun rattachement",
  },
  [CLES_EQUIPE.fenetreDeclarationPage]: {
    nom: "Fenêtre de déclaration de la page",
    allume:
      "fenêtre de 10 jours de l'avenant ; phrases de la fenêtre dans les e-mails, la rubrique et le guide",
    eteint: "droit commun seul, aucune phrase de fenêtre",
  },
  [CLES_EQUIPE.affectationForcee]: {
    nom: "Attribution à un collaborateur",
    allume: "bouton « Attribuer à un collaborateur » (Will, motif obligatoire)",
    eteint: "bouton absent",
  },
  [CLES_EQUIPE.logoPhoto]: {
    nom: "Logo Axion-IA.com sur les photos publiées",
    allume:
      "logo Axion-IA.com dans un cartouche blanc, en bas à droite de la photo du haut de la page d'un collaborateur",
    eteint: "photo sans logo",
  },
  [CLES_EQUIPE.antiDoublon]: {
    nom: "Contrôle anti-doublon",
    allume: "ressemblance mesurée ; ≥ 30 % ⇒ simple constat (avertissement), jamais bloquant",
    eteint: "aucun calcul, aucun effet",
  },
  [CLES_EQUIPE.miniFicheCarte]: {
    nom: "Petite fiche sur la carte",
    allume: "petite fiche au survol, au focus, au premier appui",
    eteint: "carte actuelle",
  },
  [CLES_EQUIPE.llmsCollaborateurs]: {
    nom: "Section « Collaborateurs » du llms.txt",
    allume: "section « Collaborateurs » du `llms.txt`",
    eteint: "section absente",
  },
  [CLES_EQUIPE.blocRegions]: {
    nom: "Collaborateurs sur les régions et villes",
    allume: "régions et villes présentent leurs collaborateurs",
    eteint: "rien",
  },
  [CLES_EQUIPE.chiffresPage]: {
    nom: "Chiffres de la page",
    allume: "chiffres de la page en console",
    eteint: "bloc absent, aucun appel Plausible",
  },
  [CLES_EQUIPE.listePourStudio]: {
    nom: "Liste pour le Studio",
    allume: "l'API de liste du Studio répond",
    eteint: "l'API de liste du Studio refuse de répondre (service indisponible)",
  },
  [CLES_EQUIPE.etatPostsStudio]: {
    nom: "État des posts du Studio",
    allume: "l'API d'état des posts du Studio accepte les mises à jour",
    eteint: "l'API d'état des posts du Studio refuse de répondre (service indisponible)",
  },
  [CLES_EQUIPE.examenPages]: {
    nom: "Examen des pages avant mise en ligne",
    allume:
      "la chaîne d'examen tourne au passage « à valider » et sur « Relancer l'examen » ; son avis CONSEILLE et ne bloque pas la mise en ligne",
    eteint:
      "aucune tâche, aucun appel ; le bloc de console dit « Examen avant mise en ligne : éteint » ; « Valider et mettre en ligne » marche comme avant",
  },
  [CLES_EQUIPE.consoleAppels]: {
    nom: "Console : écrans « À appeler maintenant » et « À relancer »",
    allume:
      "la rubrique « Demandes reçues » montre la file des clients à appeler (délai promis, cause, bouton « Noter l'appel »), en deux sections : à appeler maintenant, chez un apporteur ; les gestes de l'équipe et l'examen d'un appel déclaré s'ouvrent avec le même interrupteur ; l'écran « À relancer » apparaît aussi, en lecture seule, sans aucun envoi",
    eteint: "la rubrique « Demandes reçues » garde l'écran actuel, sans aucune requête de plus",
  },
  [CLES_EQUIPE.emailsDemandeAppel]: {
    nom: "E-mails de suivi des demandes d'appel",
    allume:
      "trois e-mails à l'apporteur : le rappel avant la fin de l'offre (s'il l'a demandé), la décision de l'équipe quand elle maintient l'appel qu'il a noté, et la question que le super administrateur lui pose sur cet appel depuis la fiche de la demande (bouton « Envoyer la question », visible si la console des appels est allumée aussi)",
    eteint:
      "aucun de ces e-mails ne part ; rien n'est mis en file ; le bouton « Envoyer la question » n'apparaît pas",
  },
  [CLES_EQUIPE.emailReponseClient]: {
    nom: "E-mail « l'entreprise vous a répondu »",
    allume:
      "un e-mail à l'apporteur quand le client répond par écrit, pour les seules réponses enregistrées après l'allumage, sur une demande d'appel que l'apporteur a déjà prise",
    eteint:
      "cet e-mail ne part pas et rien n'est mis en file ; la réponse du client est enregistrée comme d'habitude",
  },
  [CLES_EQUIPE.fenetreRappel]: {
    nom: "Ancien régime : fenêtre de rappel (remplacé par l'offre de priorité)",
    allume:
      "la fenêtre de l'ancien régime est posée à l'envoi de l'e-mail d'information du collaborateur ; la rubrique « Demandes reçues » montre le compte à rebours et le bouton « J'ai rappelé le client » ; à l'échéance Axion-IA.com reprend la main ; file et pastille de la console",
    eteint:
      "aucune fenêtre posée, aucune phrase ajoutée à l'e-mail d'information du collaborateur, ni bouton, ni passage de reprise ; la pastille et les textes client restent ceux d'avant",
  },
  [CLES_EQUIPE.pageFondateurV2]: {
    nom: "Page de Williams refaite",
    allume:
      "`/fr/equipe/williams` est servie par le gabarit fondateur (blocs affichés seulement s'ils sont renseignés, JSON-LD à jour)",
    eteint: "page actuelle de Williams, inchangée",
  },
  [CLES_EQUIPE.hubsParType]: {
    nom: "Hubs par type de collaborateur",
    allume:
      "`/fr/equipe/<hub>` répond pour chaque type actif (indexable dès 2 personnes publiées, `noindex` à 1) ; lien depuis `/fr/equipe`, plan du site et `llms.txt`",
    eteint: "aucun hub : `/fr/equipe/<hub>` est une 404, `/fr/equipe` inchangée",
  },
  [CLES_EQUIPE.pageRejoindre]: {
    nom: "Page « Rejoindre l'équipe »",
    allume:
      "`/fr/devenir-commercial-ia` est servie par la nouvelle page, avec la carte des régions",
    eteint: "page actuelle de `/fr/devenir-commercial-ia`, inchangée",
  },
};
