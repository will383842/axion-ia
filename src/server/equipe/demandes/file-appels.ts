// Écran « À appeler maintenant » de la console des demandes (interrupteur `equipe.console_appels`).
//
// Deux sections, jamais d'autre : « À appeler maintenant » (c'est à Axion-IA.com d'appeler) et « Chez un apporteur » (un
// collaborateur a encore la main). L'état de chaque demande se CALCULE (`etatRappel`), rien n'est stocké. La cause d'un
// appel qui nous revient est lue dans la ligne, jamais devinée : sans motif lisible, « Raison non connue. ».
//
// Interdits (verrouillés par `interdits.spec.ts`) : aucun total, tri ni filtre par apporteur, aucune moyenne, aucun taux.
// Lecture seule : aucun envoi, aucune écriture.
import { estSoumissionDeTest } from "@/server/equipe/demandes/garde-test";
import {
  etatRappel,
  type ContexteRappel,
  type EtatRappel,
  type LigneRappel,
  type MotifReprise,
} from "@/lib/equipe/etat-rappel";
import { libelleDureeOuvree } from "@/lib/equipe/libelles-duree";
import { minutesOuvreesEntre } from "@/lib/heures-ouvrees";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hhMm, jjmm } from "@/server/equipe/demandes/console";
import { JOB_ID_DEMANDE_VIA_PAGE } from "@/server/equipe/demandes/reprise";
import { lireTelephone } from "@/server/equipe/demandes/telephone-lisible";

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "submission"
  | "teamMember"
  | "emailLog"
  | "teamMemberDemandeAppel"
  | "presentationEntreprise"
  | "apporteurReseau"
>;

/** Au plus 500 cartes affichées ; au-delà, la phrase `MESSAGE_TRONQUEE` le dit. */
export const PLAFOND_CARTES = 500;
/** Lignes lues au plus (la file est ensuite triée par urgence). Au-delà, la lecture est dite tronquée. */
const PLAFOND_LECTURE = 1500;
/** Déclarations du journal lues au plus ; au-delà, les comptes d'essais peuvent être partiels et la file se dit tronquée. */
const PLAFOND_JOURNAL = 5000;

export const MESSAGE_TRONQUEE =
  "La liste est incomplète : seules les demandes les plus anciennes sont lues, et 500 cartes au plus sont affichées.";

/** Nature d'une déclaration du journal des appels (liste fermée, tenue ici pour la lecture). */
export const NATURE_CONTACT = "contact";
export const NATURE_ESSAI = "essai";

/** Suites qu'un client demande après un contact déclaré. Toute autre valeur est ignorée, jamais devinée. */
export const SOUHAITS_CLIENT: Readonly<Record<string, string>> = {
  rendez_vous: "un rendez-vous",
  rappel: "un rappel",
  documentation: "de la documentation",
};

export type SectionAppel = "a_appeler" | "chez_apporteur";

export interface CarteAppel {
  /** Demande qui porte la carte (celle du bouton « Noter l'appel »). */
  id: string;
  section: SectionAppel;
  entreprise: string;
  ville: string | null;
  recueLe: string;
  /** « Appel promis avant 18 h · encore 1 h 20 » ; `depasse` : rouge + pictogramme. Absent sans heure annoncée. */
  delai: { texte: string; depasse: boolean } | null;
  /** « Pourquoi nous : … » (section « À appeler » seulement). */
  cause: string | null;
  /** « Le client souhaite : … » (contact déclaré avec une suite). */
  souhait: string | null;
  /** « Chez Marie · jusqu'à 14 h » (section « Chez un apporteur » seulement). */
  chez: string | null;
  essais: number;
  telephone: string | null;
  /** Numéro présent mais illisible : « Téléphone illisible », sans lien d'appel. */
  telephoneIllisible: boolean;
  /** Demande de test : visible, marquée « Test », hors compteurs. */
  test: boolean;
  /** Demandes de la même entreprise rassemblées sur cette carte (1 = une seule). */
  demandes: number;
}

export interface FileAppels {
  aAppeler: CarteAppel[];
  chezApporteur: CarteAppel[];
  /** Plus de cartes que le plafond : les plus urgentes seulement. */
  tronquee: boolean;
  /** Cartes « À appeler » hors demandes de test, AVANT le plafond : la pastille du menu. */
  nombreAAppeler: number;
  /** Parmi elles, celles dont l'heure promise est passée (ton « danger » de la pastille). */
  nombreDepasses: number;
}

export interface EntreeAppel {
  id: string;
  entreprise: string | null;
  ville: string | null;
  siren: string | null;
  recueAt: Date;
  telephone: string | null;
  telephoneIllisible?: boolean;
  test: boolean;
  prenom: string;
  /** Prénom du collaborateur qui suit déjà l'entreprise (cause « Déjà suivie par … »). */
  prenomAutre: string | null;
  informe: string;
  emailNonRemis: boolean;
  promesseClientAt: Date | null;
  essais: number;
  souhaits: readonly string[];
  ligne: LigneRappel;
}

// ── Mises en forme ──────────────────────────────────────────────────────────────────────────

const FUSEAU = "Europe/Paris";

function jourParis(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU }).format(d);
}

/** « 18 h » ou « 18 h 30 », heure de Paris. */
function heureCourte(d: Date): string {
  const [h, m] = hhMm(d).split(/\D+/);
  return !m || m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

/** L'heure seule le jour même ; « demain 9 h », « hier 18 h » ou « lundi 9 h » sinon. */
function momentCourt(quand: Date, maintenant: Date): string {
  const heure = heureCourte(quand);
  const jour = jourParis(quand);
  if (jour === jourParis(maintenant)) return heure;
  if (jour === jourParis(new Date(maintenant.getTime() + 86_400_000))) return `demain ${heure}`;
  if (jour === jourParis(new Date(maintenant.getTime() - 86_400_000))) return `hier ${heure}`;
  const nom = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: FUSEAU }).format(quand);
  return `${nom} ${heure}`;
}

/** Le délai promis au client : jamais une mesure d'un apporteur, seulement la promesse d'Axion-IA.com. */
export function libelleDelai(
  promesse: Date | null,
  maintenant: Date,
): { texte: string; depasse: boolean } | null {
  if (!promesse) return null;
  const moment = momentCourt(promesse, maintenant);
  if (promesse.getTime() > maintenant.getTime()) {
    const texte = `Appel promis avant ${moment}`;
    if (jourParis(promesse) !== jourParis(maintenant)) return { texte, depasse: false };
    const restant = minutesOuvreesEntre(maintenant, promesse);
    return {
      texte: restant > 0 ? `${texte} · encore ${libelleDureeOuvree(restant)}` : texte,
      depasse: false,
    };
  }
  const passe = minutesOuvreesEntre(promesse, maintenant);
  const texte = `Promis avant ${moment}`;
  return {
    texte: passe > 0 ? `${texte} · dépassé de ${libelleDureeOuvree(passe)}` : `${texte} · dépassé`,
    depasse: true,
  };
}

/** Pourquoi c'est à nous d'appeler. Les textes sont écrits mot pour mot ; sans motif lisible : « Raison non connue. ». */
export function causeAppel(e: EntreeAppel, maintenant: Date): string {
  const l = e.ligne;
  const motif = l.repriseMotif;
  if (motif === "will") return "Reprise par l'équipe.";
  if (e.informe === "non_envoye_pause") return `${e.prenom} est en pause : c'est à nous d'appeler.`;
  if (e.informe === "sans_coordonnees_sans_siret") return "Numéro SIRET à trouver.";
  if (e.informe === "non_envoye_dossier_inactif")
    return `Le dossier de ${e.prenom} n'est plus actif : c'est à nous d'appeler.`;
  if (e.informe === "non_envoye_meme_entreprise")
    return `Entreprise de ${e.prenom} : rien ne lui a été transmis, c'est à nous d'appeler.`;
  if (e.informe === "sans_coordonnees_deja_suivie" && e.prenomAutre) {
    return `Déjà suivie par ${e.prenomAutre} : prévenez-le avant d'appeler.`;
  }
  if (e.emailNonRemis || motif === "email_non_remis") {
    return `L'e-mail à ${e.prenom} n'est pas arrivé.`;
  }
  // Fin de la fenêtre de l'ancien régime sans clic de la personne.
  if (motif === "echeance") return `${e.prenom} n'a pas joint le client à temps.`;
  const regimeAppel = l.regime === "appel_v4";
  if (regimeAppel || l.regime === "garde_v3") {
    // Le client a été pris en charge (option ou essai) mais n'a pas été joint à temps.
    if (regimeAppel && (l.appelPrisAt || l.appelEtat === "option" || l.appelEtat === "essai")) {
      return `${e.prenom} n'a pas joint le client à temps.`;
    }
    // L'offre n'a jamais été prise : reprise pour heure limite échue, ou heure limite passée sans reprise inscrite.
    const limitePassee = !!l.gardeJusquAt && l.gardeJusquAt.getTime() <= maintenant.getTime();
    if (motif === "garde_echue" || (!l.repriseAt && !l.appelEtat && limitePassee)) {
      return `${e.prenom} n'a pas pris la demande à temps.`;
    }
  }
  return "Raison non connue.";
}

export function phraseSouhait(souhaits: readonly string[]): string | null {
  const textes = [...new Set(souhaits)]
    .map((s) => SOUHAITS_CLIENT[s])
    .filter((t): t is string => !!t);
  return textes.length > 0 ? `Le client souhaite : ${textes.join(", ")}.` : null;
}

// ── Construction des cartes (pure) ──────────────────────────────────────────────────────────

interface CarteTravail {
  carte: CarteAppel;
  cle: string;
  /** Instant d'urgence : plus petit = plus urgent. */
  urgence: number;
  souhaits: readonly string[];
}

function cleClient(e: EntreeAppel): string {
  if (e.siren && /^\d{9}$/.test(e.siren)) return `siren:${e.siren}`;
  const nom = (e.entreprise ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return nom ? `nom:${nom}` : `id:${e.id}`;
}

function enCarte(e: EntreeAppel, maintenant: Date): CarteTravail | null {
  const contexte: ContexteRappel = { emailNonRemis: e.emailNonRemis, prenom: e.prenom };
  const s: EtatRappel = etatRappel(e.ligne, contexte, maintenant);
  if (s.phase === "termine") return null;
  const aSouhait = phraseSouhait(e.souhaits) !== null;
  let section: SectionAppel | null = null;
  if (s.phase === "alerte" || s.phase === "axion_maintenant") section = "a_appeler";
  else if (aSouhait) section = "a_appeler";
  else if (s.phase === "fenetre") section = "chez_apporteur";
  if (!section) return null;

  const aCause = s.phase === "alerte" || s.phase === "axion_maintenant";
  const carte: CarteAppel = {
    id: e.id,
    section,
    entreprise: e.entreprise?.trim() || "Entreprise non indiquée",
    ville: e.ville,
    recueLe: `${jjmm(e.recueAt)} à ${hhMm(e.recueAt)}`,
    delai: section === "a_appeler" ? libelleDelai(e.promesseClientAt, maintenant) : null,
    cause: section === "a_appeler" && aCause ? causeAppel(e, maintenant) : null,
    souhait: section === "a_appeler" ? phraseSouhait(e.souhaits) : null,
    chez:
      section === "chez_apporteur" && s.finFenetre
        ? `Chez ${e.prenom} · jusqu'à ${momentCourt(s.finFenetre, maintenant)}`
        : null,
    essais: e.essais,
    telephone: section === "a_appeler" ? e.telephone : null,
    telephoneIllisible: section === "a_appeler" && !e.telephone && e.telephoneIllisible === true,
    test: e.test,
    demandes: 1,
  };
  const urgence =
    section === "a_appeler"
      ? (e.promesseClientAt ?? s.debutTour ?? e.recueAt).getTime()
      : (s.finFenetre ?? e.recueAt).getTime();
  // Une demande de test ne se rassemble jamais avec une vraie : une vraie ne finit pas repliée.
  const cle = `${e.test ? "test|" : ""}${cleClient(e)}`;
  return { carte, cle, urgence, souhaits: e.souhaits };
}

/**
 * Une carte par client : plusieurs demandes de la même entreprise (même SIREN, sinon même nom) se rassemblent sur la plus
 * urgente de la section « À appeler » (sinon de « Chez un apporteur »), avec « N demandes de cette entreprise ».
 */
export function construireFileAppels(
  entrees: readonly EntreeAppel[],
  maintenant: Date,
): FileAppels {
  const travail = entrees.map((e) => enCarte(e, maintenant)).filter((c): c is CarteTravail => !!c);
  const parClient = new Map<string, CarteTravail[]>();
  for (const t of travail) parClient.set(t.cle, [...(parClient.get(t.cle) ?? []), t]);

  const cartes: CarteTravail[] = [];
  for (const groupe of parClient.values()) {
    const ordre = [...groupe].sort(
      (a, b) =>
        Number(b.carte.section === "a_appeler") - Number(a.carte.section === "a_appeler") ||
        a.urgence - b.urgence,
    );
    const tete = ordre[0] as CarteTravail;
    const souhaits = [...new Set(groupe.flatMap((g) => [...g.souhaits]))];
    cartes.push({
      ...tete,
      carte: {
        ...tete.carte,
        demandes: groupe.length,
        essais: groupe.reduce((n, g) => n + g.carte.essais, 0),
        souhait: tete.carte.section === "a_appeler" ? phraseSouhait(souhaits) : null,
        test: tete.carte.test,
      },
    });
  }
  const parUrgence = (a: CarteTravail, b: CarteTravail) => a.urgence - b.urgence;
  const aAppeler = cartes.filter((c) => c.carte.section === "a_appeler").sort(parUrgence);
  const chez = cartes.filter((c) => c.carte.section === "chez_apporteur").sort(parUrgence);

  const vraies = aAppeler.filter((c) => !c.carte.test);
  const nombreAAppeler = vraies.length;
  const nombreDepasses = vraies.filter((c) => c.carte.delai?.depasse).length;
  const gardeAAppeler = aAppeler.slice(0, PLAFOND_CARTES);
  const gardeChez = chez.slice(0, Math.max(0, PLAFOND_CARTES - gardeAAppeler.length));
  return {
    aAppeler: gardeAAppeler.map((c) => c.carte),
    chezApporteur: gardeChez.map((c) => c.carte),
    tronquee: gardeAAppeler.length < aAppeler.length || gardeChez.length < chez.length,
    nombreAAppeler,
    nombreDepasses,
  };
}

// ── Lecture ─────────────────────────────────────────────────────────────────────────────────

function clair(v: string | null | undefined): string | null {
  if (!v) return null;
  try {
    return decryptPii(v);
  } catch {
    return null;
  }
}

function texteCourt(v: unknown): string | null {
  return typeof v === "string" && v.trim() && v.trim().length <= 80 ? v.trim() : null;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/**
 * La file des clients à appeler. Une erreur de lecture est RELANCÉE (l'écran dit « La liste n'a pas pu être chargée »)
 * : elle ne ressemble jamais à une liste vide. Seule la table du journal d'appels, absente, vaut « aucune déclaration ».
 */
export async function lireFileAppels(maintenant: Date, db: Db = prisma): Promise<FileAppels> {
  const lues = await db.teamMemberDemande.findMany({
    where: { issue: "en_cours", calendlyEventId: null, rappelAxionAt: null },
    select: {
      id: true,
      submissionId: true,
      memberId: true,
      apporteurId: true,
      siren: true,
      informe: true,
      creeAt: true,
      transmiseAt: true,
      fenetreRappelFinAt: true,
      rappelPersonneAt: true,
      repriseAt: true,
      repriseMotif: true,
      rappelAxionAt: true,
      rappelAxionIssue: true,
      relance1At: true,
      relance2At: true,
      relancesMotif: true,
      calendlyEventId: true,
      issue: true,
      regime: true,
      appelPrisAt: true,
      appelJusquAt: true,
      appelEtat: true,
      gardeJusquAt: true,
      promesseClientAt: true,
    },
    orderBy: { creeAt: "asc" },
    take: PLAFOND_LECTURE + 1,
  });
  const lectureTronquee = lues.length > PLAFOND_LECTURE;
  const demandes = lectureTronquee ? lues.slice(0, PLAFOND_LECTURE) : lues;
  if (demandes.length === 0)
    return {
      aAppeler: [],
      chezApporteur: [],
      tronquee: false,
      nombreAAppeler: 0,
      nombreDepasses: 0,
    };

  const ids = demandes.map((d) => d.id);
  const subs = await db.submission.findMany({
    where: { id: { in: demandes.map((d) => d.submissionId) } },
    select: {
      id: true,
      companyName: true,
      submittedAt: true,
      contactPhone: true,
      // Nom et e-mail (chiffrés) ne servent qu'à repérer une demande de test ; jamais affichés.
      contactName: true,
      contactEmail: true,
      details: true,
    },
  });
  const parSub = new Map(subs.map((s) => [s.id, s]));
  const membres = await db.teamMember.findMany({
    where: { id: { in: [...new Set(demandes.map((d) => d.memberId))] } },
    select: { id: true, firstName: true },
  });
  const parMembre = new Map(membres.map((m) => [m.id, m]));
  const logs = await db.emailLog.findMany({
    where: {
      jobId: { in: ids.map((id) => `${JOB_ID_DEMANDE_VIA_PAGE}${id}`) },
      OR: [{ bouncedAt: { not: null } }, { status: { in: ["bounced", "failed"] } }],
    },
    select: { jobId: true },
  });
  const nonRemis = new Set(logs.map((x) => x.jobId));

  // Déclarations d'appel : nature et suite seulement (les colonnes chiffrées ne sont jamais lues). Une déclaration
  // remplacée par une autre n'est plus comptée.
  let journalTronque = false;
  const essais = new Map<string, number>();
  const souhaits = new Map<string, string[]>();
  try {
    const journal = await db.teamMemberDemandeAppel.findMany({
      where: { demandeId: { in: ids }, nature: { in: [NATURE_CONTACT, NATURE_ESSAI] } },
      select: { id: true, demandeId: true, nature: true, suite: true, remplaceId: true },
      orderBy: { id: "asc" },
      take: PLAFOND_JOURNAL,
    });
    journalTronque = journal.length >= PLAFOND_JOURNAL;
    const remplacees = new Set(journal.map((d) => d.remplaceId).filter((x): x is string => !!x));
    for (const d of journal) {
      if (remplacees.has(d.id)) continue;
      if (d.nature === NATURE_ESSAI) essais.set(d.demandeId, (essais.get(d.demandeId) ?? 0) + 1);
      else if (d.suite) souhaits.set(d.demandeId, [...(souhaits.get(d.demandeId) ?? []), d.suite]);
    }
  } catch (e) {
    if (!codeAbsent(e)) throw e;
  }

  // « Déjà suivie par {Prénom2} » : l'occupant actif le plus ancien de l'entreprise, hors la personne de la page.
  const prenomsAutres = await lirePrenomsDejaSuivies(
    db,
    demandes.filter((d) => d.informe === "sans_coordonnees_deja_suivie" && d.siren),
  );

  const entrees: EntreeAppel[] = demandes.map((d) => {
    const s = parSub.get(d.submissionId);
    const details = (s?.details ?? {}) as Record<string, unknown>;
    const tel = lireTelephone(s?.contactPhone, "file-appels");
    const ligne: LigneRappel = {
      informe: d.informe,
      creeAt: d.creeAt,
      transmiseAt: d.transmiseAt,
      fenetreRappelFinAt: d.fenetreRappelFinAt,
      rappelPersonneAt: d.rappelPersonneAt,
      repriseAt: d.repriseAt,
      repriseMotif: d.repriseMotif as MotifReprise | null,
      rappelAxionAt: d.rappelAxionAt,
      rappelAxionIssue: d.rappelAxionIssue as LigneRappel["rappelAxionIssue"],
      relance1At: d.relance1At,
      relance2At: d.relance2At,
      relancesMotif: d.relancesMotif,
      calendlyEventId: d.calendlyEventId,
      issue: d.issue,
      regime: d.regime,
      appelPrisAt: d.appelPrisAt,
      appelJusquAt: d.appelJusquAt,
      appelEtat: d.appelEtat,
      gardeJusquAt: d.gardeJusquAt,
    };
    return {
      id: d.id,
      entreprise: s?.companyName?.trim() || null,
      ville: texteCourt(details["ville"]) ?? texteCourt(details["city"]),
      siren: d.siren ?? null,
      recueAt: s?.submittedAt ?? d.creeAt,
      telephone: tel.telephone,
      telephoneIllisible: tel.illisible,
      test: s ? estSoumissionDeTest(s) : false,
      prenom: parMembre.get(d.memberId)?.firstName ?? "la personne",
      prenomAutre: prenomsAutres.get(d.id) ?? null,
      informe: d.informe,
      emailNonRemis: nonRemis.has(`${JOB_ID_DEMANDE_VIA_PAGE}${d.id}`),
      promesseClientAt: d.promesseClientAt,
      essais: essais.get(d.id) ?? 0,
      souhaits: souhaits.get(d.id) ?? [],
      ligne,
    };
  });

  const file = construireFileAppels(entrees, maintenant);
  return lectureTronquee || journalTronque ? { ...file, tronquee: true } : file;
}

async function lirePrenomsDejaSuivies(
  db: Db,
  demandes: ReadonlyArray<{ id: string; siren: string | null; apporteurId: string | null }>,
): Promise<Map<string, string>> {
  const resultat = new Map<string, string>();
  if (demandes.length === 0) return resultat;
  try {
    const sirens = [...new Set(demandes.map((d) => d.siren).filter((x): x is string => !!x))];
    const occupations = await db.presentationEntreprise.findMany({
      where: { siren: { in: sirens }, statut: { in: ["reservee", "confirmee"] } },
      select: { siren: true, apporteurId: true },
      orderBy: { recueAt: "asc" },
      take: 500,
    });
    if (occupations.length === 0) return resultat;
    const apporteurs = await db.apporteurReseau.findMany({
      where: { id: { in: [...new Set(occupations.map((o) => o.apporteurId))] } },
      select: { id: true, prenom: true },
    });
    const prenoms = new Map(
      apporteurs.map((a) => [a.id, (clair(a.prenom) ?? "").trim()] as const).filter(([, p]) => p),
    );
    for (const d of demandes) {
      const autre = occupations.find((o) => o.siren === d.siren && o.apporteurId !== d.apporteurId);
      const prenom = autre ? prenoms.get(autre.apporteurId) : undefined;
      if (prenom) resultat.set(d.id, prenom);
    }
  } catch {
    // Illisible : « Raison non connue. » plutôt qu'un prénom deviné.
  }
  return resultat;
}
