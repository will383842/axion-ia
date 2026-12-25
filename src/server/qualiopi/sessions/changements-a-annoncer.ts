/**
 * L5d, temps 2 — QU'Y A-T-IL à annoncer aux inscrits d'une session ?
 *
 * Le changement est calculé EN NET depuis la dernière annonce envoyée (une date modifiée puis
 * remise ne donne rien). Avant la première annonce, on repart de ce que le journal dit de l'état
 * d'origine. Une première affectation (formateur, ou lieu jamais renseigné) n'est pas un
 * changement.
 *
 * ⚠️ Limite connue : avant la première annonce, le journal des journées ne garde que les dates
 * (pas les horaires). Un changement d'horaires seul n'est vu que s'il a exigé un motif.
 *
 * Module PUR : ni Prisma, ni Next.
 */

import { createHash } from "node:crypto";
import { parisDateISO } from "@/server/qualiopi/presence/time";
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
      /** Lieu ou formateur changés que l'e-mail de report ne cite pas. */
      readonly nonCitesAuReport: ReadonlyArray<ChangementSession>;
      readonly annonce: Annonce;
    };

export const MOTIF_RIEN = "Rien n'a changé depuis la dernière annonce : il n'y a rien à envoyer.";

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

interface Origine {
  readonly debut: string;
  readonly fin: string;
  readonly lieu: string;
  readonly formateur: string | null;
  readonly joursModifies: boolean;
}

/** L'état d'origine d'une session jamais annoncée, d'après le journal. */
function origineDuJournal(
  session: EtatPourAnnonce,
  journal: ReadonlyArray<EntreeJournal>,
): Origine {
  const de = (action: string) =>
    journal.filter((e) => e.action === action).map((e) => objet(e.changes));
  const avantDates = objet(de("qualiopi.session.dates.set")[0]?.["avant"]);
  const avantLieu = de("qualiopi.session.lieu.set")[0]?.["avant"];
  const formateur = [...de("qualiopi.session.create"), ...de("qualiopi.session.assign_formateur")]
    .map((c) => c["formateurPrincipalId"])
    .find((id): id is string => typeof id === "string");

  const saisies = de("qualiopi.session.jours.save");
  const dates = (v: unknown): string =>
    Array.isArray(v) ? [...v].map(String).sort().join(";") : "";
  const actuelles = dates(session.jours.map((j) => j.date.toISOString().slice(0, 10)));
  const joursModifies =
    saisies.some((s) => s["requalification"] !== undefined) ||
    (saisies.length > 1 && dates(saisies[0]?.["dates"]) !== actuelles);

  return {
    debut: jourDe(avantDates["dateDebut"]) ?? parisDateISO(session.dateDebut),
    fin: jourDe(avantDates["dateFin"]) ?? parisDateISO(session.dateFin),
    // Lieu jamais renseigné avant : première saisie, pas un changement.
    lieu: avantLieu === undefined ? empreinteLieu(session) : empreinteLieu(objet(avantLieu)),
    formateur: formateur ?? null,
    joursModifies,
  };
}

export function changementAAnnoncer(e: EntreeCalcul): Verdict {
  const { session, precedente, derniereAnnonce, journal, maintenant } = e;
  if (session.statut === "reportee") {
    return {
      type: "refus",
      motif: "Cette session est reportée : prévenez les inscrits depuis la nouvelle session.",
    };
  }
  if (session.statut === "realisee" || parisDateISO(session.dateFin) < parisDateISO(maintenant)) {
    return { type: "refus", motif: "Cette session est terminée : il n'y a plus rien à annoncer." };
  }

  const debut = parisDateISO(session.dateDebut);
  const fin = parisDateISO(session.dateFin);
  const courante = {
    debut,
    fin,
    jours: texteJours(session.jours),
    lieu: empreinteLieu(session),
    formateur: session.formateurPrincipalId,
  };

  let base: Origine & { jours: string | null };
  if (derniereAnnonce !== null) {
    base = {
      ...derniereAnnonce,
      joursModifies: derniereAnnonce.jours !== null && derniereAnnonce.jours !== courante.jours,
    };
  } else if (precedente !== null) {
    base = {
      debut: parisDateISO(precedente.dateDebut),
      fin: parisDateISO(precedente.dateFin),
      lieu: empreinteLieu(precedente),
      formateur: precedente.formateurPrincipalId,
      jours: null,
      joursModifies: false,
    };
  } else {
    base = { ...origineDuJournal(session, journal), jours: null };
  }

  const changements: ChangementSession[] = [];
  if (base.debut !== debut || base.fin !== fin || base.joursModifies) changements.push("dates");
  const lieuChange = base.lieu !== courante.lieu && (derniereAnnonce !== null || base.lieu !== "");
  if (lieuChange) changements.push("lieu");
  if (base.formateur !== null && base.formateur !== courante.formateur) {
    changements.push("formateur");
  }

  const commun = { ancienDebut: base.debut, ancienneFin: base.fin, nonCitesAuReport: [] };

  if (session.statut === "annulee") {
    if (derniereAnnonce?.cas === "annulation") return { type: "refus", motif: MOTIF_RIEN };
    return {
      type: "changement",
      cas: "annulation",
      changements: [],
      ...commun,
      annonce: { cas: "annulation", ...courante },
    };
  }

  if (precedente !== null && derniereAnnonce === null) {
    const nonCites = changements.filter((c) => c !== "dates");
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

  if (changements.length === 0) return { type: "refus", motif: MOTIF_RIEN };
  return {
    type: "changement",
    cas: "modification",
    changements,
    ...commun,
    annonce: { cas: "modification", ...courante },
  };
}

/** La charge d'une ligne déjà écrite porte-t-elle une annonce lisible ? */
export function annonceDeLaCharge(charge: unknown): Annonce | null {
  const a = objet(objet(charge)["annonce"]);
  const { cas, debut, fin, jours, lieu, formateur } = a;
  if (cas !== "annulation" && cas !== "report" && cas !== "modification") return null;
  if (typeof debut !== "string" || typeof fin !== "string" || typeof lieu !== "string") return null;
  return {
    cas,
    debut,
    fin,
    jours: typeof jours === "string" ? jours : null,
    lieu,
    formateur: typeof formateur === "string" ? formateur : null,
  };
}
