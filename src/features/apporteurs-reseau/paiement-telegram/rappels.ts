/**
 * Rappels Telegram des autofactures à virer (plan PLAN-PAIEMENTS-TELEGRAM, fiche F3).
 *
 * Paliers : J+3 après l'annonce (neutre), J-5 avant l'échéance (🟠), jour J et après (🔴). Le palier est
 * RÉSERVÉ en base avant l'envoi et libéré si l'envoi échoue (rejoué au passage suivant). Si plusieurs
 * paliers sont échus d'un coup, seul le plus grave part ; les moins graves sont marqués faits.
 * Ne lève jamais. Éteint tant que `APPORTEUR_PAIEMENT_TELEGRAM_ENABLED` n'est pas « true ».
 */

import { prenomEtInitialeDepuisNomComplet } from "@/server/notifications/personne";

import { alerterVirementsGeles } from "../alerte-virement-gele";
import { echeancePaiement, jourParis } from "../autofacture-donnees";
import { lireVirementsAFaire } from "../facturation";
import { versementMensuelActif } from "../interrupteur-versement-mensuel";
import { signalerErreurReseau } from "../signaler";
import { piecesAReglerAPart } from "../versement-alertes";
import { lireVersementDuMois } from "../versement-du-mois";
import { demandesQuiGelent } from "../virement-compte";
import { annoncerAVirer, paiementTelegramActif, posterAvecBoutons } from "./annonce";
import {
  libererRappel,
  lireSuivis,
  reserverRappel,
  rouvrirSuivi,
  type LigneSuivi,
  type PalierRappel,
} from "./suivi";

const JOUR_MS = 24 * 3600 * 1000;
/** Annonces de rattrapage par passage : le reste attend le passage suivant (pas de rafale vers Telegram). */
export const MAX_RATTRAPAGES = 20;
/** Tentatives d'annonce par passage (réussies ou non) : une panne Telegram ne fait pas tout tenter. */
export const MAX_TENTATIVES = 2 * MAX_RATTRAPAGES;

/** Du plus grave au moins grave. */
const GRAVITE: PalierRappel[] = ["j0", "j5", "j3"];
const CHAMP = { j3: "rappelJ3At", j5: "rappelJ5At", j0: "rappelJ0At" } as const;

export interface BilanRappels {
  /** Annonces de rattrapage postées. */
  annonces: number;
  rappels: number;
}

function paliersEchus(l: LigneSuivi, echeance: Date, now: Date): PalierRappel[] {
  const aujourdhui = jourParis(now);
  const echus: PalierRappel[] = [];
  if (l.annonceAt && jourParis(new Date(l.annonceAt.getTime() + 3 * JOUR_MS)) <= aujourdhui)
    echus.push("j3");
  if (jourParis(new Date(echeance.getTime() - 5 * JOUR_MS)) <= aujourdhui) echus.push("j5");
  if (jourParis(echeance) <= aujourdhui) echus.push("j0");
  return echus.filter((p) => !l[CHAMP[p]]);
}

function entete(p: PalierRappel, echeance: Date, now: Date): string {
  if (p === "j3") return "⏰ Toujours à payer";
  if (p === "j5") return "🟠 Échéance proche";
  return jourParis(echeance) < jourParis(now) ? "🔴 Échéance dépassée" : "🔴 Échéance aujourd'hui";
}

export async function passerRappelsPaiements(now: Date = new Date()): Promise<BilanRappels> {
  const bilan: BilanRappels = { annonces: 0, rappels: 0 };
  let tentatives = 0;
  try {
    if (!paiementTelegramActif()) return bilan;
    // Les suivis sont lus AVANT la source : un paiement noté entre les deux lectures ne rouvre pas à tort.
    const suivis = new Map((await lireSuivis()).map((s) => [s.autofactureNumero, s]));
    let virements = await lireVirementsAFaire();
    // Versement mensuel allumé : annonces et rappels seulement pour ce qui se règle à part.
    if (versementMensuelActif()) {
      const aPart = new Set(
        piecesAReglerAPart(await lireVersementDuMois(now), now).map((x) => x.numero),
      );
      virements = virements.filter((v) => aPart.has(v.numero));
    }
    // Virement gelé (changement de compte en cours) : ni annonce ni rappel, une alerte à part.
    const gels = await demandesQuiGelent(
      virements.map((v) => v.apporteurId),
      now,
    );
    if (gels.size > 0) {
      await alerterVirementsGeles(
        [...gels.keys()],
        now,
        virements.filter((v) => v.totalCents > 0 && !v.facturesNonCouvertes),
      );
      virements = virements.filter((v) => !gels.has(v.apporteurId));
    }
    for (const v of virements) {
      try {
        const echeance = v.echeanceFigee ?? echeancePaiement(v.emissionAt, v.paiementIntegralAt);
        const prenomInitiale = prenomEtInitialeDepuisNomComplet(v.apporteur);
        // Rien à virer (total nul ou négatif) : ni annonce, ni rappel, et une ligne déjà payée garde sa trace
        // (pas de réouverture).
        if (v.totalCents <= 0) continue;
        // 3-G3 : encaissement non couvert, on ne réclame pas un virement qui serait refusé.
        if (v.facturesNonCouvertes) continue;
        let ligne = suivis.get(v.numero);
        let rouvert = false;
        // Un numéro encore dans `lireVirementsAFaire` alors que `payeAt` est posé : suspension levée après un
        // versement partiel. Le suivi est rouvert et le rattrapage réannonce le complément.
        if (ligne?.payeAt) {
          // Conditionnel au `payeAt` lu : si la ligne a changé entre-temps (soldée, déjà rouverte), rien n'est
          // annoncé ici (pas d'annonce pour une autofacture soldée, pas de doublon entre deux passages).
          if (!(await rouvrirSuivi(v.numero, ligne.payeAt))) continue;
          ligne = undefined;
          rouvert = true;
        }
        if (!ligne?.annonceAt) {
          // Rattrapage : jamais annoncée (envoi raté, interrupteur allumé après coup).
          if (bilan.annonces >= MAX_RATTRAPAGES || tentatives >= MAX_TENTATIVES) continue;
          tentatives += 1;
          // Après une réouverture, le montant lu avant est peut-être périmé : sans `montantCents`, l'annonce
          // relit la source (`montantAVirer`) et ne part pas si le numéro n'est plus à virer.
          const poste = await annoncerAVirer({
            ...(rouvert ? {} : { montantCents: v.totalCents }),
            apporteurId: v.apporteurId,
            numero: v.numero,
            echeance,
            prenomInitiale,
          });
          if (poste) bilan.annonces += 1;
          continue;
        }
        const echus = paliersEchus(ligne, echeance, now);
        const choisi = GRAVITE.find((p) => echus.includes(p));
        if (!choisi) continue;
        if (!(await reserverRappel(v.numero, choisi, now))) continue;
        // TOUS les paliers moins graves sont marqués faits sans envoi, échus ou non : après un rappel 🔴,
        // un J+3 ou un J-5 tardif ne doit jamais repartir.
        const moinsGraves = GRAVITE.slice(GRAVITE.indexOf(choisi) + 1);
        for (const p of moinsGraves) await reserverRappel(v.numero, p, now);
        const id = await posterAvecBoutons({
          entete: entete(choisi, echeance, now),
          apporteurId: v.apporteurId,
          numero: v.numero,
          montantCents: v.totalCents,
          echeance,
          prenomInitiale,
          ...(ligne.messageId !== null ? { repondreA: ligne.messageId } : {}),
          now,
        });
        if (id === null) {
          await libererRappel(v.numero, choisi);
          continue;
        }
        bilan.rappels += 1;
      } catch (err) {
        signalerErreurReseau("paiement Telegram : rappel", err);
      }
    }
  } catch (err) {
    signalerErreurReseau("paiement Telegram : passage des rappels", err);
  }
  return bilan;
}
