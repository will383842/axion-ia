/**
 * Les incohérences du réseau (module pur) : des lignes qui ne devraient pas exister. LECTURE SEULE : une
 * incohérence est signalée, jamais réparée. Sortie : la règle et l'identifiant du dossier, aucun nom.
 */
import { estPrimeChallenge } from "../../prime-challenge";
import { PREFIXE_PALIER_COMPLEMENT } from "../../commandes";
import { estActif } from "./actif";
import type { Vente } from "./ventes";

export const REGLES_INCOHERENCE = {
  "signe-sans-date": "Contrat indiqué signé, sans date de signature",
  "contresigne-sans-signature": "Contrat signé par Axion-IA.com, sans signature de l'apporteur",
  "actif-sans-contrat": "Ventes payées, sans contrat signé par Axion-IA.com",
  "commission-sans-apporteur": "Commission sans dossier d'apporteur",
  "commission-sans-facture": "Commission dont la facture est introuvable",
  "versee-sans-autofacture": "Commission versée sans autofacture",
  "resilie-commission-ouverte":
    "Commission pas encore versée, pour une commande signée après la fin du contrat (à vérifier)",
} as const;

export type RegleIncoherence = keyof typeof REGLES_INCOHERENCE;

export interface DossierControle {
  id: string;
  statut: string;
  signeParApporteurAt: Date | null;
  signeParSocieteAt: Date | null;
  resilieAt: Date | null;
  effaceLe: Date | null;
}

export interface CommissionControle {
  apporteurId: string;
  factureId: string;
  activite: string;
  palier: string | null;
  statut: string;
  montantCents: number | null;
  autofactureNumero: string | null;
  parrainage: boolean;
  /** Date de la commande (devis accepté, sinon facture émise) ; `null` si la facture est introuvable. */
  commandeSigneeAt: Date | null;
  /** Fin de la protection ou de la réservation de l'entreprise : elle peut dépasser la fin du contrat. */
  couverteJusquAt: Date | null;
}

export interface Signalement {
  regle: RegleIncoherence;
  apporteurId: string;
}

const HORS_COMPTE: ReadonlySet<string> = new Set(["annulee", "retenue"]);
const A_VERSER: ReadonlySet<string> = new Set(["a_qualifier", "due", "en_attente_vigilance"]);

/** Seule une commission née d'une vente porte une vraie facture (ni prime, ni reprise, ni complément). */
export const porteUneFacture = (
  c: Pick<CommissionControle, "activite" | "palier" | "statut">,
): boolean =>
  !estPrimeChallenge(c) &&
  !["reprise", "neutralisation"].includes(c.activite) &&
  !c.palier?.startsWith(PREFIXE_PALIER_COMPLEMENT) &&
  c.statut !== "reprise" &&
  !HORS_COMPTE.has(c.statut);

export function calculerIncoherences(e: {
  dossiers: readonly DossierControle[];
  commissions: readonly CommissionControle[];
  /** Parmi les factures citées par les commissions, celles qui existent. */
  facturesConnues: ReadonlySet<string>;
  ventes: readonly Vente[];
}): Signalement[] {
  const sortie: Signalement[] = [];
  const signaler = (regle: RegleIncoherence, apporteurId: string) =>
    sortie.push({ regle, apporteurId });

  const dossiers = new Map(e.dossiers.map((d) => [d.id, d]));
  const ventes = new Map<string, number>();
  for (const v of e.ventes) ventes.set(v.apporteurId, (ventes.get(v.apporteurId) ?? 0) + v.htCents);

  for (const d of e.dossiers) {
    // Un dossier effacé a été vidé exprès.
    if (d.effaceLe) continue;
    const conclu = d.statut === "signe" || d.statut === "resilie";
    if ((conclu && !d.signeParSocieteAt) || (d.statut === "a_verifier" && !d.signeParApporteurAt))
      signaler("signe-sans-date", d.id);
    if (d.signeParSocieteAt && !d.signeParApporteurAt) signaler("contresigne-sans-signature", d.id);
    if (!d.signeParSocieteAt && estActif(ventes.get(d.id) ?? 0))
      signaler("actif-sans-contrat", d.id);
  }

  for (const c of e.commissions) {
    const d = dossiers.get(c.apporteurId);
    if (!d) {
      signaler("commission-sans-apporteur", c.apporteurId);
      continue;
    }
    if (d.effaceLe) continue;
    if (porteUneFacture(c) && !e.facturesConnues.has(c.factureId))
      signaler("commission-sans-facture", d.id);
    // Une part fermée à 0 € n'a pas d'autofacture.
    if (c.statut === "versee" && (c.montantCents ?? 0) !== 0 && !c.autofactureNumero)
      signaler("versee-sans-autofacture", d.id);
    // Une commande signée avant la fin reste due, même payée après ; la part du parrain survit à son contrat ;
    // une prime est jugée par le règlement de son challenge.
    if (
      d.resilieAt &&
      A_VERSER.has(c.statut) &&
      !c.parrainage &&
      porteUneFacture(c) &&
      c.commandeSigneeAt &&
      c.commandeSigneeAt > d.resilieAt &&
      !(c.couverteJusquAt && c.commandeSigneeAt <= c.couverteJusquAt)
    )
      signaler("resilie-commission-ouverte", d.id);
  }
  return sortie;
}
