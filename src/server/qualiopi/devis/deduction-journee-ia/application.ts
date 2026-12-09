/**
 * Déduction de la Journée IA : le BRANCHEMENT des écrivains de devis (plan § 3 et § 10, PR D4).
 *
 * Trois gestes, tous dans la transaction de l'appelant (`tx`) :
 *   1. `enregistrerDeductionDuDevis` : création ou modification d'un brouillon. La règle pure est
 *      REJOUÉE côté serveur ; l'écran (PR D5) propose, il ne décide jamais. Une ligne par geste dans
 *      `deductions_journee_ia` (statut `proposee` ou `modifiee`) ; l'ancienne ligne passe
 *      `remplacee` et est archivée, jamais supprimée.
 *   2. `reporterDeductionALaRevision` : la révision reprend la déduction de la version remplacée
 *      (même journée, même motif), sans second usage. Si la règle ne l'accepte plus, la ligne est
 *      retirée de la révision (un brouillon neuf, jamais une pièce émise).
 *   3. `verifierDeductionALaSignature` puis `marquerDeductionAcquise` : la règle est rejouée au jour
 *      de Paris de la signature ; l'index unique partiel de la base tient « une seule fois ».
 *
 * Interrupteur ÉTEINT : aucune proposition ni aucune ligne ajoutée. Une ligne déjà présente sur un
 * devis émis reste imprimée, facturée et acquise à la signature. Jamais d'écriture sur une pièce
 * émise : seules les lignes d'un BROUILLON ou d'une révision neuve sont touchées.
 *
 * Jamais de montant en dur : seuil et délai viennent de `journee-ia-commun.ts`.
 */
import type { Prisma } from "../../../../../prisma/generated/client";
import {
  DELAI_DEDUCTION_JOURS,
  SEUIL_DEVIS_DEDUCTION_EUR,
  libelleLigneDeductionJourneeIa,
} from "@/content/journee-ia-commun";
import { MOTIF_MIN } from "@/server/garanties-journee-ia/regles";
import { baseMiseEnPlaceFormuleCents } from "./regle";
import { estLigneDeduction, problemesLignesDeduction, type LigneControlable } from "./lignes";
import {
  proposerDeduction,
  TEXTE_RAISON,
  type ActiviteDevis,
  type JourneeCandidate,
  type Proposition,
  type RaisonRefus,
} from "./regle";
import { journeesDuClient, type DbSources } from "./sources";
import type { OffreDevisV1 } from "../offre-devis";

export const SEUIL_DEDUCTION_CENTS = SEUIL_DEVIS_DEDUCTION_EUR * 100;
export { MOTIF_MIN as MOTIF_DEDUCTION_MIN };

/** Refus d'un geste de déduction : `message` est affiché tel quel à l'admin. */
export class DeductionRefusee extends Error {
  constructor(
    readonly code:
      RaisonRefus | "interrupteur_eteint" | "motif_requis" | "date_requise" | "ligne_incoherente",
    message: string,
  ) {
    super(message);
    this.name = "DeductionRefusee";
  }

  /** Lu par `apresSignature` (`motif`) : la raison du refus est dite à l'équipe, jamais muette. */
  get motif(): string {
    return this.message;
  }
}

/** Raisons qu'un motif d'admin peut forcer : le prix de mise en place ou la date relèvent de son jugement. */
const RAISONS_FORCABLES: ReadonlySet<RaisonRefus> = new Set([
  "sous_le_seuil",
  "delai_depasse",
  "date_inconnue",
]);

type Tx = Prisma.TransactionClient;
type DbTx = DbSources & Pick<Tx, "deductionJourneeIa">;

const motifValide = (m: string | null | undefined): m is string =>
  typeof m === "string" && m.trim().length >= MOTIF_MIN;

const jourDate = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);
const dateDepuisJour = (j: string | null): Date | null =>
  j ? new Date(`${j}T00:00:00.000Z`) : null;

export interface DemandeDeduction {
  journeeDevisId: string;
  /** Montant retenu en centimes HT (positif) ; `null` = celui que propose la règle. */
  montantRetenuCents: number | null;
  motif: string | null;
  /**
   * Date de la journée SAISIE par l'admin (`AAAA-MM-JJ`), seulement pour une journée sans date
   * (`date_inconnue`) : jamais remplacée par la date du jour (elle s'imprime sur le devis).
   */
  dateJourneeSaisie?: string | null;
}

/** Les lignes d'un devis classique → la demande portée par sa ligne de déduction (ou `null`). */
export function demandeDepuisLignes(
  lignes: readonly LigneControlable[],
  motif: string | null,
  dateJourneeSaisie: string | null = null,
): DemandeDeduction | null {
  const l = lignes.find(estLigneDeduction);
  if (!l) return null;
  return {
    journeeDevisId: l.journeeDevisId ?? "",
    montantRetenuCents: Math.abs(Math.round(l.quantite * l.prixUnitaireHtCents)),
    motif,
    dateJourneeSaisie,
  };
}

/** Une ligne JSON brute est-elle la ligne de déduction ? (lecture tolérante d'une colonne `Json`) */
export function ligneEstDeduction(l: unknown): boolean {
  return (
    typeof l === "object" && l !== null && (l as { type?: unknown }).type === "deduction_journee_ia"
  );
}

/** Retire la ligne de déduction d'une copie (assistant, bibliothèque) : la règle repart de zéro. */
export function retirerLigneDeduction<T extends object>(lignes: readonly T[]): T[] {
  return lignes.filter((l) => !ligneEstDeduction(l));
}

/** La ligne imprimée pour une déduction. */
export function ligneDeDeduction(
  journee: Pick<JourneeCandidate, "numero" | "dateJournee" | "journeeDevisId">,
  montantCents: number,
  tauxTvaPercent?: number,
) {
  return {
    designation: libelleLigneDeductionJourneeIa(journee.dateJournee ?? "", journee.numero),
    quantite: 1,
    prixUnitaireHtCents: -montantCents,
    type: "deduction_journee_ia" as const,
    journeeDevisId: journee.journeeDevisId,
    ...(tauxTvaPercent !== undefined ? { tauxTvaPercent } : {}),
  };
}

export interface ParamsEnregistrement {
  devisId: string;
  clientId: string;
  activite: ActiviteDevis | null;
  journeeIa: boolean;
  lignes: readonly LigneControlable[];
  offre: OffreDevisV1 | null;
  replacesDevisId: string | null;
  /** Ce que l'admin demande : la ligne d'un devis classique, ou le choix explicite d'un devis à formules. */
  demande: DemandeDeduction | null;
  /** `AAAA-MM-JJ`, jour de Paris du geste. */
  aujourdhuiParis: string;
  interrupteurActif: boolean;
  creePar: string | null;
  /** Motif du retrait de la déduction (case décochée, ligne ôtée) ; obligatoire pour retirer. */
  motifRetrait?: string | null | undefined;
}

/** Évalue une demande contre la règle. Rend la proposition ET la journée visée, ou lève. */
async function evaluer(
  tx: DbTx,
  p: ParamsEnregistrement,
  demande: DemandeDeduction,
): Promise<{
  proposition: Extract<Proposition, { applicable: true }>;
  forcee: boolean;
  delaiLeve: boolean;
}> {
  const toutes = await journeesDuClient(p.clientId, p.aujourdhuiParis, tx);
  const visee = toutes.find((j) => j.journeeDevisId === demande.journeeDevisId);
  if (!visee) {
    throw new DeductionRefusee(
      "aucune_journee",
      "La Journée IA désignée est introuvable pour ce client.",
    );
  }
  const entree = {
    devis: {
      journeeIa: p.journeeIa,
      activite: p.activite,
      lignes: p.lignes,
      offre: p.offre,
      replacesDevisId: p.replacesDevisId,
    },
    journees: [visee],
    aujourdhuiParis: p.aujourdhuiParis,
    seuilCents: SEUIL_DEDUCTION_CENTS,
    delaiJours: DELAI_DEDUCTION_JOURS,
  };
  // Forçage : une CONDITION à la fois, avec un motif, et seulement celle-là. Le seuil forcé garde
  // le délai de 60 jours et sa date limite (art. 47.7) ; le délai forcé lève la date limite ; une
  // date manquante n'est jamais inventée : l'admin la saisit.
  let seuilCents = entree.seuilCents;
  let delaiJours = entree.delaiJours;
  let delaiLeve = false;
  let journeeCourante = visee;
  let forcee = false;
  for (let tour = 0; tour < 4; tour++) {
    const r = proposerDeduction({ ...entree, seuilCents, delaiJours, journees: [journeeCourante] });
    if (r.applicable) {
      return { proposition: r, forcee, delaiLeve };
    }
    if (!RAISONS_FORCABLES.has(r.raison)) throw new DeductionRefusee(r.raison, r.detail);
    if (!motifValide(demande.motif)) {
      throw new DeductionRefusee(
        "motif_requis",
        `${TEXTE_RAISON[r.raison]} Pour l'ajouter quand même, indiquez un motif d'au moins ${MOTIF_MIN} caractères.`,
      );
    }
    forcee = true;
    if (r.raison === "sous_le_seuil") seuilCents = 0;
    else if (r.raison === "delai_depasse") {
      delaiJours = 36_500;
      delaiLeve = true;
    } else {
      const saisie = demande.dateJourneeSaisie ?? null;
      if (!saisie || !/^\d{4}-\d{2}-\d{2}$/.test(saisie)) {
        throw new DeductionRefusee(
          "date_requise",
          "La date de la Journée IA est inconnue : saisissez-la (elle s'imprime sur le devis).",
        );
      }
      journeeCourante = { ...visee, dateJournee: saisie, origineDate: "saisie" };
    }
  }
  throw new DeductionRefusee("ligne_incoherente", "La déduction n'a pas pu être évaluée.");
}

/**
 * Création ou modification d'un brouillon : enregistre la ligne de `deductions_journee_ia` qui
 * correspond à la demande, après avoir rejoué la règle. Rend `null` quand il n'y a rien à faire.
 */
/** Le geste écrit, pour l'audit (`qualiopi.devis.deduction_journee_ia.<geste>`). */
export interface GesteDeduction {
  geste: "proposee" | "modifiee" | "retiree";
  montantRetenuCents: number;
  journeeDevisId: string | null;
}

/** Action d'audit d'un geste de déduction (même circuit que `qualiopi.devis.create`). */
export const actionAuditDeduction = (g: GesteDeduction): string =>
  `qualiopi.devis.deduction_journee_ia.${g.geste}`;

export async function enregistrerDeductionDuDevis(
  tx: DbTx,
  p: ParamsEnregistrement,
): Promise<GesteDeduction | null> {
  const anciennes = await tx.deductionJourneeIa.findMany({
    where: { devisId: p.devisId, archiveLe: null, statut: { in: ["proposee", "modifiee"] } },
    select: { id: true, journeeDevisId: true, motif: true },
  });

  const probleme = problemesLignesDeduction(p.lignes)[0];
  if (probleme) throw new DeductionRefusee("ligne_incoherente", probleme);

  if (p.demande === null) {
    // Plus de déduction : la ligne est retirée AVEC un motif, jamais supprimée (le geste se trace).
    if (anciennes.length === 0) return null;
    // Interrupteur éteint : la ligne a disparu du brouillon sans geste de l'admin (copie, écran
    // sans le bloc) ; la trace est close avec un motif système, sans le demander.
    if (!p.interrupteurActif) {
      await tx.deductionJourneeIa.updateMany({
        where: { id: { in: anciennes.map((a) => a.id) } },
        data: {
          statut: "retiree",
          montantRetenuCents: 0,
          motif: "Ligne retirée du devis alors que la déduction n'est pas activée.",
          archiveLe: new Date(),
        },
      });
      return null;
    }
    if (!motifValide(p.motifRetrait)) {
      throw new DeductionRefusee(
        "motif_requis",
        `Retirer la déduction de la Journée IA demande un motif d'au moins ${MOTIF_MIN} caractères.`,
      );
    }
    await tx.deductionJourneeIa.updateMany({
      where: { id: { in: anciennes.map((a) => a.id) } },
      data: {
        statut: "retiree",
        montantRetenuCents: 0,
        motif: p.motifRetrait.trim(),
        archiveLe: new Date(),
      },
    });
    return {
      geste: "retiree",
      montantRetenuCents: 0,
      journeeDevisId: anciennes[0]?.journeeDevisId ?? null,
    };
  }

  // Interrupteur éteint : rien de neuf ; la reprise d'une ligne déjà là (révision) reste permise.
  const dejaLa = anciennes.some((a) => a.journeeDevisId === p.demande?.journeeDevisId);
  if (!p.interrupteurActif && !dejaLa && p.replacesDevisId === null) {
    throw new DeductionRefusee(
      "interrupteur_eteint",
      "La déduction du prix de la Journée IA n'est pas activée.",
    );
  }

  const { proposition, forcee, delaiLeve } = await evaluer(tx, p, p.demande);
  const retenu = p.demande.montantRetenuCents ?? proposition.montantCents;
  if (retenu <= 0 || retenu > proposition.baseMiseEnPlaceCents) {
    throw new DeductionRefusee(
      "ligne_incoherente",
      "Le montant déduit doit être positif et ne peut pas dépasser le prix de mise en place.",
    );
  }
  // Le libellé imprimé vient de la journée lue en base, jamais de l'écran : une ligne dont le texte
  // ne désigne pas la bonne journée (date, numéro) est refusée.
  const imprimee = p.lignes.find(estLigneDeduction);
  if (
    imprimee &&
    imprimee.designation !==
      libelleLigneDeductionJourneeIa(
        proposition.journee.dateJournee ?? "",
        proposition.journee.numero,
      )
  ) {
    throw new DeductionRefusee(
      "ligne_incoherente",
      "Le libellé de la ligne de déduction ne correspond pas à la Journée IA désignée : rechargez la proposition.",
    );
  }
  const modifie = forcee || retenu !== proposition.montantCents;
  if (modifie && !motifValide(p.demande.motif)) {
    throw new DeductionRefusee(
      "motif_requis",
      `Un montant différent de celui proposé demande un motif d'au moins ${MOTIF_MIN} caractères.`,
    );
  }

  // Le libellé imprimé est celui du SERVEUR (date et numéro de la ligne de `deductions_journee_ia`),
  // jamais celui du client : un devis classique est réécrit si la ligne dit autre chose.
  if (p.offre === null) {
    const attendu = libelleLigneDeductionJourneeIa(
      proposition.journee.dateJournee ?? "",
      proposition.journee.numero,
    );
    const imprimee = p.lignes.find(estLigneDeduction);
    if (imprimee && imprimee.designation !== attendu) {
      await tx.devis.update({
        where: { id: p.devisId },
        data: {
          lignes: p.lignes.map((l) =>
            estLigneDeduction(l) ? { ...l, designation: attendu } : l,
          ) as never,
        },
      });
    }
  }

  const maintenant = new Date();
  if (anciennes.length > 0) {
    await tx.deductionJourneeIa.updateMany({
      where: { id: { in: anciennes.map((a) => a.id) } },
      data: { statut: "remplacee", archiveLe: maintenant },
    });
  }
  const statut = modifie ? ("modifiee" as const) : ("proposee" as const);
  const ligne = await tx.deductionJourneeIa.create({
    data: {
      devisId: p.devisId,
      journeeDevisId: proposition.journee.journeeDevisId,
      dateJournee: dateDepuisJour(proposition.journee.dateJournee),
      origineDate: proposition.journee.origineDate ?? "saisie",
      // Seul le forçage du DÉLAI lève la date limite (décision tracée) ; forcer le seuil la garde.
      dateLimite: delaiLeve ? null : dateDepuisJour(proposition.dateLimite),
      montantProposeCents: proposition.montantCents,
      montantRetenuCents: retenu,
      baseMiseEnPlaceCents: proposition.baseMiseEnPlaceCents,
      statut,
      conditionnelle: proposition.conditionnelle,
      motif: modifie ? (p.demande.motif ?? null) : null,
      creePar: p.creePar,
    },
    select: { id: true },
  });
  void ligne;
  return {
    geste: statut,
    montantRetenuCents: retenu,
    journeeDevisId: proposition.journee.journeeDevisId,
  };
}

/**
 * La révision reprend la déduction de la version remplacée. L'ancienne ligne passe `remplacee`
 * (archivée) ; la nouvelle est rejouée par la règle. Si la règle ne l'accepte plus, la ligne de
 * déduction est RETIRÉE de la révision (brouillon neuf) et le total recalculé : rien n'est imprimé
 * qui ne tiendrait pas.
 */
export async function reporterDeductionALaRevision(
  tx: DbTx & Pick<Tx, "devis">,
  p: Omit<ParamsEnregistrement, "demande" | "replacesDevisId" | "interrupteurActif"> & {
    ancienDevisId: string;
  },
): Promise<{ reprise: boolean }> {
  const ancienne = await tx.deductionJourneeIa.findFirst({
    where: { devisId: p.ancienDevisId, archiveLe: null, statut: { in: ["proposee", "modifiee"] } },
    select: { id: true, journeeDevisId: true, motif: true, montantRetenuCents: true },
  });
  if (!ancienne) {
    // Une ligne imprimée sans trace en table ne se reporte pas : elle serait signée sans être
    // acquise. Retirée de la révision (brouillon neuf), total recalculé.
    if (p.offre === null && p.lignes.some(estLigneDeduction)) {
      const sans = retirerLigneDeduction(p.lignes);
      const total = sans.reduce((s, l) => s + Math.round(l.quantite * l.prixUnitaireHtCents), 0);
      await tx.devis.update({
        where: { id: p.devisId },
        data: { lignes: sans as never, montantTotalHtCents: total },
      });
    }
    return { reprise: false };
  }
  await tx.deductionJourneeIa.update({
    where: { id: ancienne.id },
    data: { statut: "remplacee", archiveLe: new Date() },
  });
  const demande: DemandeDeduction = {
    journeeDevisId: ancienne.journeeDevisId,
    montantRetenuCents: ancienne.montantRetenuCents,
    motif: ancienne.motif,
  };
  try {
    await enregistrerDeductionDuDevis(tx, {
      ...p,
      replacesDevisId: p.ancienDevisId,
      interrupteurActif: true,
      demande,
    });
    return { reprise: true };
  } catch (err) {
    if (!(err instanceof DeductionRefusee)) throw err;
    if (p.offre === null) {
      const sans = retirerLigneDeduction(p.lignes);
      const total = sans.reduce((s, l) => s + Math.round(l.quantite * l.prixUnitaireHtCents), 0);
      await tx.devis.update({
        where: { id: p.devisId },
        data: { lignes: sans as never, montantTotalHtCents: total },
      });
    }
    return { reprise: false };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Signature

export interface DeductionASigner {
  id: string;
  journeeDevisId: string;
  montantRetenuCents: number;
  conditionnelle: boolean;
}

/**
 * Rejoue les conditions de la déduction au jour de Paris de la signature. Lecture seule : lève
 * `DeductionRefusee` si la signature ne peut pas l'acquérir en l'état ; rend `null` s'il n'y a
 * aucune déduction à acquérir.
 *
 * Devis classique : la ligne imprimée doit exister dans les lignes du devis (sinon la ligne de
 * base est un reste d'interrupteur éteint : rien n'est acquis). Devis à formules : la déduction est
 * conditionnelle ; si la mise en place du choix retenu passe sous le seuil, elle ne s'applique pas
 * (`appliquee: false`), sans refus.
 */
export async function verifierDeductionALaSignature(
  tx: DbTx,
  p: {
    devisId: string;
    clientId: string;
    lignes: readonly LigneControlable[];
    offre: OffreDevisV1 | null;
    choix?: { formule: "achat" | "abonnement"; automatisationsRetenues: readonly string[] };
    aujourdhuiParis: string;
  },
): Promise<
  | null
  | ({ appliquee: true; montantCents: number; journee: JourneeCandidate } & {
      ligne: DeductionASigner;
    })
  | { appliquee: false; ligne: DeductionASigner }
> {
  const row = await tx.deductionJourneeIa.findFirst({
    where: { devisId: p.devisId, archiveLe: null, statut: { in: ["proposee", "modifiee"] } },
    select: {
      id: true,
      journeeDevisId: true,
      montantRetenuCents: true,
      conditionnelle: true,
      dateLimite: true,
    },
  });
  if (!row) {
    if (p.offre === null && p.lignes.some(estLigneDeduction)) {
      throw new DeductionRefusee(
        "ligne_incoherente",
        "La ligne de déduction de la Journée IA n'a pas de trace enregistrée : retirez-la ou révisez le devis.",
      );
    }
    return null;
  }
  const ligne: DeductionASigner = {
    id: row.id,
    journeeDevisId: row.journeeDevisId,
    montantRetenuCents: row.montantRetenuCents,
    conditionnelle: row.conditionnelle,
  };

  const limite = jourDate(row.dateLimite);
  if (limite !== null && p.aujourdhuiParis > limite) {
    throw new DeductionRefusee(
      "delai_depasse",
      `Le délai de la déduction de la Journée IA est dépassé (dernier jour : ${limite}). Révisez le devis sans déduction ou prolongez le délai par une décision tracée.`,
    );
  }
  const journees = await journeesDuClient(p.clientId, p.aujourdhuiParis, tx);
  const journee = journees.find((j) => j.journeeDevisId === row.journeeDevisId);
  if (!journee) {
    throw new DeductionRefusee("aucune_journee", "La Journée IA de la déduction est introuvable.");
  }
  if (journee.remboursee) {
    throw new DeductionRefusee("journee_remboursee", TEXTE_RAISON.journee_remboursee);
  }
  if (journee.dejaDeduite && journee.dejaDeduite.devisId !== p.devisId) {
    throw new DeductionRefusee(
      "deja_deduite",
      `Déduction déjà utilisée par ${journee.dejaDeduite.numero} : révisez le devis sans déduction.`,
    );
  }

  if (p.offre === null) {
    const imprimee = p.lignes.find(estLigneDeduction);
    if (!imprimee || imprimee.journeeDevisId !== row.journeeDevisId) return null;
    return { appliquee: true, montantCents: row.montantRetenuCents, journee, ligne };
  }
  if (!p.choix) return { appliquee: false, ligne };
  const base = baseMiseEnPlaceFormuleCents(
    p.offre,
    p.choix.formule,
    p.choix.automatisationsRetenues,
  );
  if (base < SEUIL_DEDUCTION_CENTS) return { appliquee: false, ligne };
  return {
    appliquee: true,
    montantCents: Math.min(row.montantRetenuCents, base),
    journee,
    ligne,
  };
}

/**
 * Acquiert la déduction : statut `acquise`. L'index unique partiel de la base tient « une seule
 * fois par journée » même si deux signatures arrivent ensemble : la seconde échoue en `P2002`,
 * rendue ici en `DeductionRefusee("deja_deduite")`.
 * `appliquee: false` (devis à formules sous le seuil) : la ligne passe `retiree`.
 */
export async function marquerDeductionAcquise(
  tx: Pick<Tx, "deductionJourneeIa">,
  ligne: DeductionASigner,
  appliquee: boolean,
  montantCents?: number,
): Promise<void> {
  if (!appliquee) {
    await tx.deductionJourneeIa.updateMany({
      where: { id: ligne.id, statut: { in: ["proposee", "modifiee"] } },
      data: {
        statut: "retiree",
        montantRetenuCents: 0,
        motif: "Mise en place sous le seuil au choix retenu à la signature.",
      },
    });
    return;
  }
  try {
    const r = await tx.deductionJourneeIa.updateMany({
      where: { id: ligne.id, statut: { in: ["proposee", "modifiee"] }, archiveLe: null },
      data: {
        statut: "acquise",
        acquiseLe: new Date(),
        ...(montantCents !== undefined ? { montantRetenuCents: montantCents } : {}),
      },
    });
    if (r.count === 0) {
      throw new DeductionRefusee(
        "ligne_incoherente",
        "La déduction a changé pendant la signature.",
      );
    }
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") {
      throw new DeductionRefusee(
        "deja_deduite",
        "Cette Journée IA a déjà été déduite sur un autre devis : révisez le devis sans déduction.",
      );
    }
    throw err;
  }
}
