/**
 * Les chiffres du pilotage, à partir de lignes déjà lues (module pur). Aucun nom n'entre ni ne sort d'ici.
 * « Actif » : `estActif` seulement. « Versé » : `totauxCommissions` seulement (la même lecture que la liste
 * et la fiche).
 */
import { SEUIL_CONCLURE } from "@/features/admin-tunnels/apporteurs-entonnoir";

import { totauxCommissions, type CommissionTotalisable } from "../../totaux-commissions";
import { estActif } from "./actif";
import { dansLaPeriode, type Periode } from "./periode";
import type { Vente } from "./ventes";

/** Une moyenne ou une médiane : `null` = moins de `SEUIL_CONCLURE` cas, rien à conclure. */
export interface Mesure {
  cas: number;
  valeur: number | null;
}

export interface Activite {
  actifs: number;
  ventesHtCents: number;
  premiersCa: number;
  delaiJours: Mesure;
  venteMoyenneHtCents: Mesure;
  verseCents: number;
  verseMoyenCents: Mesure;
}

const mesure = (cas: number, calcul: () => number): Mesure => ({
  cas,
  valeur: cas >= SEUIL_CONCLURE ? Math.round(calcul()) : null,
});

function mediane(v: number[]): number {
  const t = [...v].sort((a, b) => a - b);
  const i = Math.floor(t.length / 2);
  return t.length % 2 === 1 ? (t[i] as number) : ((t[i - 1] as number) + (t[i] as number)) / 2;
}

export function calculerActivite(
  e: {
    ventes: readonly Vente[];
    commissions: ReadonlyArray<CommissionTotalisable & { apporteurId: string }>;
    /** Date du contrat signé par la Société, par apporteur. */
    signatures: ReadonlyMap<string, Date>;
  },
  periode: Pick<Periode, "debut" | "fin">,
): Activite {
  const parApporteur = new Map<string, number>();
  const premiere = new Map<string, Date>();
  for (const v of e.ventes) {
    if (dansLaPeriode(v.payeeAt, periode))
      parApporteur.set(v.apporteurId, (parApporteur.get(v.apporteurId) ?? 0) + v.htCents);
    // Une facture remboursée en entier n'est pas une première vente.
    if (!estActif(v.htCents)) continue;
    const avant = premiere.get(v.apporteurId);
    if (!avant || v.payeeAt < avant) premiere.set(v.apporteurId, v.payeeAt);
  }
  const actifs = [...parApporteur.values()].filter(estActif);
  const ventesHtCents = [...parApporteur.values()].reduce((s, n) => s + n, 0);

  const nouveaux = [...premiere].filter(([, d]) => dansLaPeriode(d, periode));
  const delais = nouveaux.flatMap(([id, d]) => {
    const signe = e.signatures.get(id);
    return signe && d >= signe ? [(d.getTime() - signe.getTime()) / 86_400_000] : [];
  });

  const versees = e.commissions.filter((c) => dansLaPeriode(c.verseeAt, periode));
  const verseCents = totauxCommissions(versees).commissionsVerseesCents;
  const beneficiaires = new Set(
    versees
      .filter((c) => totauxCommissions([c]).commissionsVerseesCents !== 0)
      .map((c) => c.apporteurId),
  ).size;

  return {
    actifs: actifs.length,
    ventesHtCents,
    premiersCa: nouveaux.length,
    delaiJours: mesure(delais.length, () => mediane(delais)),
    venteMoyenneHtCents: mesure(
      actifs.length,
      () => actifs.reduce((s, n) => s + n, 0) / actifs.length,
    ),
    verseCents,
    verseMoyenCents: mesure(beneficiaires, () => verseCents / beneficiaires),
  };
}

export interface FicheRecrutement {
  candidats: ReadonlyArray<{ personne: string; le: Date }>;
  visios: ReadonlyArray<{ le: Date | null; statut: string; issue: string | null }>;
  /** Dernier envoi du contrat, par personne. */
  envois: readonly Date[];
  contrats: ReadonlyArray<{ signeAt: Date | null; contresigneAt: Date | null }>;
}

export interface Recrutement {
  candidats: number;
  visiosReservees: number;
  visiosTenues: number;
  visiosAnnulees: number;
  visiosAbsentes: number;
  contratsEnvoyes: number;
  contratsSignes: number;
  contratsContresignes: number;
}

export function compterRecrutement(
  e: FicheRecrutement,
  periode: Pick<Periode, "debut" | "fin">,
): Recrutement {
  const dans = (d: Date | null): boolean => dansLaPeriode(d, periode);
  const visios = e.visios.filter((v) => dans(v.le));
  const annulee = (v: (typeof visios)[number]) => v.statut === "canceled";
  return {
    candidats: new Set(e.candidats.filter((c) => dans(c.le)).map((c) => c.personne)).size,
    visiosReservees: visios.length,
    visiosTenues: visios.filter((v) => !annulee(v) && v.issue === "eu_lieu").length,
    visiosAnnulees: visios.filter(annulee).length,
    visiosAbsentes: visios.filter(
      (v) =>
        !annulee(v) && v.issue !== "eu_lieu" && (v.issue === "absent" || v.statut === "no_show"),
    ).length,
    contratsEnvoyes: e.envois.filter(dans).length,
    contratsSignes: e.contrats.filter((c) => dans(c.signeAt)).length,
    contratsContresignes: e.contrats.filter((c) => dans(c.contresigneAt)).length,
  };
}
