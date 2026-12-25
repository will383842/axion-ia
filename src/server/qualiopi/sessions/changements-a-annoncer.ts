/**
 * L5d, temps 2 — QU'Y A-T-IL à annoncer aux inscrits d'une session ?
 *
 * Le changement est calculé EN NET, PAR DESTINATAIRE : depuis la dernière annonce réellement
 * partie vers cette personne ou ce client (une date modifiée puis remise ne donne rien), sinon
 * depuis l'état qu'elle a connu à la date de son inscription, d'après le journal. Avant toute
 * annonce, une première affectation de formateur, ou un lieu saisi pour la première fois, n'est
 * pas un changement ; après une annonce, les deux sont annoncés.
 *
 * ⚠️ Le journal des journées ne garde que les dates (pas les horaires). Quand l'état d'origine
 * ne peut pas être reconstitué, le verdict est « incertain » : on ne dit jamais « rien n'a
 * changé » sans le savoir.
 *
 * Module PUR : ni Prisma, ni Next.
 */

import { createHash } from "node:crypto";
import { parisDateISO } from "@/server/qualiopi/presence/time";
import { genererJoursParDefaut } from "@/server/qualiopi/presence/jours-defaut";
import type {
  CasChangementSession,
  ChangementSession,
} from "@/lib/email/templates/session-changement";

export interface ChampsLieu {
  readonly lieuType?: string | null;
  readonly lieuIntitule?: string | null;
  readonly lieuAdresse?: string | null;
  readonly lieuCodePostal?: string | null;
  readonly lieuVille?: string | null;
  readonly lieuSalle?: string | null;
  readonly lieuVisioUrl?: string | null;
}

export interface EtatPourAnnonce extends ChampsLieu {
  readonly statut: string;
  readonly dateDebut: Date;
  readonly dateFin: Date;
  readonly jours: ReadonlyArray<{ date: Date; heureDebut: string; heureFin: string }>;
  readonly formateurPrincipalId: string | null;
}

/**
 * Ce qu'un e-mail a annoncé, gardé dans sa charge (`annonce`) pour le calcul suivant.
 * Aucun texte : des jours, et une empreinte du lieu (jamais l'adresse ni le lien de visio).
 */
export interface Annonce {
  readonly cas: CasChangementSession;
  /** Jours de Paris, `aaaa-mm-jj`. */
  readonly debut: string;
  readonly fin: string;
  /** Instants exacts (ISO) : un changement d'heure seul compte. */
  readonly debutA: string;
  readonly finA: string;
  /** `null` : journées inconnues (rien à comparer). */
  readonly jours: string | null;
  /** Vide : aucun lieu. */
  readonly lieu: string;
  readonly formateur: string | null;
}

/** Une entrée du journal d'activité de la session, dans l'ordre chronologique. */
export interface EntreeJournal {
  readonly action: string;
  readonly changes: unknown;
  /** Absent : traité comme postérieur à l'inscription. */
  readonly createdAt?: Date;
}

export interface SessionPrecedente extends ChampsLieu {
  readonly dateDebut: Date;
  readonly dateFin: Date;
  readonly formateurPrincipalId: string | null;
}

export interface EntreeCalcul {
  readonly session: EtatPourAnnonce;
  /** La session que celle-ci remplace (report). */
  readonly precedente: SessionPrecedente | null;
  readonly derniereAnnonce: Annonce | null;
  readonly journal: ReadonlyArray<EntreeJournal>;
  readonly maintenant: Date;
  /** Date d'inscription du destinataire : point de départ tant qu'aucune annonce n'est partie. */
  readonly reference: Date;
  /** Durée de la formation : sert à retrouver les journées proposées à la création. */
  readonly dureeHeures: number | null;
}

export type Verdict =
  | { readonly type: "refus"; readonly motif: string }
  | {
      readonly type: "changement";
      readonly cas: CasChangementSession;
      /** Vide hors `modification`. */
      readonly changements: ReadonlyArray<ChangementSession>;
      readonly ancienDebut: string;
      readonly ancienneFin: string;
      /** « dates » retenu sans pouvoir dire si les horaires ont changé. */
      readonly incertain: boolean;
      /** Lieu ou formateur changés que l'e-mail de report ne cite pas. */
      readonly nonCitesAuReport: ReadonlyArray<ChangementSession>;
      readonly annonce: Annonce;
    };

export const MOTIF_RIEN = "Rien n'a changé depuis la dernière annonce : il n'y a rien à envoyer.";
export const MOTIF_RIEN_SANS_ANNONCE =
  "Rien n'a changé depuis l'inscription : il n'y a rien à envoyer.";

/** Ce qui interdit toute annonce, quel que soit le destinataire. */
export function refusDeSession(
  session: { readonly statut: string; readonly dateFin: Date },
  maintenant: Date,
): string | null {
  if (session.statut === "reportee") {
    return "Cette session est reportée : prévenez les inscrits depuis la nouvelle session.";
  }
  if (session.statut === "realisee" || parisDateISO(session.dateFin) < parisDateISO(maintenant)) {
    return "Cette session est terminée : il n'y a plus rien à annoncer.";
  }
  return null;
}

export function empreinteLieu(l: ChampsLieu): string {
  const champs = [
    l.lieuType,
    l.lieuIntitule,
    l.lieuAdresse,
    l.lieuCodePostal,
    l.lieuVille,
    l.lieuSalle,
    l.lieuVisioUrl,
  ].map((v) => (typeof v === "string" ? v.trim() : ""));
  if (champs.every((v) => v === "")) return "";
  return createHash("sha256").update(JSON.stringify(champs)).digest("hex").slice(0, 16);
}

function texteJours(jours: EtatPourAnnonce["jours"]): string {
  return jours
    .map((j) => `${j.date.toISOString().slice(0, 10)} ${j.heureDebut}-${j.heureFin}`)
    .sort()
    .join(";");
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

function jourDe(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : parisDateISO(d);
}

interface Base {
  readonly debut: string;
  readonly fin: string;
  readonly debutA: string;
  readonly finA: string;
  readonly lieu: string;
  readonly formateur: string | null;
  readonly joursModifies: boolean;
  readonly joursIncertains: boolean;
}

const listeDates = (v: unknown): string =>
  Array.isArray(v) ? [...v].map(String).sort().join(";") : "";

const instant = (v: unknown, defaut: Date): Date => {
  const d = typeof v === "string" || v instanceof Date ? new Date(v) : null;
  return d === null || Number.isNaN(d.getTime()) ? defaut : d;
};

/** Les journées ont-elles changé depuis `reference` ? Le journal ne garde que les dates. */
function joursDepuis(e: EntreeCalcul, debutCreation: string) {
  const saisies = e.journal.filter((j) => j.action === "qualiopi.session.jours.save");
  const connue = (j: EntreeJournal) => j.createdAt !== undefined && j.createdAt <= e.reference;
  const avant = saisies.filter(connue).map((j) => objet(j.changes));
  const apres = saisies.filter((j) => !connue(j)).map((j) => objet(j.changes));
  const non = { joursModifies: false, joursIncertains: false };
  const oui = { joursModifies: true, joursIncertains: false };
  const inconnu = { joursModifies: false, joursIncertains: true };
  if (apres.length === 0) return non;
  if (apres.some((s) => s["requalification"] !== undefined)) return oui;
  const actuelles = listeDates(e.session.jours.map((j) => j.date.toISOString().slice(0, 10)));
  const derniere = avant[avant.length - 1];
  if (derniere !== undefined) {
    return listeDates(derniere["dates"]) === actuelles ? inconnu : oui;
  }
  // Aucune saisie avant l'inscription : les journées étaient celles proposées à la création.
  const proposees =
    e.dureeHeures === null
      ? []
      : genererJoursParDefaut({ dateDebutIso: debutCreation, dureeHeures: e.dureeHeures });
  if (proposees.length > 0) {
    const origine = proposees.map((j) => ({ ...j, date: new Date(`${j.date}T00:00:00.000Z`) }));
    return texteJours(origine) === texteJours(e.session.jours) ? non : oui;
  }
  return apres.length > 1 && listeDates(apres[0]?.["dates"]) !== actuelles ? oui : inconnu;
}

/** L'état qu'a connu un destinataire jamais prévenu, à la date de son inscription. */
function origineDuJournal(e: EntreeCalcul): Base {
  const { session, journal, reference } = e;
  const connue = (j: EntreeJournal) => j.createdAt !== undefined && j.createdAt <= reference;
  const premierApres = (action: string) =>
    journal.find((j) => j.action === action && !connue(j))?.changes;

  const avantDates = objet(objet(premierApres("qualiopi.session.dates.set"))["avant"]);
  const debutA = instant(avantDates["dateDebut"], session.dateDebut);
  const finA = instant(avantDates["dateFin"], session.dateFin);
  const avantLieu = objet(premierApres("qualiopi.session.lieu.set"))["avant"];

  const affectations = journal.flatMap((j) => {
    const c = objet(j.changes);
    const id =
      j.action === "qualiopi.mission.rang_suivant"
        ? c["trainerId"]
        : j.action === "qualiopi.session.create" || j.action === "qualiopi.session.assign_formateur"
          ? c["formateurPrincipalId"]
          : undefined;
    return typeof id === "string" || id === null ? [{ id, connue: connue(j) }] : [];
  });
  const formateur =
    affectations.filter((a) => a.connue).at(-1)?.id ??
    affectations.find((a) => !a.connue && a.id !== null)?.id ??
    null;

  const premiereDate = objet(
    objet(journal.find((j) => j.action === "qualiopi.session.dates.set")?.changes)["avant"],
  )["dateDebut"];

  return {
    debut: parisDateISO(debutA),
    fin: parisDateISO(finA),
    debutA: debutA.toISOString(),
    finA: finA.toISOString(),
    lieu: avantLieu === undefined ? empreinteLieu(session) : empreinteLieu(objet(avantLieu)),
    formateur,
    ...joursDepuis(e, jourDe(premiereDate) ?? parisDateISO(session.dateDebut)),
  };
}

export function changementAAnnoncer(e: EntreeCalcul): Verdict {
  const { session, precedente, derniereAnnonce, maintenant } = e;
  const refus = refusDeSession(session, maintenant);
  if (refus !== null) return { type: "refus", motif: refus };

  const courante = {
    debut: parisDateISO(session.dateDebut),
    fin: parisDateISO(session.dateFin),
    debutA: session.dateDebut.toISOString(),
    finA: session.dateFin.toISOString(),
    jours: texteJours(session.jours),
    lieu: empreinteLieu(session),
    formateur: session.formateurPrincipalId,
  };

  let base: Base;
  if (derniereAnnonce !== null) {
    base = {
      ...derniereAnnonce,
      joursModifies: derniereAnnonce.jours !== null && derniereAnnonce.jours !== courante.jours,
      joursIncertains: false,
    };
  } else if (precedente !== null) {
    base = {
      debut: parisDateISO(precedente.dateDebut),
      fin: parisDateISO(precedente.dateFin),
      debutA: precedente.dateDebut.toISOString(),
      finA: precedente.dateFin.toISOString(),
      lieu: empreinteLieu(precedente),
      formateur: precedente.formateurPrincipalId,
      joursModifies: false,
      joursIncertains: false,
    };
  } else {
    base = origineDuJournal(e);
  }

  const annonceFaite = derniereAnnonce !== null;
  const datesChangees =
    base.debutA !== courante.debutA || base.finA !== courante.finA || base.joursModifies;
  const changements: ChangementSession[] = [];
  if (datesChangees || base.joursIncertains) changements.push("dates");
  if (base.lieu !== courante.lieu && (annonceFaite || base.lieu !== "")) changements.push("lieu");
  if (base.formateur !== courante.formateur && (annonceFaite || base.formateur !== null)) {
    changements.push("formateur");
  }

  const rien: Verdict = {
    type: "refus",
    motif: annonceFaite ? MOTIF_RIEN : MOTIF_RIEN_SANS_ANNONCE,
  };
  const commun = {
    ancienDebut: base.debut,
    ancienneFin: base.fin,
    incertain: false,
    nonCitesAuReport: [],
  };

  if (session.statut === "annulee") {
    if (derniereAnnonce?.cas === "annulation") return rien;
    return {
      type: "changement",
      cas: "annulation",
      changements: [],
      ...commun,
      annonce: { cas: "annulation", ...courante },
    };
  }

  if (precedente !== null && derniereAnnonce === null) {
    // Tout ce qui diffère et que l'e-mail de report ne dit pas, première saisie comprise.
    const nonCites: ChangementSession[] = [];
    if (base.lieu !== courante.lieu) nonCites.push("lieu");
    if (base.formateur !== courante.formateur) nonCites.push("formateur");
    return {
      type: "changement",
      cas: "report",
      changements: [],
      ...commun,
      nonCitesAuReport: nonCites,
      // Ce que l'e-mail de report ne dit pas reste « non annoncé » : le clic suivant le verra.
      annonce: { cas: "report", ...courante, lieu: base.lieu, formateur: base.formateur },
    };
  }

  if (changements.length === 0) return rien;
  return {
    type: "changement",
    cas: "modification",
    changements,
    ...commun,
    incertain: base.joursIncertains && !datesChangees,
    annonce: { cas: "modification", ...courante },
  };
}

/** La charge d'une ligne déjà écrite porte-t-elle une annonce lisible ? */
export function annonceDeLaCharge(charge: unknown): Annonce | null {
  const a = objet(objet(charge)["annonce"]);
  const { cas, debut, fin, debutA, finA, jours, lieu, formateur } = a;
  if (cas !== "annulation" && cas !== "report" && cas !== "modification") return null;
  if (typeof debut !== "string" || typeof fin !== "string" || typeof lieu !== "string") return null;
  if (typeof debutA !== "string" || typeof finA !== "string") return null;
  return {
    cas,
    debut,
    fin,
    debutA,
    finA,
    jours: typeof jours === "string" ? jours : null,
    lieu,
    formateur: typeof formateur === "string" ? formateur : null,
  };
}
