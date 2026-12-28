// Réseau d'apporteurs — console des versements : ce qui attend la fin d'un examen d'appel (lecture seule).
//
// Une autofacture dont des lignes dues portent une présentation en examen part normalement ; seul son virement
// attend (`examen-commission.ts`). Ce module ne fait que le DIRE à l'équipe : aucune écriture, aucune alerte, aucun
// e-mail, aucune règle d'argent. La règle de lien (quelle présentation est en examen) est celle de
// `examen-commission.ts`, jamais recopiée ; la date limite de virement est celle de `etatEcheances`.
//
// Aucun examen en base : UNE seule requête (sondage de la ligne d'appel) et une liste vide.

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";

import { dateEmissionDeLaPiece, echeancesFigees } from "./tva-pieces";
import { dateFr, etatEcheances, jourParis } from "./autofacture-donnees";
import { echeancesContratParPiece } from "./echeance-contrat";
import { echeanceExamen } from "@/server/equipe/demandes/echeance-examen";
import { delaiDepasse } from "@/server/equipe/demandes/examen-appel-delai";

import { alerteInterne } from "./alerte-interne";
import { dejaEnvoye } from "./commissions";
import {
  ACTION_EXAMEN_VIREMENT_LIBERE,
  CONTROLE_EN_EXAMEN,
  detailExamenPresentations,
} from "./examen-commission";
import { paiementsIntegrauxParFacture } from "./paiement-integral";
import { estPrimeChallenge, facturesClientDesLignes } from "./prime-challenge";

/** À partir de ce nombre de jours (ou moins) avant la date limite de virement, l'équipe en est prévenue. */
export const JOURS_AVANT_LIMITE_VIREMENT = 7;

export interface VersementEnExamen {
  numero: string;
  apporteurId: string;
  apporteur: string;
  lignes: number;
  /** Les demandes à décider (liens de l'équipe), sans doublon. */
  demandeIds: string[];
  /** Date limite de virement : celle déjà calculée pour la console (`etatEcheances`). */
  limiteLe: Date;
  /** Vrai à 7 jours ou moins de la date limite (ou une fois dépassée). */
  limiteProche: boolean;
}

export const TEXTES_VERSEMENT_EN_EXAMEN = {
  enTete: (n: number) =>
    n === 1
      ? "1 virement attend la fin d'un examen."
      : `${n} virements attendent la fin d'un examen.`,
  ligne: "Versement en attente : un appel est en cours d'examen. Décidez d'abord sur la demande.",
  lien: (rang: number, total: number) =>
    total > 1 ? `Voir la demande (${rang}/${total})` : "Voir la demande",
  limite: (date: string) => `Virement à faire avant le ${date}. Examen toujours ouvert.`,
} as const;

/** « Virement à faire avant le … » : la phrase datée d'une ligne dont la limite est proche, sinon `null`. */
export const phraseLimite = (v: Pick<VersementEnExamen, "limiteLe" | "limiteProche">) =>
  v.limiteProche ? TEXTES_VERSEMENT_EN_EXAMEN.limite(dateFr(v.limiteLe)) : null;

const MS_JOUR = 86_400_000;

/** Jours de Paris entre `maintenant` et `limite` (négatif une fois dépassée). */
function joursAvant(limite: Date, maintenant: Date): number {
  return Math.round(
    (Date.parse(`${jourParis(limite)}T12:00:00Z`) -
      Date.parse(`${jourParis(maintenant)}T12:00:00Z`)) /
      MS_JOUR,
  );
}

function estAbsence(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

export async function lireVersementsEnExamen(
  maintenant: Date = new Date(),
): Promise<VersementEnExamen[]> {
  // Sondage : aucun examen ouvert = une requête, rien d'autre. Table ou colonne absente = rien.
  try {
    const ouvert = await prisma.teamMemberDemandeAppel.findFirst({
      where: { controle: CONTROLE_EN_EXAMEN },
      select: { id: true },
    });
    if (!ouvert) return [];
  } catch (err) {
    if (estAbsence(err)) return [];
    throw err;
  }
  const examen = await detailExamenPresentations(prisma);
  if (examen.enExamen.size === 0) return [];

  const tenues = await prisma.commissionApporteur.findMany({
    where: {
      statut: "due",
      autofactureNumero: { not: null },
      montantCents: { not: null },
      litigeDepuis: null,
      presentationId: { in: [...examen.enExamen] },
    },
    select: {
      apporteurId: true,
      presentationId: true,
      autofactureNumero: true,
      apporteur: { select: { prenom: true, nom: true } },
    },
  });
  if (tenues.length === 0) return [];
  const numeros = [...new Set(tenues.map((l) => l.autofactureNumero!))];
  // Le jour d'émission et le paiement se lisent sur TOUTES les lignes de la pièce (comme `lireVirementsAFaire`).
  const toutes = await prisma.commissionApporteur.findMany({
    where: { autofactureNumero: { in: numeros } },
    select: {
      autofactureNumero: true,
      activite: true,
      factureId: true,
      statut: true,
      autofactureEmiseAt: true,
      majAt: true,
    },
  });
  const paiements = await paiementsIntegrauxParFacture(facturesClientDesLignes(toutes));
  const duContrat = await echeancesContratParPiece(
    numeros.map((n) => {
      const piece = toutes.filter((l) => l.autofactureNumero === n);
      return {
        numero: n,
        apporteurId: tenues.find((l) => l.autofactureNumero === n)!.apporteurId,
        // La date d'une prime de la même pièce n'écourte pas l'examen de la commission.
        lignes: piece.filter((l) => !estPrimeChallenge(l)),
        emission: dateEmissionDeLaPiece(piece),
      };
    }),
  );

  const figees = await echeancesFigees(numeros);
  const out: VersementEnExamen[] = [];
  for (const numero of numeros) {
    const ls = tenues.filter((l) => l.autofactureNumero === numero);
    const piece = toutes.filter((l) => l.autofactureNumero === numero);
    const premiere = ls[0]!;
    const dates = facturesClientDesLignes(piece).flatMap((f) => {
      const d = paiements.get(f);
      return d ? [d] : [];
    });
    const paiement = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
    const limiteLe = etatEcheances(
      dateEmissionDeLaPiece(piece),
      maintenant,
      paiement,
      figees.get(numero) ?? duContrat.get(numero),
    ).echeance;
    out.push({
      numero,
      apporteurId: premiere.apporteurId,
      apporteur: [decryptPii(premiere.apporteur.prenom), decryptPii(premiere.apporteur.nom)]
        .filter(Boolean)
        .join(" "),
      lignes: ls.length,
      demandeIds: [
        ...new Set(
          ls.flatMap((l) => {
            const d = l.presentationId ? examen.demandeDe.get(l.presentationId) : undefined;
            return d ? [d] : [];
          }),
        ),
      ].sort(),
      limiteLe,
      limiteProche: joursAvant(limiteLe, maintenant) <= JOURS_AVANT_LIMITE_VIREMENT,
    });
  }
  return out.sort(
    (a, b) => a.limiteLe.getTime() - b.limiteLe.getTime() || a.numero.localeCompare(b.numero),
  );
}

// ── Les bornes d'un virement en attente d'examen ────────────────────────────────────────────────────────────────
//
// À la PREMIÈRE de deux bornes, sans décision : le 15e jour de l'examen (`examen-appel-delai`) ou l'échéance normale du
// virement (`echeance-examen`, qui prend déjà la plus proche des deux), le virement n'attend plus : la commission
// redevient « à verser » (le versement lit `examen-commission.ts`, qui ne retient plus une présentation portant la
// trace `ACTION_EXAMEN_VIREMENT_LIBERE`) et l'équipe est alertée UNE fois. AUCUN versement ne part jamais seul : la
// console montre le virement à faire, une personne le fait. L'examen reste ouvert ; décider reste possible.

export interface ResultatBornesExamen {
  /** Présentations libérées à ce passage. */
  liberees: number;
  /** Alertes parties à ce passage (une par demande, jamais deux). */
  alertes: number;
  /** Noms d'erreurs seulement. */
  echecs: Error[];
}

const nomNeutre = (e: unknown): Error => {
  const n = new Error("[bornes-examen] passage non terminé");
  n.name = e instanceof Error ? e.name : "Erreur";
  return n;
};

/** Le jour de Paris de `maintenant` a-t-il atteint celui de la borne ? */
const borneAtteinte = (borne: Date, maintenant: Date): boolean =>
  jourParis(maintenant) >= jourParis(borne);

export async function passerBornesVersementsEnExamen(
  maintenant: Date = new Date(),
): Promise<ResultatBornesExamen> {
  const res: ResultatBornesExamen = { liberees: 0, alertes: 0, echecs: [] };
  try {
    const ouvert = await prisma.teamMemberDemandeAppel.findFirst({
      where: { controle: CONTROLE_EN_EXAMEN },
      select: { id: true },
    });
    if (!ouvert) return res;
    const examen = await detailExamenPresentations(prisma);
    if (examen.enExamen.size === 0) return res;
    const tenues = await prisma.commissionApporteur.findMany({
      where: {
        statut: "due",
        autofactureNumero: { not: null },
        montantCents: { not: null },
        litigeDepuis: null,
        presentationId: { in: [...examen.enExamen] },
      },
      select: { apporteurId: true, presentationId: true, autofactureNumero: true },
    });
    if (tenues.length === 0) return res;
    const numeros = [...new Set(tenues.map((l) => l.autofactureNumero!))];
    const toutes = await prisma.commissionApporteur.findMany({
      where: { autofactureNumero: { in: numeros } },
      select: {
        autofactureNumero: true,
        activite: true,
        factureId: true,
        statut: true,
        autofactureEmiseAt: true,
        majAt: true,
      },
    });
    const paiements = await paiementsIntegrauxParFacture(facturesClientDesLignes(toutes));
    const duContrat = await echeancesContratParPiece(
      numeros.map((n) => {
        const piece = toutes.filter((x) => x.autofactureNumero === n);
        return {
          numero: n,
          apporteurId: tenues.find((x) => x.autofactureNumero === n)!.apporteurId,
          lignes: piece.filter((x) => !estPrimeChallenge(x)),
          emission: dateEmissionDeLaPiece(piece),
        };
      }),
    );

    const figees = await echeancesFigees(numeros);

    // Une présentation est libérée à la première borne atteinte de TOUTES les pièces qui la portent.
    const aLiberer = new Map<string, string>(); // présentation → demande
    for (const l of tenues) {
      const pid = l.presentationId!;
      const demandeId = examen.demandeDe.get(pid);
      const ouvertAt = examen.ouvertLe.get(pid);
      if (!demandeId || !ouvertAt) continue;
      const piece = toutes.filter((x) => x.autofactureNumero === l.autofactureNumero);
      const dates = facturesClientDesLignes(piece).flatMap((f) => {
        const d = paiements.get(f);
        return d ? [d] : [];
      });
      const paiement = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
      const borne = echeanceExamen({
        ouvertAt,
        emissionAutofacture: dateEmissionDeLaPiece(piece),
        paiementIntegral: paiement,
        echeancePiece: duContrat.get(l.autofactureNumero!),
        echeanceFigee: figees.get(l.autofactureNumero!),
      });
      // Une date manquante : la seule borne connue est le 15e jour.
      if (borne ? borneAtteinte(borne, maintenant) : delaiDepasse(ouvertAt, maintenant)) {
        aLiberer.set(pid, demandeId);
      }
    }
    for (const [presentationId, demandeId] of aLiberer) {
      try {
        // Alerte AVANT la trace : une trace sans alerte ne se rattrape pas, une alerte sans trace se rejoue sans doublon
        // (clé par demande). « Déjà partie » vaut « partie ».
        const jobId = `examen-virement-libere-${demandeId}`;
        const partie = await alerteInterne({
          jobId,
          code: "apporteur_examen_virement_libere",
          titre: "Virement à faire : examen sans décision",
          message:
            "Un examen d'appel est resté sans décision à sa date limite : le virement concerné est de nouveau à faire. Rien ne part seul. L'examen reste à décider dans la console (Apporteurs › Commissions).",
          cibleType: "TeamMemberDemande",
          cibleId: demandeId,
          niveau: "important",
          chemin: "apporteurs/commissions",
          maintenant,
        });
        if (!partie && !(await dejaEnvoye(jobId))) continue; // pas prévenue : le passage suivant recommence
        if (partie) res.alertes += 1;
        const demande = await prisma.teamMemberDemande.findUnique({
          where: { id: demandeId },
          select: { memberId: true },
        });
        if (!demande) continue;
        await prisma.teamMemberEvent.create({
          data: {
            memberId: demande.memberId,
            action: ACTION_EXAMEN_VIREMENT_LIBERE,
            actor: "systeme",
            details: { demandeId, presentationId },
          },
        });
        res.liberees += 1;
      } catch (e) {
        res.echecs.push(nomNeutre(e));
      }
    }
  } catch (e) {
    if (!estAbsence(e)) res.echecs.push(nomNeutre(e));
  }
  return res;
}
