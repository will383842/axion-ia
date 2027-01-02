/**
 * Challenges d'apporteurs — le CONSTAT, après la fin de la période (lot I, fiche 2464).
 *
 * Appelé par le WORKER seul (aucun `server-only`). Pour chaque challenge publié dans sa fenêtre de
 * constat, on compte, par apporteur, les Journées IA qui comptent ; tout apporteur qui atteint le
 * seuil a UNE prime `a_valider` (jamais un dossier d'essai). Rien n'est conservé pour les autres. La
 * prime n'est jamais versée ici : elle attend la validation du dirigeant.
 *
 * Source unique des Journées : les `CommissionApporteur` non parrainage (une commission n'existe
 * qu'après paiement intégral et revient au seul attributaire). Jamais une copie de l'attribution.
 */
import type { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import {
  creationCarteOuverte,
  naitAuFranchissement,
  ordreDePaiement,
} from "./challenge-carte-annee";
import {
  challengeConstatable,
  dernierJourDeCreation,
  fenetreDeCreation,
  finEffective,
  journeeCompte,
  journeesAuPrixMinimum,
  journeesAuProrata,
  jourParisDe,
  lendemainDe,
  lireConditionDePrix,
  MOTIF_REFUS_RECOMPTE,
  produitsQuiComptent,
  type ProduitQuiCompte,
  PREFIXE_MOTIF_NIVEAU_A_VERIFIER,
  aDesFenetresIndividuelles,
  derniereFenetre,
  type Fenetre,
  fenetreDeLaPrime,
  fenetreIndividuelle,
  type ReglesFenetre,
  reglesFenetreDe,
  reunirFenetres,
  familleDAttribution,
  journeesDesPreuves,
  repartirJournees,
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
  estPrimeRetablie,
  PREFIXE_MOTIF_REPRISE_ABANDONNEE,
  reglementExclutLAutoAchat,
  reglementExclutVentesAxion,
  seuilAtteint,
  verifierEmpreinteChallenge,
} from "./challenge-regles";
import { afficheDepuisBase } from "./challenge-affiche-cartes";
import { PrixMinimumNonRegle, prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { sousVerrouPrime } from "./challenge-verrou";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import {
  lirePaliers,
  niveauDe,
  palierAtteint,
  palierDu,
  paliersCouverts,
  rattraperPaliers,
  type Palier,
} from "./challenge-paliers";
import { chargerReferences } from "./challenge-periode-personne";
import { lireNiveauxDeLaPersonne, type NiveauxLus } from "./challenge-prime-comprise";
import { refusDuReserve } from "./challenge-regles-propres";
import { reglementRegardeLaCommande } from "./contrat-primes-reglement";
import {
  commandesHorsContrat,
  preuvesSousContrat,
  recompteDeLaPrimeValidee,
} from "./prime-contrat-commande";
import { memeSiren } from "@/server/equipe/demandes/recoupement-apporteur";

import { compteDansLaCommande, netDeLaCommande, PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { horsGesteCommercial } from "./geste-commercial";
import { facturesConfirmeesParApporteur, marquerVentesAxion } from "./origine-vente";
import {
  ACTIVITE_PRIME_CHALLENGE,
  commissionsDeLaPrime,
  dejaEngageCents,
  MOTIF_COMPLEMENT_RETIRE,
  MOTIF_EFFACEMENT_RGPD,
  type PrimeLue,
  rangerVersementsAnnules,
  retirerComplements,
  STATUTS_COMMISSION_ETEINTE,
  STATUTS_VERSEMENT_ENGAGE,
  suivreEtatDesVersements,
} from "./prime-challenge";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";
import { analyserLignesJourneeIa, estLigneJourneeIa, euros, PALIER_CONFERENCE } from "./regles";
import { tableAbsente } from "./reservation-presentation";
import { signalerErreurReseau } from "./signaler";

export interface PreuveJournee {
  factureId: string;
  numero: string;
  jourFacture: string;
  /** Journées COMPTÉES (après prorata des avoirs). */
  journees: number;
  payeeIntegralementLe: string | null;
  /** Journées du devis avant prorata. Absent des preuves écrites avant F5. */
  journeesDevis?: number;
  /** La facture qui porte la commission (la dernière d'une commande en plusieurs factures). Absente des anciennes preuves. */
  factureCleId?: string;
  /** Présent seulement pour une formation (lot 5-C2) : une commande = une unité. Absent : Journées IA. */
  produit?: ProduitQuiCompte;
  /** Comptée à la main par une personne (lot 5-D12) : la décision passe avant le rapport daté. */
  forcee?: boolean;
}

/** Une Journée IA facturée qui ne compte pas (case non cochée, ou facture sans devis). */
export interface JourneeNonReconnue {
  motif: "case_non_cochee" | "sans_devis";
  /** `devisId` (case non cochée) ou `factureId` (sans devis). */
  cibleId: string;
  jourFacture: string;
}

export interface JourneeLue extends PreuveJournee {
  apporteurId: string;
  netHtCents: number;
  /** La commande est au nom de l'entreprise de l'apporteur (même SIREN). */
  autoAchat?: boolean;
  /** La vente porte l'origine « trouvée par Axion ». */
  origineAxion?: boolean;
  /** Part des Journées dans le net ; `null` : un prix de ligne manque. */
  netJourneesCents?: number | null;
  /** La même part avant tout avoir. */
  brutJourneesCents?: number | null;
}

interface Periode {
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  seuil: number;
  /** Prix net minimum par Journée ; `null` ou absent : le règlement n'en porte pas. */
  prixMinimumCents?: number | null;
  /** Vrai si le règlement écarte les Journées commandées par l'apporteur lui-même. */
  excluAutoAchat?: boolean;
  /** Vrai si le règlement écarte les Journées trouvées par Axion. */
  excluVentesAxion?: boolean;
  /** Produits qui comptent (lot 5-C2) ; absent : les Journées IA seules. */
  produits?: readonly ProduitQuiCompte[];
  /** Lot 5-B6 : fenêtre par apporteur (`null` : pas ouvert à lui). Absent de la carte : la période ci-dessus. */
  fenetres?: ReadonlyMap<string, Fenetre | null>;
  /** Lot 5-D5 : Journées déjà prises par une autre prime du même niveau (apporteur → facture → nombre). */
  prises?: ReadonlyMap<string, ReadonlyMap<string, number>>;
  /** Lot 5-E4 : Journées rangées par date de paiement (Carte de l'année), sinon par date de facture. */
  parPaiement?: boolean;
}

/** Pur : par apporteur, les Journées qui comptent, et le jour où le seuil est atteint. */
export function compterParApporteur(
  lues: readonly JourneeLue[],
  c: Periode,
): Map<string, { nbJournees: number; atteintLe: string | null; preuves: PreuveJournee[] }> {
  const minimum = c.prixMinimumCents ?? null;
  const retenues = lues
    .filter((l) => !(c.excluAutoAchat && l.autoAchat))
    .filter((l) => (c.produits ?? ["journee-ia"]).includes(l.produit ?? "journee-ia"))
    .filter((l) => !(c.excluVentesAxion && l.origineAxion))
    // Sans condition de prix : les Journées au prorata. Avec : toutes celles du devis, ou aucune.
    .map((l) =>
      minimum === null
        ? l
        : {
            ...l,
            journees: journeesAuPrixMinimum(
              l.journeesDevis ?? l.journees,
              l.netJourneesCents === undefined ? l.netHtCents : (l.netJourneesCents ?? 0),
              minimum,
            ),
          },
    )
    .map((l) => {
      const pris = c.prises?.get(l.apporteurId)?.get(l.factureId);
      return pris ? { ...l, journees: Math.max(0, l.journees - pris) } : l;
    })
    // Comptée à la main : un paiement après la date limite ne l'écarte plus. Il la faut toujours payée.
    .filter((l) => {
      const f = c.fenetres?.get(l.apporteurId);
      return (
        l.journees >= 1 &&
        f !== null &&
        journeeCompte({ ...l, ...c, ...f, ...(l.forcee ? { paiementJusquAu: null } : {}) })
      );
    })
    .sort(
      c.parPaiement
        ? ordreDePaiement
        : (a, b) =>
            a.jourFacture.localeCompare(b.jourFacture) || a.factureId.localeCompare(b.factureId),
    );
  const out = new Map<
    string,
    { nbJournees: number; atteintLe: string | null; preuves: PreuveJournee[] }
  >();
  for (const l of retenues) {
    const cur = out.get(l.apporteurId) ?? { nbJournees: 0, atteintLe: null, preuves: [] };
    cur.nbJournees += l.journees;
    if (cur.atteintLe === null && seuilAtteint(cur.nbJournees, c.seuil))
      cur.atteintLe = l.jourFacture;
    cur.preuves.push({
      factureId: l.factureId,
      numero: l.numero,
      jourFacture: l.jourFacture,
      journees: l.journees,
      payeeIntegralementLe: l.payeeIntegralementLe,
      ...(l.journeesDevis !== undefined ? { journeesDevis: l.journeesDevis } : {}),
      ...(l.factureCleId !== undefined ? { factureCleId: l.factureCleId } : {}),
      ...(l.produit !== undefined ? { produit: l.produit } : {}),
      ...(l.forcee ? { forcee: true } : {}),
    });
    out.set(l.apporteurId, cur);
  }
  return out;
}

/** Une Journée comptée ou écartée à la main (lot 5-D12), telle que la base la garde. */
export interface DecisionJournee {
  apporteurId: string;
  factureId: string;
  decision: string;
  /** Nombre de Journées visées ; nul = toutes. */
  journees: number | null;
}

export async function lireDecisionsJournees(challengeId: string): Promise<DecisionJournee[]> {
  return prisma.challengeDecisionJournee.findMany({
    where: { challengeId, annuleeLe: null },
    select: { apporteurId: true, factureId: true, decision: true, journees: true },
  });
}

/** Pur : les décisions à la main, posées sur les Journées lues AVANT le compte (un seul calcul). */
export function appliquerDecisions(
  lues: readonly JourneeLue[],
  decisions: readonly DecisionJournee[],
): JourneeLue[] {
  if (decisions.length === 0) return [...lues];
  return lues.flatMap((l) => {
    const d = decisions.find(
      (x) =>
        x.apporteurId === l.apporteurId &&
        (x.factureId === (l.factureCleId ?? l.factureId) || x.factureId === l.factureId),
    );
    if (!d) return [l];
    if (d.decision === "compter") return [{ ...l, forcee: true }];
    const total = l.journeesDevis ?? l.journees;
    const retirees = d.journees ?? total;
    if (retirees >= total || retirees >= l.journees) return [];
    // La part d'argent des Journées restantes baisse d'autant : le prix minimum ne devient pas plus facile.
    const part = (n: number | null | undefined) =>
      n == null ? n : Math.floor((n * (total - retirees)) / total);
    return [
      {
        ...l,
        journees: l.journees - retirees,
        ...(l.journeesDevis !== undefined ? { journeesDevis: total - retirees } : {}),
        netHtCents: part(l.netHtCents)!,
        ...(l.netJourneesCents !== undefined
          ? { netJourneesCents: part(l.netJourneesCents)! }
          : {}),
        ...(l.brutJourneesCents !== undefined
          ? { brutJourneesCents: part(l.brutJourneesCents)! }
          : {}),
      },
    ];
  });
}

const STATUTS_SANS_EFFET = ["brouillon", "annulee"];

/** Les commandes (devis) passées au nom de l'entreprise de l'apporteur qui les a apportées. */
async function commandesAutoAchetees(
  lues: ReadonlyArray<{ apporteurId: string; devisId: string; clientId: string | null }>,
): Promise<Set<string>> {
  const clientIds = [...new Set(lues.map((l) => l.clientId).filter((c): c is string => !!c))];
  if (clientIds.length === 0) return new Set();
  const clients = await prisma.client.findMany({
    where: { id: { in: clientIds } },
    select: { id: true, siren: true, siret: true },
  });
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...new Set(lues.map((l) => l.apporteurId))] } },
    select: { id: true, siren: true },
  });
  const sirenClient = new Map(clients.map((c) => [c.id, c.siren || c.siret]));
  const sirenApporteur = new Map(apporteurs.map((a) => [a.id, a.siren]));
  return new Set(
    lues
      .filter((l) =>
        memeSiren(sirenApporteur.get(l.apporteurId), sirenClient.get(l.clientId ?? "")),
      )
      .map((l) => `${l.apporteurId}:${l.devisId}`),
  );
}

/** Part des Journées IA dans le net de la commande. `null` : un prix de ligne manque, on ne suppose rien. */
export function netDesJournees(lignes: unknown, netCents: number): number | null {
  if (!analyserLignesJourneeIa(lignes).autresLignes) return netCents;
  let journees = 0;
  let total = 0;
  for (const l of lignes as Array<Record<string, unknown>>) {
    if (typeof l?.quantite !== "number" || typeof l.prixUnitaireHtCents !== "number") return null;
    const ht = Math.round(l.quantite * l.prixUnitaireHtCents);
    total += ht;
    if (estLigneJourneeIa(l as never)) journees += ht;
  }
  return total > 0 ? Math.floor((netCents * journees) / total) : null;
}

/**
 * Les devis qui sont des formations : case « Journée IA » non cochée, aucune ligne de Journée (une
 * Journée mal cochée n'est pas une formation), et une commission d'activité « formation ».
 */
function devisDeFormation(
  commissions: ReadonlyArray<{ factureId: string; activite: string; palier: string | null }>,
  devisDeLaFacture: ReadonlyMap<string, string | null>,
  nonCochees: ReadonlyMap<string, unknown>,
): Set<string> {
  const out = new Set<string>();
  for (const c of commissions) {
    if (c.activite !== "formation" || c.palier === PALIER_CONFERENCE) continue;
    const d = devisDeLaFacture.get(c.factureId);
    if (!d || !nonCochees.has(d)) continue;
    const l = analyserLignesJourneeIa(nonCochees.get(d));
    if (l.journees < 1 && !l.ambigue) out.add(d);
  }
  return out;
}

/**
 * Une formation n'a pas de règle par défaut (« sans règle = Axion ») : elle ne compte qu'avec une
 * origine « trouvée par l'apporteur » ÉCRITE sur une facture de la commande. Les Journées passent sans
 * changement.
 */
export async function sansFormationsNonConfirmees(lues: JourneeLue[]): Promise<JourneeLue[]> {
  const cle = (l: JourneeLue) => l.factureCleId ?? l.factureId;
  const ids = lues.filter((l) => l.produit === "formation").map(cle);
  if (ids.length === 0) return lues;
  const confirmees = await facturesConfirmeesParApporteur(ids);
  return lues.filter(
    (l) => l.produit !== "formation" || (!l.origineAxion && confirmees.has(cle(l))),
  );
}

/**
 * Lit les Journées IA des commissions (hors parrainage, hors annulée / reprise / retenue), et les
 * formations seulement sur demande (lot 5-C2).
 */
export async function lireJournees(
  avecAutoAchat: boolean,
  avecFormations = false,
): Promise<{
  lues: JourneeLue[];
  nonReconnues: JourneeNonReconnue[];
}> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee", "reprise", "retenue"] },
    },
    select: {
      apporteurId: true,
      factureId: true,
      palier: true,
      factureHtCents: true,
      activite: true,
    },
  });
  // Les compléments et les reprises n'ont aucune facture derrière (leur `factureId` est un identifiant
  // aléatoire) : ils ne portent aucune Journée et ne doivent pas faire échouer la lecture des paiements.
  const reelles = commissions.filter(
    (c) =>
      !(c.palier ?? "").startsWith(PREFIXE_PALIER_COMPLEMENT) &&
      !(c.palier ?? "").startsWith(PREFIXE_PALIER_REPRISE) &&
      (c.factureHtCents ?? 0) > 0,
  );
  if (reelles.length === 0) return { lues: [], nonReconnues: [] };
  const cles = [...new Set(reelles.map((c) => c.factureId))];
  const cle = await prisma.factureFormation.findMany({
    where: { OR: [{ id: { in: cles } }] },
    select: { id: true, devisId: true, emiseAt: true, lignes: true, statut: true },
  });
  const devisIds = [...new Set(cle.map((f) => f.devisId).filter((d): d is string => !!d))];
  const devis =
    devisIds.length === 0
      ? []
      : await prisma.devis.findMany({
          where: { id: { in: devisIds } },
          select: { id: true, lignes: true, journeeIa: true, clientId: true },
        });
  const lignesDuDevis = new Map(devis.filter((d) => d.journeeIa).map((d) => [d.id, d.lignes]));
  const lignesNonCochees = new Map(devis.filter((d) => !d.journeeIa).map((d) => [d.id, d.lignes]));
  const formations = avecFormations
    ? devisDeFormation(reelles, new Map(cle.map((f) => [f.id, f.devisId])), lignesNonCochees)
    : new Set<string>();
  if (lignesDuDevis.size === 0 && lignesNonCochees.size === 0 && cle.every((f) => f.devisId))
    return { lues: [], nonReconnues: [] };
  const membres = await prisma.factureFormation.findMany({
    where: { OR: [{ devisId: { in: [...lignesDuDevis.keys(), ...formations] } }] },
    select: {
      id: true,
      devisId: true,
      numero: true,
      statut: true,
      avoirDeId: true,
      montantHtCents: true,
      emiseAt: true,
    },
  });
  // Les avoirs ne portent pas `devisId` (genererAvoirFacture ne le recopie pas) : lus par `avoirDeId`,
  // comme `avoir-client.ts`.
  const avoirsLus = await prisma.factureFormation.findMany({
    // Un avoir de geste commercial ne retire aucune Journée (comme pour la commission).
    where: { avoirDeId: { in: membres.map((m) => m.id) }, ...(await horsGesteCommercial()) },
    select: {
      id: true,
      devisId: true,
      numero: true,
      statut: true,
      avoirDeId: true,
      montantHtCents: true,
      emiseAt: true,
    },
  });
  // Lecture stricte : une source en échec ou incomplète interrompt le constat (jamais « pas payé »).
  const paiements = await lirePaiementsIntegrauxParFacture(cles);
  if (paiements.size < cles.length) throw new Error("paiements incomplets");
  const devisDeLaFacture = new Map(cle.map((f) => [f.id, f.devisId]));
  const factureCle = new Map(cle.map((f) => [f.id, f]));
  const commandes: Array<{ apporteurId: string; devisId: string; clientId: string | null }> = [];
  const lues: JourneeLue[] = [];
  const nonReconnues: JourneeNonReconnue[] = [];
  const signalees = new Set<string>();
  const vues = new Set<string>();
  for (const c of reelles) {
    const devisId = devisDeLaFacture.get(c.factureId);
    // F6 : une Journée IA facturée qui ne compte pas est signalée, jamais comptée (même règle que
    // la commission). Facture sans devis → pas de case « Journée IA » ; case non cochée → idem.
    const f = factureCle.get(c.factureId);
    if (f?.emiseAt && STATUTS_SANS_EFFET.indexOf(f.statut) === -1) {
      if (!devisId) {
        if (
          Array.isArray(f.lignes) &&
          f.lignes.some((l) => !!l && typeof l === "object" && estLigneJourneeIa(l as never)) &&
          !signalees.has(`f:${f.id}`)
        ) {
          signalees.add(`f:${f.id}`);
          nonReconnues.push({
            motif: "sans_devis",
            cibleId: f.id,
            jourFacture: jourParisDe(f.emiseAt),
          });
        }
      } else if (
        lignesNonCochees.has(devisId) &&
        analyserLignesJourneeIa(lignesNonCochees.get(devisId)).journees >= 1 &&
        !signalees.has(`d:${devisId}`)
      ) {
        signalees.add(`d:${devisId}`);
        nonReconnues.push({
          motif: "case_non_cochee",
          cibleId: devisId,
          jourFacture: jourParisDe(f.emiseAt),
        });
      }
    }
    if (!devisId) continue;
    const formation = formations.has(devisId) && c.activite === "formation";
    if (!formation && !lignesDuDevis.has(devisId)) continue;
    const dedoublon = `${c.apporteurId}:${devisId}`;
    if (vues.has(dedoublon)) continue;
    vues.add(dedoublon);
    const duDevis = membres.filter((m) => m.devisId === devisId);
    const actives = duDevis.filter(
      (m) => !STATUTS_SANS_EFFET.includes(m.statut) && m.avoirDeId === null,
    );
    // Le brut du prorata ne prend que les factures qui comptent (règle commune) : un solde non payé
    // annulé par avoir puis refait ne doit pas être facturé deux fois. Les avoirs restent entiers.
    const comptees = duDevis.filter((m) => compteDansLaCommande(m as never, avoirsLus as never));
    // La date et le numéro de preuve viennent d'une facture qui compte : une facture annulée par
    // avoir sans paiement, puis refaite, ne fixe plus la date du challenge.
    const premiere = actives
      .filter((m) => m.emiseAt && comptees.includes(m))
      .sort((a, b) => a.emiseAt!.getTime() - b.emiseAt!.getTime() || a.id.localeCompare(b.id))[0];
    if (!premiere?.emiseAt) continue;
    const { netCents, brutCents } = netDeLaCommande(
      comptees.map((m) => ({ ...m, emiseAt: m.emiseAt, devisId })) as never,
      [...duDevis, ...avoirsLus] as never,
    );
    const journeesDevis = formation
      ? 1
      : analyserLignesJourneeIa(lignesDuDevis.get(devisId)).journees;
    if (journeesDevis < 1) continue;
    // Une commande à 0 au prorata reste lue : la condition de prix peut la compter.
    const journees = journeesAuProrata(journeesDevis, netCents, brutCents);
    const paye = paiements.get(c.factureId) ?? null;
    commandes.push({
      apporteurId: c.apporteurId,
      devisId,
      clientId: devis.find((d) => d.id === devisId)?.clientId ?? null,
    });
    lues.push({
      apporteurId: c.apporteurId,
      factureId: premiere.id,
      numero: premiere.numero,
      jourFacture: jourParisDe(premiere.emiseAt),
      journees,
      journeesDevis,
      factureCleId: c.factureId,
      payeeIntegralementLe: paye ? jourParisDe(paye) : null,
      netHtCents: netCents,
      netJourneesCents: formation ? netCents : netDesJournees(lignesDuDevis.get(devisId), netCents),
      brutJourneesCents: formation
        ? brutCents
        : netDesJournees(lignesDuDevis.get(devisId), brutCents),
      ...(formation ? { produit: "formation" as const } : {}),
    });
  }
  if (avecAutoAchat) {
    const auto = await commandesAutoAchetees(commandes);
    // `lues` et `commandes` sont remplies ensemble, au même rang.
    lues.forEach((l, i) => {
      if (auto.has(`${commandes[i]!.apporteurId}:${commandes[i]!.devisId}`)) l.autoAchat = true;
    });
  }
  return { lues, nonReconnues };
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);
const dateDuJour = (j: string): Date => new Date(`${j}T00:00:00.000Z`);

/**
 * La condition de prix d'un challenge, lue dans SON règlement : `null` s'il n'en porte pas,
 * « illisible » si elle ne se lit pas, ou si le réglage du serveur manque ou diffère du montant écrit
 * (on refuse, sans rien supposer).
 */
function conditionDePrix(reglement: string, copie?: number | null): number | null | "illisible" {
  const lue = lireConditionDePrix(reglement);
  if (lue.etat === "aucune") return null;
  // Un challenge publié garde le prix copié à sa publication : changer le réglage ne le bloque pas.
  const regle = (challengesPaliersActifs() ? copie : null) ?? prixMinimumJourneeCents();
  return lue.etat === "minimum" && regle === lue.cents ? regle : "illisible";
}

/** Dernier jour qui compte : la fin publiée, ou le jour d'archivage (Paris) s'il est plus tôt. */
function finEffectiveDe(c: {
  debutLe: Date;
  finLe: Date;
  statut?: string;
  archiveAt?: Date | null;
}): string {
  return finEffective({
    debutLe: jour(c.debutLe),
    finLe: jour(c.finLe),
    statut: c.statut ?? "publie",
    archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
  });
}

/** Lot 5-B6 : un challenge archivé arrête aussi les fenêtres individuelles au jour de l'archivage. */
function bornerALArchivage(f: Fenetre, c: { statut?: string; archiveAt?: Date | null }): Fenetre {
  const arret = c.statut === "archive" && c.archiveAt ? jourParisDe(c.archiveAt) : null;
  return arret !== null && arret < f.finLe ? { ...f, finLe: arret } : f;
}

/** Jour de Paris de la contresignature de chaque apporteur. */
async function lireSignatures(ids: string[]): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map();
  const lus = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: { id: true, signeParSocieteAt: true },
  });
  return new Map(
    lus.map((a) => [a.id, a.signeParSocieteAt ? jourParisDe(a.signeParSocieteAt) : null]),
  );
}

const GELABLES = ["a_qualifier", "due", "en_attente_vigilance"] as const;

/** Trace au journal d'audit ; jamais bloquant. */
async function tracerCommission(
  action: string,
  commissionId: string,
  changes: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: null,
        action,
        targetType: "commission_apporteur",
        targetId: commissionId,
        changes: changes as object,
      },
    });
  } catch (err) {
    signalerErreurReseau("constat challenge : trace non écrite", err);
  }
}

/**
 * Lève le SEUL gel automatique d'une prime à reprendre (préfixe `[prime à reprendre]`), avec trace, sur
 * chacune de ses commissions. Une suspension saisie à la main, ou posée par une autre règle, n'est jamais levée.
 */
export async function leverGelPrime(
  p: PrimeLue,
  maintenant: Date,
  prefixes: readonly string[] = [PREFIXE_MOTIF_PRIME_A_REPRENDRE],
): Promise<void> {
  for (const { commission } of await commissionsDeLaPrime(prisma, p)) {
    const motif = commission.litigeMotif ?? "";
    const depuis = commission.litigeDepuis;
    if (!depuis || !prefixes.some((x) => motif.startsWith(x))) continue;
    const suspendueDepuis = depuis.toISOString();
    const u = await prisma.commissionApporteur.updateMany({
      where: { id: commission.id, litigeMotif: motif },
      data: { litigeDepuis: null, litigeMotif: null },
    });
    if (u.count === 1)
      await tracerCommission("commission_apporteur.suspension_levee", commission.id, {
        suspendueDepuis,
        leveeLe: maintenant.toISOString(),
        motif,
        primeId: p.id,
      });
  }
}

/**
 * Le compte est remonté : la prime redevient due et SEUL le gel automatique est levé. Sous le verrou
 * de la prime : une décision arrivée entre-temps (reprise, garde) n'est pas écrasée.
 */
async function remettreValidee(id: string, maintenant: Date): Promise<void> {
  const eteinte = await sousVerrouPrime(id, async (tx) => {
    const relue = await tx.challengePrime.findUnique({ where: { id } });
    if (!relue || relue.statut !== "a_reprendre") return false;
    await leverGelPrime(relue, maintenant);
    await suivreEtatDesVersements(tx, relue, "a_reprendre", "validee");
    await tx.challengePrime.updateMany({
      where: { id, statut: "a_reprendre" },
      data: { statut: "validee" },
    });
    // Reprise coupée en cours : une commission est déjà éteinte, rien ne la repaiera seul.
    return (await commissionsDeLaPrime(tx, relue)).some((l) =>
      STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut),
    );
  });
  // Après la transaction, sans bloquer la remise : « confirmer » et « garder » refuseraient ensuite.
  if (eteinte)
    await alerteInterne({
      jobId: `challenge-prime-remise-eteinte-${id}`,
      code: "challenge_prime_remise_eteinte",
      titre: "Prime de challenge : de nouveau validée, mais une somme est annulée",
      message:
        "La prime est redevenue validée alors qu'une de ses commissions est annulée ou reprise : elle ne sera pas repayée seule. Vérifiez ce qui reste dû et réglez-le à la main.",
      cibleType: "challenge_prime",
      cibleId: id,
      niveau: "critique",
      maintenant,
    });
}

/**
 * Passe une prime validée « à reprendre » et gèle TOUTES ses commissions pas encore virées, sous le verrou
 * de la prime et après relecture : une prime que le dirigeant vient de garder, ou dont tout est déjà viré
 * (acquise), ne change pas. `null` : rien à faire ; sinon dit si tout ce qui reste à virer est gelé.
 *
 * L'argent est gelé AVANT le changement de statut, dans la même transaction : si le gel échoue, la
 * prime reste validée et le prochain passage recommence. Jamais par-dessus une suspension déjà posée.
 */
async function passerAReprendre(
  id: string,
  maintenant: Date,
): Promise<{ gelee: boolean; partVersee: boolean } | null> {
  const motif = `${PREFIXE_MOTIF_PRIME_A_REPRENDRE} le recompte de la prime est repassé sous le seuil : la commission attend la décision du dirigeant.`;
  const fait = await sousVerrouPrime(id, async (tx) => {
    const relue = await tx.challengePrime.findUnique({ where: { id } });
    if (!relue || relue.statut !== "validee") return null;
    if ((relue.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE)) return null;
    // Plus aucun palier n'est atteint : un complément en attente n'est plus dû.
    await retirerComplements(tx, relue, maintenant);
    await rangerVersementsAnnules(tx, relue);
    const lignes = await commissionsDeLaPrime(tx, relue);
    const posees: string[] = [];
    const aReprendre: string[] = [];
    let partVersee = false;
    let vivantes = 0;
    let gelees = 0;
    for (const l of lignes) {
      let versee = l.commission.statut === "versee";
      let gelee = !!l.commission.litigeDepuis;
      if (!versee) {
        const u = await tx.commissionApporteur.updateMany({
          where: { id: l.commission.id, litigeDepuis: null, statut: { in: [...GELABLES] } },
          data: { litigeDepuis: maintenant, litigeMotif: motif },
        });
        if (u.count === 1) {
          posees.push(l.commission.id);
          gelee = true;
        } else {
          // Le virement a pu être confirmé depuis la lecture : cette somme est alors acquise.
          const apres = await tx.commissionApporteur.findUnique({ where: { id: l.commission.id } });
          versee = apres?.statut === "versee";
        }
      }
      if (versee) {
        partVersee = true;
        continue;
      }
      if (l.versementId) aReprendre.push(l.versementId);
      if (STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut)) continue;
      vivantes += 1;
      if (gelee) gelees += 1;
    }
    if (partVersee && vivantes === 0) return null;
    if (aReprendre.length > 0)
      await suivreEtatDesVersements(tx, relue, "validee", "a_reprendre", aReprendre);
    const u = await tx.challengePrime.updateMany({
      where: { id, statut: "validee" },
      data: { statut: "a_reprendre" },
    });
    if (u.count !== 1) return null;
    return { posees, partVersee, gelee: vivantes > 0 && gelees === vivantes };
  });
  if (!fait) return null;
  // La trace APRÈS la transaction : son échec ne doit pas l'annuler.
  for (const commissionId of fait.posees)
    await tracerCommission("commission_apporteur.suspendue", commissionId, {
      depuis: maintenant.toISOString(),
      motif,
      primeId: id,
    });
  return { gelee: fait.gelee, partVersee: fait.partVersee };
}

/**
 * Le complément à valider d'une prime VALIDÉE quand un palier plus haut est atteint : un seul à la
 * fois, égal au total du palier moins le déjà engagé. Sous le verrou de la prime. Rien n'est versé
 * ici, et le montant de la prime ne monte qu'à la validation. `nouveau` : le versement nouvellement à
 * valider. `efface` : un complément serait dû, mais la personne a demandé l'effacement de ses données.
 * `regagne` : palier au-dessus de ce que la prime vaut encore, qu'aucun clic ne peut payer (sa ligne, ou la
 * première commission, a été reprise) : une personne règle à la main.
 */
async function ajusterComplement(
  primeId: string,
  du: Palier | null,
  ficheEffacee: boolean,
  maintenant: Date,
): Promise<{
  nouveau: string | null;
  efface: boolean;
  regagne?: number;
  corrigee?: number;
  /** Un complément est déjà engagé à ce rang et il manque encore cette somme. */
  resteDu?: number;
}> {
  const rien = { nouveau: null, efface: false };
  return sousVerrouPrime(primeId, async (tx) => {
    const prime = await tx.challengePrime.findUnique({ where: { id: primeId } });
    if (!prime || prime.statut !== "validee" || !prime.commissionId) return rien;
    // Montant fixé à la main (lot 5-D12) : aucun complément ne le défait tout seul.
    if (prime.montantCorrigeHtCents != null) {
      await retirerComplements(tx, prime, maintenant);
      return du && du.montantHtCents > prime.montantCorrigeHtCents
        ? { ...rien, corrigee: du.marche }
        : rien;
    }
    const commission = await tx.commissionApporteur.findUnique({
      where: { id: prime.commissionId },
    });
    // Une commission annulée à la main laisse le montant de la prime : elle n'alerte pas pour ce niveau.
    const bloque =
      du && du.montantHtCents > (prime.montantHtCents ?? 0)
        ? { ...rien, regagne: du.marche }
        : rien;
    if (!commission || STATUTS_COMMISSION_ETEINTE.includes(commission.statut)) {
      await retirerComplements(tx, prime, maintenant);
      // Niveau à vérifier : une autre alerte le dit déjà. « Niveau regagné, réglez à la main » ferait payer deux fois.
      if ((commission?.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER)) return rien;
      return bloque;
    }
    await rangerVersementsAnnules(tx, prime);
    const reste = du ? du.montantHtCents - (await dejaEngageCents(tx, prime)) : 0;
    const marche = du && reste > 0 ? du.marche : null;
    // Tout autre complément en attente est retiré : deux à la fois paieraient deux fois.
    await retirerComplements(tx, prime, maintenant, marche);
    if (marche === null) return rien;
    const versements = await tx.challengePrimeVersement.findMany({ where: { primeId } });
    const existant = versements.find((v) => v.palierRang === marche);
    if (existant?.statut === "a_valider") {
      await tx.challengePrimeVersement.updateMany({
        where: { id: existant.id, statut: "a_valider" },
        data: { montantHtCents: reste },
      });
      return rien;
    }
    // Refusé par une personne, repris ou déjà versé : ce palier ne revient pas de lui-même. Seul ce que le
    // constat a retiré lui-même (refus sans personne, ou baisse à zéro avant versement) se rouvre.
    const rouvrable =
      existant?.motif === MOTIF_COMPLEMENT_RETIRE &&
      (existant.statut === "reprise" ||
        (existant.statut === "refusee" && existant.decideePar === null));
    const effacee =
      ficheEffacee ||
      (prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD) ||
      versements.some((v) => v.motif === MOTIF_EFFACEMENT_RGPD);
    if (effacee && (!existant || rouvrable || existant.motif === MOTIF_EFFACEMENT_RGPD))
      return { nouveau: null, efface: true };
    if (!existant) {
      const cree = await tx.challengePrimeVersement.create({
        data: { primeId, palierRang: marche, montantHtCents: reste, statut: "a_valider" },
      });
      return { nouveau: cree.id, efface: false };
    }
    if (!rouvrable) {
      if ((STATUTS_VERSEMENT_ENGAGE as readonly string[]).includes(existant.statut))
        return { ...rien, resteDu: reste };
      return existant.statut === "reprise" ? bloque : rien;
    }
    const rouvert = await tx.challengePrimeVersement.updateMany({
      where: { id: existant.id, statut: existant.statut, motif: MOTIF_COMPLEMENT_RETIRE },
      data: {
        statut: "a_valider",
        motif: null,
        decideeAt: null,
        decideePar: null,
        commissionId: null,
        montantHtCents: reste,
      },
    });
    return { nouveau: rouvert.count === 1 ? existant.id : null, efface: false };
  });
}

/**
 * AVANT versement, le compte a baissé sous un niveau validé : ce qui n'est pas viré descend au total du
 * palier encore atteint, sans aucun avoir. Les compléments du plus haut au plus bas, la première commission
 * en dernier. Ce qui est viré reste acquis. Une ligne déjà sur autofacture est gelée. Sous le verrou.
 */
async function baisserAvantVersement(
  primeId: string,
  du: Palier,
  maintenant: Date,
): Promise<{ baissees: number; bloquees: number }> {
  const motifGel = `${PREFIXE_MOTIF_NIVEAU_A_VERIFIER} le niveau atteint a baissé et la ligne est déjà sur autofacture, ou réglée par un lot commandé.`;
  const fait = await sousVerrouPrime(primeId, async (tx) => {
    const baissees: Array<{ id: string; avantCents: number; apresCents: number }> = [];
    const bloquees: string[] = [];
    const gelees: string[] = [];
    const levees: string[] = [];
    const rien = { baissees, gelees, levees };
    const prime = await tx.challengePrime.findUnique({ where: { id: primeId } });
    if (!prime || prime.statut !== "validee" || !prime.commissionId) return rien;
    if ((prime.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE)) return rien;
    await rangerVersementsAnnules(tx, prime);
    const lignes = (await commissionsDeLaPrime(tx, prime)).filter(
      (l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut),
    );
    const total = lignes.reduce((n, l) => n + (l.commission.montantCents ?? 0), 0);
    // Corrigée à la main : tant que le niveau payé reste atteint, la somme décidée ne bouge pas.
    const tenue = prime.montantCorrigeHtCents != null && du.marche >= (prime.palierRang ?? 1);
    let trop = tenue ? 0 : total - du.montantHtCents;
    // La ligne qui porte déjà la marche atteinte (une par marche). Éteinte, elle reprend la somme baissée :
    // sinon le niveau quitté resterait pris, et ne pourrait plus jamais être payé.
    const place = (
      await tx.challengePrimeVersement.findMany({ where: { primeId, palierRang: du.marche } })
    )[0];
    // Un lot commandé règle la première ligne : la baisser laisserait le fournisseur payé au prix d'avant.
    const lotCommande =
      trop > 0
        ? await tx.challengeRemiseLot.findFirst({
            where: { primeId, statut: "commande" },
            select: { id: true },
          })
        : null;
    for (const l of [...lignes].reverse()) {
      const c = l.commission;
      if (trop <= 0) break;
      if (c.statut === "versee") continue;
      const montant = c.montantCents ?? 0;
      if (c.autofactureNumero || (lotCommande && c.id === prime.commissionId)) {
        bloquees.push(c.id);
        // Suspendue en entier, elle porte déjà ce qui est en trop : les lignes plus basses restent dues.
        trop -= Math.min(trop, montant);
        continue;
      }
      const apres = Math.max(0, montant - trop);
      const u = await tx.commissionApporteur.updateMany({
        where: {
          id: c.id,
          autofactureNumero: null,
          montantCents: montant,
          statut: { in: [...GELABLES] },
        },
        data: apres === 0 ? { statut: "annulee" } : { montantCents: apres },
      });
      if (u.count !== 1) continue;
      trop -= montant - apres;
      baissees.push({ id: c.id, avantCents: montant, apresCents: apres });
      if (!l.versementId) continue;
      // Le versement baisse AVANT la prime : la base refuse un total de versements au-dessus d'elle.
      const eteinte =
        !!place && !(STATUTS_VERSEMENT_ENGAGE as readonly string[]).includes(place.statut);
      const deplacee = apres > 0 && eteinte;
      await tx.challengePrimeVersement.updateMany({
        where: { id: l.versementId },
        data:
          apres === 0 || deplacee
            ? {
                statut: "reprise",
                motif: MOTIF_COMPLEMENT_RETIRE,
                decideeAt: maintenant,
                ...(deplacee ? { commissionId: null } : {}),
              }
            : { montantHtCents: apres, ...(place ? {} : { palierRang: du.marche }) },
      });
      if (deplacee)
        await tx.challengePrimeVersement.updateMany({
          where: { id: place!.id, statut: place!.statut },
          data: {
            statut: "validee",
            motif: null,
            montantHtCents: apres,
            commissionId: c.id,
            decideeAt: maintenant,
          },
        });
    }
    if (baissees.length > 0) {
      const reste = total - baissees.reduce((n, b) => n + b.avantCents - b.apresCents, 0);
      // Une somme déjà virée au-dessus du niveau atteint : la prime porte le rang de ce qui est acquis.
      const rangGarde = Math.max(
        du.marche,
        ...(await commissionsDeLaPrime(tx, prime))
          .filter((l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut))
          .map((l) => l.palierRang ?? 0),
      );
      await tx.challengePrime.updateMany({
        where: { id: primeId, statut: "validee" },
        data: {
          montantHtCents: reste,
          palierRang: reste <= du.montantHtCents ? du.marche : rangGarde,
          // Le montant corrigé à la main suit la baisse : c'est lui que lisent la base et le budget.
          ...(prime.montantCorrigeHtCents != null && reste > 0
            ? { montantCorrigeHtCents: reste }
            : {}),
        },
      });
    }
    for (const id of bloquees) {
      const u = await tx.commissionApporteur.updateMany({
        where: { id, litigeDepuis: null, statut: { in: [...GELABLES] } },
        data: { litigeDepuis: maintenant, litigeMotif: motifGel },
      });
      if (u.count === 1) gelees.push(id);
    }
    if (bloquees.length === 0)
      for (const { commission } of lignes)
        if ((commission.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER)) {
          const u = await tx.commissionApporteur.updateMany({
            where: { id: commission.id, litigeMotif: commission.litigeMotif },
            data: { litigeDepuis: null, litigeMotif: null },
          });
          if (u.count === 1) levees.push(commission.id);
        }
    return rien;
  });
  // Les traces après la transaction : leur échec ne l'annule pas.
  for (const b of fait.baissees)
    await tracerCommission("commission_apporteur.niveau_baisse", b.id, { ...b, primeId });
  for (const id of fait.gelees)
    await tracerCommission("commission_apporteur.suspendue", id, {
      depuis: maintenant.toISOString(),
      motif: motifGel,
      primeId,
    });
  for (const id of fait.levees)
    await tracerCommission("commission_apporteur.suspension_levee", id, {
      leveeLe: maintenant.toISOString(),
      motif: motifGel,
      primeId,
    });
  return { baissees: fait.baissees.length, bloquees: fait.gelees.length };
}

/** Ajuste avant versement, et alerte : une baisse faite, ou une ligne qu'une personne doit traiter. */
async function ajusterALaBaisse(id: string, du: Palier, maintenant: Date): Promise<void> {
  const r = await baisserAvantVersement(id, du, maintenant);
  if (r.baissees === 0 && r.bloquees === 0) return;
  await alerteInterne({
    jobId: `challenge-niveau-baisse-${id}-${r.bloquees ? "bloque-" : ""}${maintenant.getTime()}`,
    code: r.bloquees ? "challenge_niveau_a_verifier" : "challenge_niveau_baisse",
    titre: r.bloquees
      ? "Prime de challenge : une ligne à vérifier avant virement"
      : "Prime de challenge ajustée avant versement",
    message: r.bloquees
      ? "Le niveau atteint a baissé mais une ligne est déjà sur autofacture : elle est suspendue, à traiter à la main."
      : "Le niveau atteint a baissé avant le virement : le montant à virer a été ajusté, sans avoir.",
    cibleType: "challenge_prime",
    cibleId: id,
    niveau: "critique",
    maintenant,
  });
}

/**
 * La prime du mois a monté après un virement : ce qui est viré dépasse ce que cette personne devait toucher,
 * et le total dépasse le niveau publié atteint. Rien n'est repris : alerte seule, une fois par somme.
 */
async function alerterTropVerse(
  prime: PrimeLue & { montantCorrigeHtCents?: number | null },
  garde: Palier,
  publie: Palier,
  primeDuMoisCents: number,
  maintenant: Date,
): Promise<void> {
  if (prime.montantCorrigeHtCents != null || primeDuMoisCents <= 0) return;
  const vire = (await commissionsDeLaPrime(prisma, prime))
    .filter((l) => l.commission.statut === "versee")
    .reduce((n, l) => n + (l.commission.montantCents ?? 0), 0);
  const trop = vire - garde.montantHtCents;
  if (trop <= 0 || vire + primeDuMoisCents <= publie.montantHtCents) return;
  await alerteInterne({
    jobId: `challenge-prime-comprise-trop-verse-${prime.id}-${trop}`,
    code: "challenge_prime_comprise_trop_verse",
    titre: "Challenge de démarrage : plus versé que prévu avec la prime du mois",
    message: `La prime du mois a monté après un virement : le total versé dépasse de ${euros(Math.min(trop, vire + primeDuMoisCents - publie.montantHtCents))} HT. Rien n'est repris automatiquement.`,
    cibleType: "challenge_prime",
    cibleId: prime.id,
    niveau: "critique",
    maintenant,
  });
}

/** Le recompte d'un apporteur, lu au moment du clic de validation (lot J). */
export interface RecomptePrime {
  nbJournees: number;
  atteintLe: string | null;
  preuves: PreuveJournee[];
}

/**
 * Suspendu : seules comptent les Journées facturées ET payées au plus tard le jour de la suspension. Ce
 * qui était gagné reste dû ; ce qui vient après ne compte pas. Non suspendu : tout.
 */
export function acquisesALaSuspension(lues: JourneeLue[], suspenduLe: Date | null): JourneeLue[] {
  if (!suspenduLe) return lues;
  const arret = jourParisDe(suspenduLe);
  return lues.filter(
    (l) =>
      l.jourFacture <= arret && l.payeeIntegralementLe !== null && l.payeeIntegralementLe <= arret,
  );
}

/**
 * Les ventes de tout le réseau, telles que le recompte les compte. Elles dépendent du réseau, pas du
 * challenge : une page qui affiche plusieurs challenges peut les lire une seule fois.
 */
export async function lireVentes(
  avecAutoAchat: boolean,
  avecFormations: boolean,
  paliersActifs: boolean,
): Promise<JourneeLue[]> {
  const toutes = (await lireJournees(avecAutoAchat, avecFormations)).lues;
  // Origine des ventes (allumée avec les paliers), si le règlement du challenge la demande.
  return paliersActifs ? sansFormationsNonConfirmees(await marquerVentesAxion(toutes)) : toutes;
}

/** Refusée ou reprise par une personne : ni le constat ni le franchissement ne la rouvrent. */
export const primeFermeeParUnePersonne = (p: {
  statut: string;
  decideePar: string | null;
}): boolean => p.statut === "reprise" || (p.statut === "refusee" && !!p.decideePar);

/** Le niveau atteint est celui que la personne vient de refuser : rien de neuf à lui signaler. */
export const niveauDejaRefuse = (
  p: { statut: string; palierRang?: number | null },
  marche: number,
): boolean => p.statut === "refusee" && marche <= (p.palierRang ?? 0);

/** Un niveau dû sur une prime fermée ne se perd jamais en silence. Une fois par prime et par niveau. */
export async function alerterNiveauFerme(
  primeId: string,
  marche: number,
  maintenant: Date,
): Promise<void> {
  await alerteInterne({
    jobId: `challenge-niveau-ferme-${primeId}-${marche}`,
    code: "challenge_niveau_regagne",
    titre: "Challenge : un niveau atteint sur une prime fermée",
    message:
      "Une prime refusée ou reprise plus tôt dans la période atteint un niveau : rien ne sera versé seul. À décider sur la page des primes du challenge.",
    cibleType: "challenge_prime",
    cibleId: primeId,
    niveau: "critique",
    maintenant,
  });
}

/**
 * Recompter un apporteur avec la MÊME source et la MÊME règle que le constat, sans rien écrire.
 * Une source manquante ou incomplète LÈVE (le clic refuse, rien n'est validé) ; un apporteur hors
 * du compte rend `{ nbJournees: 0, atteintLe: null, preuves: [] }`.
 */
export async function recompterPrime(
  challenge: {
    /** Sans lui, les décisions à la main sur les Journées ne sont pas lues, et (lot 5-D5) les Journées des
     *  autres primes du même niveau ne sont pas écartées. */
    id?: string;
    prixNetMinimumCents?: number | null;
    debutLe: Date;
    finLe: Date;
    paiementJusquAu: Date | null;
    seuil: number;
    reglement: string;
    statut?: string;
    archiveAt?: Date | null;
    /** Obligatoire : la validation d'une prime compte comme le constat d'un challenge suspendu. */
    suspenduLe: Date | null;
    /** Lot 5-C2 : obligatoires, sinon le recompte au clic ne compterait pas comme le constat. */
    produit: string;
    produitsEligibles: unknown;
    /** Lot 5-B6 : les fenêtres individuelles du challenge (lues avec les paliers allumés seulement). */
    dureeIndividuelleJours?: number | null;
    departAuPlusTotLe?: Date | null;
    entrantsDepuis?: Date | null;
    entrantsJusquAu?: Date | null;
    /** Challenge réservé : la référence, lue ici si l'appelant ne l'a pas attachée. */
    reserveApresId?: string | null;
    reserveApres?: ReglesFenetre | null;
    /** La fenêtre enregistrée sur la prime à sa création : elle ne rétrécit jamais. */
    fenetreEnregistree?: Fenetre | null;
    niveau?: string | null;
    /** Prime créée à la main : les factures de ses pièces seules, sans condition de période. */
    pieces?: readonly string[];
  },
  apporteurId: string,
  /** Prime rétablie par une personne : l'avoir d'une commande mixte est porté sur l'autre prestation. */
  retablie = false,
  /**
   * Ventes déjà lues pour la page (auto-achats marqués, formations comprises, paliers allumés). La
   * validation et le constat ne le passent jamais : ils relisent.
   */
  ventes?: () => Promise<JourneeLue[]>,
): Promise<RecomptePrime> {
  const prixMinimumCents = conditionDePrix(challenge.reglement, challenge.prixNetMinimumCents);
  if (prixMinimumCents === "illisible") {
    const err = new PrixMinimumNonRegle();
    signalerErreurReseau("constat challenge : prix minimum non réglé", err);
    throw err;
  }
  const excluAutoAchat = reglementExclutLAutoAchat(challenge.reglement);
  const paliersActifs = challengesPaliersActifs();
  const produits = paliersActifs ? produitsQuiComptent(challenge) : (["journee-ia"] as const);
  if (!produits) throw new Error("liste des produits du challenge illisible");
  const brutes = acquisesALaSuspension(
    ventes
      ? await ventes()
      : await lireVentes(excluAutoAchat, produits.includes("formation"), paliersActifs),
    challenge.suspenduLe,
  );
  // Les décisions à la main sont propres à CE challenge : posées après la lecture, partagée entre challenges.
  const lues = paliersActifs
    ? appliquerDecisions(brutes, challenge.id ? await lireDecisionsJournees(challenge.id) : [])
    : brutes;
  const periode: Periode = {
    debutLe: jour(challenge.debutLe),
    finLe: finEffectiveDe(challenge),
    paiementJusquAu: challenge.paiementJusquAu ? jour(challenge.paiementJusquAu) : null,
    seuil: challenge.seuil,
    prixMinimumCents,
    excluAutoAchat,
    excluVentesAxion: reglementExclutVentesAxion(challenge.reglement),
    produits,
    parPaiement:
      paliersActifs &&
      naitAuFranchissement({ ...challenge, reserveApresId: challenge.reserveApresId ?? null }),
  };
  const [avecReference] = await chargerReferences([
    { ...challenge, reserveApresId: challenge.reserveApresId ?? null },
  ]);
  const regles = reglesFenetreDe(avecReference!);
  const reserve = !!challenge.reserveApresId;
  const enregistree = challenge.fenetreEnregistree ?? null;
  if (paliersActifs && challenge.id) {
    const tenues = await journeesTenuesAilleurs(
      prisma,
      { id: challenge.id, niveau: challenge.niveau },
      apporteurId,
    );
    // Écartée en partie ici : ce sont d'abord ces Journées-là que l'autre prime tient.
    for (const l of brutes) {
      const n = l.apporteurId === apporteurId ? tenues.get(l.factureId) : undefined;
      if (n === undefined) continue;
      const ici = lues.find((x) => x.apporteurId === apporteurId && x.factureId === l.factureId);
      tenues.set(l.factureId, Math.max(0, n - (l.journees - (ici?.journees ?? 0))));
    }
    periode.prises = new Map([[apporteurId, tenues]]);
  }
  if (challenge.pieces && !reserve) {
    // Prime créée à la main : ses pièces font foi, la période ne s'applique pas.
    Object.assign(periode, { debutLe: "0000-01-01", finLe: "9999-12-31", paiementJusquAu: null });
  } else if (enregistree || ((paliersActifs || reserve) && aDesFenetresIndividuelles(regles))) {
    const signatures = await lireSignatures([apporteurId]);
    const f = reunirFenetres(
      enregistree,
      paliersActifs || !enregistree
        ? fenetreIndividuelle(regles, signatures.get(apporteurId) ?? null)
        : enregistree,
    );
    const bornee = f && bornerALArchivage(f, challenge);
    // Réservé, créée à la main : ses pièces, et seulement celles facturées dans sa période.
    periode.fenetres = new Map([
      [apporteurId, bornee && challenge.pieces ? { ...bornee, paiementJusquAu: null } : bornee],
    ]);
  }
  const pieces = challenge.pieces ? new Set(challenge.pieces) : null;
  const retenues = pieces ? lues.filter((l) => pieces.has(l.numero)) : lues;
  return (
    compterParApporteur(retablie ? retenues.map(avoirSurAutrePrestation) : retenues, periode).get(
      apporteurId,
    ) ?? {
      nbJournees: 0,
      atteintLe: null,
      preuves: [],
    }
  );
}

/** Le compte d'une prime créée à la main : ses seules factures, sans condition de période. */
function compteDesPieces(
  p: { apporteurId: string; preuves: unknown },
  lues: readonly JourneeLue[],
  periode: Periode,
): RecomptePrime | undefined {
  const pieces = journeesDesPreuves(p.preuves);
  const { fenetres: _f, prises: _p, ...regle } = periode;
  return compterParApporteur(
    lues.filter((l) => l.apporteurId === p.apporteurId && pieces.has(l.factureId)),
    { ...regle, debutLe: "0000-01-01", finLe: "9999-12-31", paiementJusquAu: null },
  ).get(p.apporteurId);
}

const STATUTS_PRIME_VIVANTE = ["a_valider", "validee", "a_reprendre"];

/**
 * Les Journées qu'une autre prime VIVANTE du même niveau tient déjà pour cet apporteur. Une vente n'est
 * jamais dans deux : c'est lu au constat comme au clic.
 */
export async function journeesTenuesAilleurs(
  client: Pick<typeof prisma, "challengePrime" | "challengeApporteur">,
  challenge: { id: string; niveau?: string | null | undefined },
  apporteurId: string,
  statuts: readonly string[] = STATUTS_PRIME_VIVANTE,
  sauf: readonly string[] = [],
): Promise<Map<string, number>> {
  const primes = await client.challengePrime.findMany({
    where: { apporteurId, statut: { in: [...statuts] } },
  });
  const autres = primes.filter((p) => p.challengeId !== challenge.id && !sauf.includes(p.id));
  const tenues = new Map<string, number>();
  if (autres.length === 0) return tenues;
  const famille = familleDAttribution(challenge.niveau);
  const niveaux = new Map(
    (
      await client.challengeApporteur.findMany({
        where: { id: { in: autres.map((p) => p.challengeId) } },
        select: { id: true, niveau: true },
      })
    ).map((c) => [c.id, familleDAttribution(c.niveau)]),
  );
  for (const p of autres) {
    if (niveaux.get(p.challengeId) !== famille) continue;
    for (const [f, n] of journeesDesPreuves(p.preuves)) tenues.set(f, (tenues.get(f) ?? 0) + n);
  }
  return tenues;
}

/** Verrou des ventes d'UN apporteur : deux primes différentes ne les prennent jamais ensemble. */
export async function verrouDesVentes(
  tx: Prisma.TransactionClient,
  apporteurId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ventes-challenge:${apporteurId}`}))`;
}

type VentesAEcrire = {
  challenge: { id: string; niveau: string | null };
  prime: { id: string; apporteurId: string; preuves: unknown };
  r: RecomptePrime;
};

/**
 * Les primes VALIDÉES d'UNE personne à qui la répartition vient de donner d'autres ventes (remboursement,
 * complément promis) les écrivent sur elles : sinon le clic sur l'autre challenge les prendrait aussi.
 * ENSEMBLE, sous le verrou des ventes : une à une, deux primes qui échangent une vente s'attendraient pour
 * toujours. Une vente tenue par une prime hors de ce lot, ou une prime changée depuis sa lecture : rien
 * n'est écrit, le prochain passage tranche.
 */
async function ecrireVentesTenues(
  lot: readonly VentesAEcrire[],
  lues: readonly JourneeLue[],
): Promise<void> {
  const texte = (m: ReadonlyMap<string, number>) => JSON.stringify([...m].sort());
  const changees = lot.filter(
    (e) => texte(journeesDesPreuves(e.r.preuves)) !== texte(journeesDesPreuves(e.prime.preuves)),
  );
  if (changees.length === 0) return;
  const { apporteurId } = lot[0]!.prime;
  const perimee = new Error("prime changée depuis sa lecture");
  const ecrit = await prisma
    .$transaction(async (tx) => {
      await verrouDesVentes(tx, apporteurId);
      const relues = await tx.challengePrime.findMany({
        where: { apporteurId, statut: "validee" },
      });
      for (const { prime } of lot) {
        const relue = relues.find((p) => p.id === prime.id);
        if (
          !relue ||
          texte(journeesDesPreuves(relue.preuves)) !== texte(journeesDesPreuves(prime.preuves))
        )
          return false;
      }
      const ids = lot.map((e) => e.prime.id);
      for (const { challenge, r } of lot) {
        const total = await journeesTenuesAilleurs(
          tx,
          challenge,
          apporteurId,
          ["validee", "a_reprendre"],
          ids,
        );
        for (const e of lot)
          if (familleDAttribution(e.challenge.niveau) === familleDAttribution(challenge.niveau))
            for (const [f, n] of journeesDesPreuves(e.r.preuves))
              total.set(f, (total.get(f) ?? 0) + n);
        for (const f of journeesDesPreuves(r.preuves).keys()) {
          const porte = lues.find((l) => l.apporteurId === apporteurId && l.factureId === f);
          if (total.get(f)! > (porte?.journeesDevis ?? porte?.journees ?? 0)) return false;
        }
      }
      for (const { prime, r } of changees) {
        const u = await tx.challengePrime.updateMany({
          where: { id: prime.id, statut: "validee" },
          data: {
            nbJournees: r.nbJournees,
            preuves: r.preuves as unknown as Prisma.InputJsonValue,
          },
        });
        if (u.count !== 1) throw perimee;
      }
      return true;
    })
    .catch((err: unknown) => {
      if (err === perimee) return false;
      throw err;
    });
  if (!ecrit) return;
  for (const { prime, r } of changees)
    await prisma.activityLog
      .create({
        data: {
          adminUserId: null,
          action: "challenge_prime.ventes_tenues",
          targetType: "challenge_prime",
          targetId: prime.id,
          changes: { avant: prime.preuves, apres: r.preuves } as object,
        },
      })
      .catch((err: unknown) => signalerErreurReseau("constat challenge : trace non écrite", err));
}

export type InterruptionConstat = null | "source" | "technique" | "prix_minimum" | "paliers";

/**
 * Commande mixte (Journées et autre prestation) que son avoir fait passer sous le prix minimum. L'avoir est
 * réparti au prorata, mais il peut ne porter que sur l'autre prestation : une personne doit trancher.
 */
function avoirMixteADouter(l: JourneeLue, minimumCents: number): boolean {
  const total = minimumCents * (l.journeesDevis ?? l.journees);
  return (
    l.netJourneesCents !== l.netHtCents &&
    (l.netJourneesCents ?? 0) < total &&
    (l.brutJourneesCents ?? 0) >= total
  );
}

/**
 * L'avoir d'une commande mixte est d'ordinaire réparti au prorata. Sur une prime rétablie, il est porté
 * sur l'autre prestation, SEULEMENT si le reste payé couvre encore toute la part des Journées.
 */
export function avoirSurAutrePrestation(l: JourneeLue): JourneeLue {
  const brut = l.brutJourneesCents;
  if (brut == null || l.netJourneesCents == null) return l;
  if (l.netJourneesCents === l.netHtCents || l.netJourneesCents >= brut || l.netHtCents < brut)
    return l;
  return { ...l, netJourneesCents: brut };
}

export type ChallengeACompter = {
  id: string;
  statut: string;
  archiveAt: Date | null;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  seuil: number;
  reglement: string;
  niveau: string | null;
  version?: number | null;
  primeHtCents?: number;
  prixNetMinimumCents?: number | null;
  produit?: string;
  produitsEligibles?: unknown;
  dureeIndividuelleJours?: number | null;
  departAuPlusTotLe?: Date | null;
  entrantsDepuis?: Date | null;
  entrantsJusquAu?: Date | null;
  suspenduLe: Date | null;
  reserveApresId: string | null;
  reserveApres?: ReglesFenetre | null;
};

/**
 * La répartition des ventes entre les challenges d'un même niveau : challenge → apporteur → facture →
 * Journées qu'il ne doit PAS compter. Vide quand aucun challenge n'ouvre de fenêtre individuelle (les
 * périodes d'un même niveau ne se recoupent alors pas).
 *
 * Une prime validée garde les Journées qui tiennent son niveau (et peut en recevoir d'autres) ; une prime
 * créée à la main ou que ce passage ne peut plus recalculer les garde sans en recevoir ; une prime à valider est redistribuée.
 */
export async function repartirEntreChallenges(
  demandes: ChallengeACompter[],
  lues: readonly JourneeLue[],
  signatures: Map<string, string | null>,
  aujourdhui: string,
  /** Niveaux déjà contrôlés contre l'empreinte publiée (`null` : illisibles ou changés). */
  paliersDe: ReadonlyMap<string, readonly Palier[] | null>,
): Promise<Map<string, Map<string, Map<string, number>>>> {
  const out = new Map<string, Map<string, Map<string, number>>>();
  const challenges = await chargerReferences(demandes);
  if (!challenges.some((c) => aDesFenetresIndividuelles(reglesFenetreDe(c)))) return out;
  const ids = [...new Set(lues.map((l) => l.apporteurId))];
  const manquants = ids.filter((a) => !signatures.has(a));
  for (const [a, le] of await lireSignatures(manquants)) signatures.set(a, le);
  const primes = await prisma.challengePrime.findMany({
    where: { challengeId: { in: challenges.map((c) => c.id) } },
  });
  const ordonnes = [...challenges].sort(
    (a, b) => a.debutLe.getTime() - b.debutLe.getTime() || a.id.localeCompare(b.id),
  );

  // Ce qui est déjà viré reste acquis : une vente de plus ne le paie pas une deuxième fois.
  const vire = new Map<string, number>();
  for (const p of primes) {
    if (p.creeePar || !["validee", "a_reprendre"].includes(p.statut)) continue;
    const lignes = (await commissionsDeLaPrime(prisma, p)).filter(
      (l) => l.commission.statut === "versee",
    );
    vire.set(
      p.id,
      lignes.reduce((n, l) => n + (l.commission.montantCents ?? 0), 0),
    );
  }

  // Une vente commandée hors contrat ne sera jamais payée : elle ne prend la place d'aucune autre.
  const horsContrat = await commandesHorsContrat(lues);
  // Décisions à la main (lot 5-D12), propres à chaque challenge : écartée ici, une vente reste libre pour les
  // autres ; comptée ici, elle y a sa place.
  const vuesPar = new Map<string, JourneeLue[]>();
  for (const c of ordonnes)
    vuesPar.set(c.id, appliquerDecisions(lues, await lireDecisionsJournees(c.id)));

  const comptes = ordonnes.map((c) => {
    const parCommande = reglementRegardeLaCommande(c.reglement);
    const ecartee = (l: JourneeLue) => {
      const motif = horsContrat.get(`${l.apporteurId}:${l.factureId}`);
      return motif === "fini" || (motif === "avant" && parCommande);
    };
    const paliers = paliersDe.get(c.id) ?? null;
    const condition = conditionDePrix(c.reglement, c.prixNetMinimumCents);
    const produits = produitsDuConstat(c, true);
    const regles = reglesFenetreDe(c);
    const fenetres = new Map<string, Fenetre | null>();
    for (const a of ids) {
      const prime = primes.find((p) => p.challengeId === c.id && p.apporteurId === a);
      const f = reunirFenetres(
        prime ? fenetreDeLaPrime(prime) : null,
        fenetreIndividuelle(regles, signatures.get(a) ?? null),
      );
      fenetres.set(a, f && bornerALArchivage(f, c));
    }
    // Un challenge illisible ne reçoit aucune vente : on ne suppose rien de ce qu'il compterait.
    const lisible = !!paliers && !!produits && condition !== "illisible";
    const eligibles = lisible
      ? compterParApporteur(
          acquisesALaSuspension(
            vuesPar.get(c.id)!.filter((l) => !ecartee(l)),
            c.suspenduLe,
          ),
          {
            debutLe: jour(c.debutLe),
            finLe: finEffectiveDe(c),
            paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
            seuil: paliers[0]!.seuil,
            prixMinimumCents: condition,
            excluAutoAchat: reglementExclutLAutoAchat(c.reglement),
            excluVentesAxion: reglementExclutVentesAxion(c.reglement),
            produits,
            fenetres,
          },
        )
      : null;
    return { c, paliers, fenetres, eligibles, ecartees: lues.filter(ecartee) };
  });

  for (const famille of new Set(ordonnes.map((c) => familleDAttribution(c.niveau)))) {
    const groupe = comptes.filter((x) => familleDAttribution(x.c.niveau) === famille);
    if (groupe.length < 2) continue;
    for (const apporteurId of ids) {
      const situations = groupe.map((x) => {
        const prime = primes.find((p) => p.challengeId === x.c.id && p.apporteurId === apporteurId);
        const rouvrable =
          prime?.statut === "refusee" && prime.motif === MOTIF_REFUS_RECOMPTE && !prime.decideePar;
        const vivante = !!prime && STATUTS_PRIME_VIVANTE.includes(prime.statut);
        const fenetre = x.fenetres.get(apporteurId);
        const creation =
          !!fenetre && x.c.paiementJusquAu !== null && aujourdhui <= dernierJourDeCreation(fenetre);
        const validee =
          !!prime && !prime.creeePar && ["validee", "a_reprendre"].includes(prime.statut);
        const libre =
          !prime?.creeePar && creation && (!prime || prime.statut === "a_valider" || rouvrable);
        const eligibles = new Map(
          (x.eligibles?.get(apporteurId)?.preuves ?? []).map((p) => [p.factureId, p.journees]),
        );
        // Ce qu'elle garde quoi qu'il arrive : une prime vivante que la répartition ne refait pas.
        const tenues =
          vivante && !((libre || validee) && !!x.eligibles)
            ? journeesDesPreuves(prime!.preuves)
            : new Map<string, number>();
        // Validée : elle garde de quoi tenir son niveau, avec ce qui compte ENCORE de ses ventes. Le
        // surplus, et une Journée remboursée depuis, ne la retiennent pas.
        const restent = [...journeesDesPreuves(prime?.preuves)].reduce(
          (n, [f, j]) => n + Math.min(j, eligibles.get(f) ?? 0),
          0,
        );
        const seuilValide = x.paliers?.find((q) => q.marche === (prime?.palierRang ?? 1))?.seuil;
        return {
          x,
          eligibles,
          tenues,
          plancher: validee ? Math.min(seuilValide ?? restent, restent) : 0,
          vire: (prime && vire.get(prime.id)) || 0,
          recoit: !!x.eligibles && (validee || libre),
        };
      });
      const prisesPar = new Map<string, number>();
      for (const s of situations)
        for (const [f, n] of s.tenues) prisesPar.set(f, (prisesPar.get(f) ?? 0) + n);
      const candidats = situations.map((s) => ({
        acquis: [...s.tenues.values()].reduce((a, b) => a + b, 0),
        plancher: s.plancher,
        gain: (n: number) =>
          s.recoit ? Math.max(s.vire, palierAtteint(s.x.paliers!, n)?.montantHtCents ?? 0) : 0,
      }));
      const factures = new Set(situations.flatMap((s) => [...s.eligibles.keys()]));
      const lots = [...factures].sort().map((cle) => ({
        cle,
        journees: Math.max(
          0,
          Math.max(...situations.map((s) => s.eligibles.get(cle) ?? 0)) - (prisesPar.get(cle) ?? 0),
        ),
        pour: situations.flatMap((s, i) => (s.recoit && s.eligibles.has(cle) ? [i] : [])),
      }));
      const parts = repartirJournees(candidats, lots);
      situations.forEach((s, i) => {
        const exclues = new Map<string, number>();
        for (const f of new Set([...factures, ...prisesPar.keys()])) {
          const aLui = (s.tenues.get(f) ?? 0) + (parts.get(f)?.[i] ?? 0);
          const reste = (s.eligibles.get(f) ?? 0) - aLui;
          if (reste > 0) exclues.set(f, reste);
        }
        for (const l of s.x.ecartees)
          if (l.apporteurId === apporteurId)
            exclues.set(l.factureId, Math.max(l.journees, l.journeesDevis ?? 0));
        const parApporteur = out.get(s.x.c.id) ?? new Map<string, Map<string, number>>();
        parApporteur.set(apporteurId, exclues);
        out.set(s.x.c.id, parApporteur);
      });
    }
  }
  return out;
}

/** La fenêtre et la durée du challenge, telles que le constat les lit. */
export function reglesDuConstat(c: ChallengeACompter, paliersActifs: boolean): ReglesFenetre {
  const reserve = { reserveApresId: c.reserveApresId, reserveApres: c.reserveApres ?? null };
  return paliersActifs
    ? reglesFenetreDe({ ...c, ...reserve })
    : {
        ...reserve,
        debutLe: jour(c.debutLe),
        finLe: jour(c.finLe),
        paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
      };
}

/**
 * Le COMPTE d'un challenge, en lecture seule : décisions à la main, ventes tenues par une autre prime ou un
 * autre challenge, fenêtre de chacun, suspension et primes rétablies. Une seule définition, lue par le
 * constat et par la simulation de la console (lot 5-C5).
 */
export async function compteDuChallenge(
  demande: ChallengeACompter,
  o: {
    lues: readonly JourneeLue[];
    paliersActifs: boolean;
    seuil: number;
    prixMinimumCents: number | null;
    /** Prix minimum non réglé : une ligne sans prix ne vaut pas un remboursement. */
    illisible: boolean;
    produits: readonly ProduitQuiCompte[];
    prises: ReadonlyMap<string, ReadonlyMap<string, number>>;
    /** Complétée ici avec les contresignatures qui manquent. */
    signatures: Map<string, string | null>;
    existantes: ReadonlyArray<
      Parameters<typeof fenetreDeLaPrime>[0] & { apporteurId: string; motif: string | null }
    >;
  },
) {
  const { lues, paliersActifs, existantes, signatures } = o;
  const c = (await chargerReferences([demande]))[0]!;
  // Décisions à la main de CE challenge (lot 5-D12) : le constat les respecte.
  const luesDuChallenge = paliersActifs
    ? appliquerDecisions(lues, await lireDecisionsJournees(c.id))
    : [...lues];
  const periode: Periode = {
    debutLe: jour(c.debutLe),
    finLe: finEffectiveDe(c),
    paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
    seuil: o.seuil,
    prixMinimumCents: o.prixMinimumCents,
    excluAutoAchat: reglementExclutLAutoAchat(c.reglement),
    excluVentesAxion: reglementExclutVentesAxion(c.reglement),
    produits: o.produits,
    prises: o.prises,
    parPaiement: paliersActifs && naitAuFranchissement(c),
  };
  // Lot 5-B6 : la fenêtre de chaque apporteur, la même à la création et à chaque recompte.
  const regles = reglesDuConstat(c, paliersActifs);
  const periodeCommune = derniereFenetre(regles);
  const fenetres = new Map<string, Fenetre | null>();
  // Lue même réglage éteint : une fenêtre écrite sur une prime reste acquise.
  const enregistrees = existantes.some((p) => fenetreDeLaPrime(p) !== null);
  if (aDesFenetresIndividuelles(regles) || enregistrees) {
    const inconnus = existantes.map((p) => p.apporteurId).filter((a) => !signatures.has(a));
    for (const [id, le] of await lireSignatures(inconnus)) signatures.set(id, le);
    const ids = [...lues.map((l) => l.apporteurId), ...existantes.map((p) => p.apporteurId)];
    for (const id of new Set(ids)) {
      const prime = existantes.find((p) => p.apporteurId === id);
      const f = reunirFenetres(
        prime ? fenetreDeLaPrime(prime) : null,
        fenetreIndividuelle(regles, signatures.get(id) ?? null),
      );
      fenetres.set(id, f && bornerALArchivage(f, c));
    }
    periode.fenetres = fenetres;
  }
  const fenetreDe = (id: string): Fenetre | null => {
    const f = fenetres.get(id);
    return f === undefined ? periodeCommune : f;
  };
  // Prix illisible : un prix de ligne manquant ne vaut pas un remboursement, on prend le net entier.
  const acquises = acquisesALaSuspension(luesDuChallenge, c.suspenduLe);
  const comptes = compterParApporteur(
    o.illisible
      ? acquises.map((l) => ({ ...l, netJourneesCents: l.netJourneesCents ?? l.netHtCents }))
      : acquises,
    periode,
  );
  // Primes rétablies par une personne : leur compte porte l'avoir mixte sur l'autre prestation.
  const retablies = new Set(
    existantes.filter((p) => estPrimeRetablie(p.motif)).map((p) => p.apporteurId),
  );
  if (retablies.size > 0 && !o.illisible) {
    const corriges = compterParApporteur(
      acquises.map((l) => (retablies.has(l.apporteurId) ? avoirSurAutrePrestation(l) : l)),
      periode,
    );
    for (const id of retablies) {
      const r = corriges.get(id);
      if (r) comptes.set(id, r);
    }
  }
  return { luesDuChallenge, periode, regles, fenetres, fenetreDe, acquises, comptes };
}

/** Le constat de tous les challenges publiés dans leur fenêtre. Ne lève pas : une table absente = rien. */
export async function constaterChallenges(
  maintenant: Date,
  options: { challengeId?: string } = {},
): Promise<number> {
  return (await constaterChallengesAvecEtat(maintenant, options)).creees;
}

/** Réglage des paliers éteint : les Journées IA seules, la liste du challenge n'est pas lue. */
export function produitsDuConstat(
  c: { produit?: string; produitsEligibles?: unknown },
  paliersActifs: boolean,
): readonly ProduitQuiCompte[] | null {
  if (!paliersActifs) return ["journee-ia"];
  return produitsQuiComptent({
    produit: c.produit ?? "journee-ia",
    produitsEligibles: c.produitsEligibles,
  });
}

/**
 * Les niveaux et la règle lus sont-ils ceux de l'empreinte posée à la publication ? Lu par le constat et
 * par la validation d'une prime : l'un ne doit pas payer ce que l'autre refuse de recompter.
 */
export function niveauxPubliesIntacts(
  f: Pick<
    Prisma.ChallengeApporteurGetPayload<object>,
    | "titre"
    | "debutLe"
    | "finLe"
    | "paiementJusquAu"
    | "produit"
    | "produitsEligibles"
    | "critere"
    | "seuil"
    | "primeHtCents"
    | "reglement"
    | "affiche"
    | "reglementSha256"
    | "reserveApresId"
  >,
  paliers: readonly Palier[],
): boolean {
  return verifierEmpreinteChallenge(
    {
      titre: f.titre,
      debutLe: jour(f.debutLe),
      finLe: jour(f.finLe),
      paiementJusquAu: f.paiementJusquAu ? jour(f.paiementJusquAu) : null,
      produit: f.produit as "journee-ia",
      critere: f.critere as "facturees_dans_la_periode",
      seuil: f.seuil,
      primeHtCents: f.primeHtCents,
      reglement: f.reglement,
      affiche: afficheDepuisBase(f.affiche),
      produitsEligibles: f.produitsEligibles,
      reglementSha256: f.reglementSha256,
      reserveApresId: f.reserveApresId,
    },
    [...paliers],
  );
}

/**
 * Même constat que `constaterChallenges`, mais dit si le passage a été interrompu (source manquante
 * ou erreur) : la console ne doit pas annoncer un succès quand rien n'a été constaté.
 */
export async function constaterChallengesAvecEtat(
  maintenant: Date,
  options: { challengeId?: string } = {},
): Promise<{ creees: number; interrompu: InterruptionConstat }> {
  let creees = 0;
  let interrompu: InterruptionConstat = null;
  try {
    const aujourdhui = jourParisDe(maintenant);
    // Publiés, et archivés APRÈS leur premier jour : archiver ne retire aucun droit déjà né.
    const paliersActifs = challengesPaliersActifs();
    const lus = await prisma.challengeApporteur.findMany({
      // `publieAt` : un brouillon mis à l'écart porte aussi « archive », mais n'a jamais rien promis.
      where: { statut: { in: ["publie", "archive"] }, publieAt: { not: null } },
      // Seuls les champs lus : sans `select`, Prisma demande aussi les colonnes d'annonce et d'affiche, et le
      // constat des primes échouerait (P2022) sur une base pas encore migrée.
      select: {
        id: true,
        statut: true,
        archiveAt: true,
        debutLe: true,
        finLe: true,
        paiementJusquAu: true,
        seuil: true,
        reglement: true,
        niveau: true,
        suspenduLe: true,
        // Colonnes des paliers lues SEULEMENT quand ils sont allumés : éteint, rien ne change.
        ...(paliersActifs
          ? {
              // Réservé : tout challenge réservé a un niveau, il n'est donc pas lu paliers éteints.
              reserveApresId: true,
              version: true,
              reglementSha256: true,
              primeHtCents: true,
              produit: true,
              produitsEligibles: true,
              prixNetMinimumCents: true,
              dureeIndividuelleJours: true,
              departAuPlusTotLe: true,
              entrantsDepuis: true,
              entrantsJusquAu: true,
            }
          : {}),
      },
    });
    const aCompter = lus.filter(
      (c) =>
        // Niveaux éteints : un challenge à niveaux n'est ni constaté, ni recompté, ni ajusté.
        (paliersActifs || (c.niveau ?? null) === null || c.niveau === "cooptation") &&
        challengeConstatable({
          debutLe: jour(c.debutLe),
          finLe: jour(c.finLe),
          statut: c.statut,
          archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
        }),
    );
    const constatables = await chargerReferences(
      aCompter.map((c) => ({ ...c, reserveApresId: c.reserveApresId ?? null })),
    );
    const challenges = constatables.filter(
      (c) => options.challengeId === undefined || c.id === options.challengeId,
    );
    const reglesDe = (c: (typeof challenges)[number]) => reglesDuConstat(c, paliersActifs);
    // La période la plus tardive du challenge : sans fenêtre individuelle, c'est la période publiée.
    const periodeDe = (c: (typeof challenges)[number]) => derniereFenetre(reglesDe(c));
    // La CRÉATION des primes reste limitée à la fenêtre de création (fenêtre de constat + rattrapage),
    // jugée apporteur par apporteur ; le RECOMPTE des primes existantes continue (un remboursement peut
    // suivre la validation).
    // Un challenge de présentation ne compte pas les Journées de son bénéficiaire : ce constat ne touche
    // jamais à ses primes, paliers allumés ou non.
    const aConstater = challenges.filter(
      (c) =>
        niveauDe(c) !== "cooptation" &&
        (aujourdhui > jour(c.finLe) ||
          // Avec une durée individuelle, des fenêtres finissent avant la fin du challenge.
          (!!reglesDe(c).dureeIndividuelleJours && aujourdhui > jour(c.debutLe)) ||
          // Lot 5-E4 : la Carte de l'année se constate en cours de période.
          (paliersActifs && naitAuFranchissement(c) && aujourdhui >= jour(c.debutLe))),
    );
    if (aConstater.length === 0) return { creees: 0, interrompu };
    // Lot 5-D5 : la répartition des ventes regarde aussi les challenges que ce passage ne constate pas
    // (pas encore finis, ou hors de la relance d'UN seul challenge).
    const aLire = paliersActifs
      ? constatables.filter((c) => niveauDe(c) !== "cooptation")
      : aConstater;
    let paliersDe = new Map<string, readonly Palier[] | null>();
    // Réservé dont la référence ou le règlement ne concorde plus : aucune prime, une alerte.
    const reservesRefuses = new Set<string>();
    if (paliersActifs) {
      const aPaliers = aLire.map((c) => ({
        id: c.id,
        version: c.version ?? null,
        niveau: c.niveau ?? null,
        seuil: c.seuil,
        primeHtCents: c.primeHtCents!,
      }));
      await rattraperPaliers(aPaliers);
      paliersDe = await lirePaliers(aPaliers);
      // Les niveaux doivent être ceux de l'empreinte posée à la publication. Le NOMBRE de lignes restantes ne
      // décide pas : il n'en reste qu'une si les autres ont été effacées. D'avant les niveaux : rien ne change.
      const aVerifier = aPaliers
        .filter(
          (c) => c.version !== null || c.niveau !== null || (paliersDe.get(c.id)?.length ?? 0) > 1,
        )
        .map((c) => c.id);
      const figes = aVerifier.length
        ? await prisma.challengeApporteur.findMany({ where: { id: { in: aVerifier } } })
        : [];
      for (const f of figes)
        if (!niveauxPubliesIntacts(f, paliersDe.get(f.id) ?? [])) paliersDe.set(f.id, null);
      for (const c of aLire)
        if (refusDuReserve(c, c.reserveApres)) {
          reservesRefuses.add(c.id);
          paliersDe.set(c.id, null);
        }
    }
    let lues: JourneeLue[];
    let nonReconnues: JourneeNonReconnue[];
    try {
      ({ lues, nonReconnues } = await lireJournees(
        aLire.some((c) => reglementExclutLAutoAchat(c.reglement)),
        paliersActifs && aLire.some((c) => produitsDuConstat(c, true)?.includes("formation")),
      ));
      if (paliersActifs) lues = await sansFormationsNonConfirmees(await marquerVentesAxion(lues));
    } catch (err) {
      if (tableAbsente(err)) return { creees, interrompu };
      interrompu = "source";
      signalerErreurReseau("constat challenge : source manquante", err);
      await alerteInterne({
        jobId: `challenge-constat-interrompu-${aujourdhui}`,
        code: "challenge_constat_interrompu",
        titre: "Constat des challenges interrompu",
        message:
          "Constat interrompu, source manquante : une lecture a échoué ou rendu une carte incomplète. Aucune prime n'a été modifiée. " +
          (aConstater.some(
            (c) =>
              fenetreDeCreation(periodeDe(c), aujourdhui) &&
              aujourdhui >= dernierJourDeCreation(periodeDe(c)),
          )
            ? "C'est le DERNIER jour de la fenêtre : aucun passage automatique ne suivra, utilisez le bouton « Relancer le constat » sur la page des primes du challenge."
            : "Le prochain passage recommence."),
        cibleType: "challenge",
        cibleId: aConstater[0]!.id,
        niveau: "critique",
        maintenant,
      });
      return { creees, interrompu };
    }
    // Lot 5-B6 : les contresignatures, seulement si un challenge ouvre des fenêtres individuelles.
    const signatures = aConstater.some((c) => aDesFenetresIndividuelles(reglesDe(c)))
      ? await lireSignatures([...new Set(lues.map((l) => l.apporteurId))])
      : new Map<string, string | null>();
    // Lot 5-D5 : quand deux périodes du même niveau se recoupent (entrants), chaque vente est donnée à
    // UN challenge avant tout calcul de prime.
    const prises = paliersActifs
      ? await repartirEntreChallenges(aLire, lues, signatures, aujourdhui, paliersDe)
      : new Map<string, Map<string, Map<string, number>>>();
    // Écrites après la boucle, toutes ensemble pour une même personne.
    const aEcrire = new Map<string, VentesAEcrire[]>();
    for (const c of aConstater) {
      const produits = produitsDuConstat(c, paliersActifs);
      if (!produits) {
        // Ni création ni recompte : sans la liste, on ne sait pas ce qui compte.
        interrompu = "technique";
        await alerteInterne({
          jobId: `challenge-produits-illisibles-${c.id}-${aujourdhui}`,
          code: "challenge_produits_illisibles",
          titre: "Challenge : liste des produits illisible",
          message:
            "La liste des produits qui comptent pour ce challenge ne se lit pas : aucune prime n'est créée ni recalculée. À corriger sur le challenge.",
          cibleType: "challenge",
          cibleId: c.id,
          niveau: "critique",
          maintenant,
        });
        continue;
      }
      const paliers = paliersActifs ? (paliersDe.get(c.id) ?? null) : null;
      const sansPaliers = paliersActifs && paliers === null;
      if (reservesRefuses.has(c.id)) {
        interrompu = "paliers";
        await alerteInterne({
          jobId: `challenge-reserve-reference-${c.id}`,
          code: "challenge_reserve_reference",
          titre: "Challenge réservé : « Premiers pas » introuvable ou différent",
          message:
            "Le challenge « Premiers pas » de référence manque, ou le règlement ne dit pas la même durée ou la même date que lui : aucune prime n'est créée ni complétée (une prime validée dont les commandes sont remboursées est tout de même mise à reprendre).",
          cibleType: "challenge",
          cibleId: c.id,
          niveau: "critique",
          maintenant,
        });
      } else if (sansPaliers) {
        // Ni création ni recompte. Seule exception, comme pour le prix : une prime validée repassée sous le
        // seuil du challenge (sa première marche) est à reprendre, quels que soient les autres paliers.
        interrompu = "paliers";
        await alerteInterne({
          jobId: `challenge-paliers-illisibles-${c.id}-${aujourdhui}`,
          code: "challenge_paliers_illisibles",
          titre: "Challenge : paliers illisibles",
          message:
            "Les paliers de ce challenge ne se lisent pas (absents, incomplets, en double, non croissants, premier palier différent du seuil et de la prime du challenge, ou changés depuis la publication) : aucune prime n'est créée ni recalculée (une prime validée dont les commandes sont remboursées est tout de même mise à reprendre).",
          cibleType: "challenge",
          cibleId: c.id,
          niveau: "critique",
          maintenant,
        });
      }
      // Avec des paliers, le premier palier est le seuil d'entrée.
      const seuil = paliers ? paliers[0]!.seuil : c.seuil;
      const condition = conditionDePrix(c.reglement, c.prixNetMinimumCents);
      const illisible = condition === "illisible";
      if (illisible) {
        // Ni création ni recompte. Seule exception : une prime validée qui reste sous le seuil même
        // avec un minimum d'un centime (remboursement) est à reprendre, quel que soit le vrai minimum.
        interrompu = "prix_minimum";
        signalerErreurReseau(
          "constat challenge : prix minimum non réglé",
          new Error("prix minimum d'une Journée non réglé"),
        );
        await alerteInterne({
          jobId: `challenge-prix-minimum-absent-${c.id}-${aujourdhui}`,
          code: "challenge_prix_minimum_absent",
          titre: "Challenge : prix minimum non réglé sur le serveur",
          message:
            "Le règlement de ce challenge demande un prix minimum par Journée, mais le réglage du serveur est absent, illisible ou différent du montant écrit dans le règlement : aucune prime n'est créée ni recalculée (une prime validée dont les commandes sont remboursées est tout de même mise à reprendre). Poser le réglage sur le site et sur le worker.",
          cibleType: "challenge",
          cibleId: c.id,
          niveau: "critique",
          maintenant,
        });
      }
      const prixMinimumCents = illisible ? 1 : condition;
      const bloque = illisible || sansPaliers;
      const existantes = await prisma.challengePrime.findMany({ where: { challengeId: c.id } });
      // Les niveaux d'UNE personne : ceux publiés, sauf si le règlement y comprend la prime d'un mois.
      const lus = new Map<string, Promise<NiveauxLus>>();
      const niveauxPour = (
        apporteurId: string,
        prime: { id: string; palierRang?: number | null } | null,
        nbJournees: number,
      ): Promise<NiveauxLus> => {
        // La réponse dépend de la prime et du compte reçus, pas seulement de la personne.
        const cle = `${apporteurId}:${prime?.id ?? ""}:${prime?.palierRang ?? ""}:${nbJournees}`;
        const deja =
          lus.get(cle) ??
          lireNiveauxDeLaPersonne({
            challenge: {
              id: c.id,
              version: c.version ?? null,
              niveau: c.niveau ?? null,
              seuil: c.seuil,
              primeHtCents: c.primeHtCents!,
              reglement: c.reglement,
            },
            publies: paliers!,
            apporteurId,
            prime,
            nbJournees,
            maintenant,
            recompter: recompterPrime,
          });
        lus.set(cle, deja);
        return deja;
      };
      const { luesDuChallenge, periode, regles, fenetres, fenetreDe, acquises, comptes } =
        await compteDuChallenge(c, {
          lues,
          paliersActifs,
          seuil,
          prixMinimumCents,
          illisible,
          produits,
          prises: prises.get(c.id) ?? new Map(),
          signatures,
          existantes,
        });
      // Réservé : la période écrite sur la prime reste ; si le calcul du jour dit autre chose, on prévient.
      if (c.reserveApresId && !reservesRefuses.has(c.id)) {
        for (const p of existantes) {
          const ecrite = p.creeePar ? null : fenetreDeLaPrime(p);
          if (!ecrite) continue;
          const calculee = fenetreIndividuelle(regles, signatures.get(p.apporteurId) ?? null);
          const bornee = calculee && bornerALArchivage(calculee, c);
          if (bornee && bornee.debutLe === ecrite.debutLe && bornee.finLe === ecrite.finLe)
            continue;
          await alerteInterne({
            jobId: `challenge-reserve-periode-${p.id}`,
            code: "challenge_reserve_periode",
            titre: "Challenge réservé : la période d'une personne a changé",
            message:
              "La période écrite sur cette prime n'est plus celle que donnent sa contresignature et « Premiers pas ». Rien n'est modifié : à vérifier.",
            cibleType: "challenge_prime",
            cibleId: p.id,
            niveau: "critique",
            maintenant,
          });
        }
      }
      const creationOuverte = (id: string) => {
        const f = fenetreDe(id);
        if (paliersActifs && naitAuFranchissement(c))
          return !!f && creationCarteOuverte(f, aujourdhui);
        // Entrants : leur fin recule, jamais le jour où une prime déjà gagnée peut naître (fin publiée).
        const finie = regles.dureeIndividuelleJours ? f?.finLe : regles.finLe;
        return !!f && aujourdhui > finie! && aujourdhui <= dernierJourDeCreation(f);
      };
      if (aujourdhui === lendemainDe(dernierJourDeCreation(periodeDe(c))) && c.paiementJusquAu) {
        await alerteInterne({
          jobId: `challenge_rattrapage_clos-${c.id}`,
          code: "challenge_rattrapage_clos",
          titre: "Challenge : délai de rattrapage des primes terminé",
          message:
            "Le délai pendant lequel une prime pouvait encore être créée est terminé : aucune nouvelle prime ne sera créée pour ce challenge.",
          cibleType: "challenge",
          cibleId: c.id,
          maintenant,
        });
      }
      if (typeof condition === "number") {
        for (const l of luesDuChallenge) {
          if (periode.excluAutoAchat && l.autoAchat) continue;
          if (periode.excluVentesAxion && l.origineAxion) continue;
          const f = fenetres.get(l.apporteurId);
          if (f === null || !journeeCompte({ ...l, ...periode, ...f })) continue;
          if (!avoirMixteADouter(l, condition)) continue;
          await alerteInterne({
            jobId: `challenge-avoir-commande-mixte-${c.id}-${l.factureId}-${l.netHtCents}`,
            code: "challenge_avoir_commande_mixte",
            titre: "Challenge : avoir à vérifier sur une commande mixte",
            message:
              "Un avoir sur une commande qui mêle des Journées et une autre prestation fait passer les Journées sous le prix minimum. Vérifier ce que l'avoir rembourse.",
            cibleType: "facture",
            cibleId: l.factureId,
            niveau: "critique",
            maintenant,
          });
        }
      }
      // F6 : les Journées IA facturées pendant le challenge mais non reconnues, signalées une fois.
      for (const n of nonReconnues) {
        if (n.jourFacture < periode.debutLe || n.jourFacture > periode.finLe) continue;
        await alerteInterne({
          jobId: `challenge_journee_${n.motif}-${n.cibleId}`,
          code: `challenge_journee_${n.motif}`,
          titre: "Challenge : une Journée IA facturée n'est pas comptée",
          message:
            "Une Journée IA facturée pendant un challenge n'est pas comptée : la case « Journée IA » du devis n'est pas cochée (ou la facture n'a pas de devis). Elle ne compte ni pour la commission Journée IA ni pour le challenge. À corriger sur le devis si c'est une erreur.",
          cibleType: n.motif === "sans_devis" ? "facture" : "devis",
          cibleId: n.cibleId,
          maintenant,
        });
      }
      const carte = paliersActifs && naitAuFranchissement(c);
      if (
        c.paiementJusquAu === null &&
        (carte
          ? creationCarteOuverte(periodeDe(c), aujourdhui)
          : fenetreDeCreation(periodeDe(c), aujourdhui))
      ) {
        // Règle publiée sans date limite de paiement : une vente payée après le lendemain de la fin serait
        // perdue en silence. On ne crée rien : décision de Will (cf. plan fiche 2464, lot I).
        await alerteInterne({
          jobId: `challenge-sans-date-limite-${c.id}`,
          code: "challenge_sans_date_limite",
          titre: "Challenge sans date limite de paiement : constat suspendu",
          message:
            "Le règlement publié n'a pas de date limite de paiement : aucune prime n'est créée. Décision de Will nécessaire.",
          cibleType: "challenge",
          cibleId: c.id,
          niveau: "critique",
          maintenant,
        });
      }
      // Les dossiers d'essai ne gagnent aucune prime (même filtre que l'annonce).
      const gagnants = [...comptes]
        .filter(([id, r]) => creationOuverte(id) && seuilAtteint(r.nbJournees, seuil))
        .map(([id]) => id);
      const essais = gagnants.length > 0 ? await idsDossiersEssai(gagnants) : new Set<string>();
      const donneesDe = (r: RecomptePrime, du: ReturnType<typeof palierDu>) => ({
        nbJournees: r.nbJournees,
        atteintLe: new Date(`${du?.atteintLe ?? r.atteintLe}T00:00:00.000Z`),
        preuves: r.preuves as unknown as Prisma.InputJsonValue,
        // Le palier le plus haut atteint et son montant TOTAL, avec la version qui les fonde.
        ...(du
          ? {
              palierRang: du.palier.marche,
              montantHtCents: du.palier.montantHtCents,
              versionReglement: c.version ?? 1,
              empreinteReglement: c.reglementSha256 ?? null,
            }
          : {}),
      });
      /**
       * Écrit le recompte d'une prime encore à décider. Montant corrigé à la main : le montant n'est
       * plus jamais réécrit (la condition le tient même si la correction arrive pendant ce passage).
       */
      const ecrireRecompte = async (
        prime: { id: string; montantCorrigeHtCents?: number | null },
        where: Prisma.ChallengePrimeWhereInput,
        data: ReturnType<typeof donneesDe> & Prisma.ChallengePrimeUpdateManyMutationInput,
      ): Promise<{ count: number }> => {
        const { montantHtCents, ...sansMontant } = data;
        const corrigee = prime.montantCorrigeHtCents != null;
        const proteger = !corrigee && montantHtCents !== undefined && paliersActifs;
        const r = await prisma.challengePrime.updateMany({
          where: {
            id: prime.id,
            ...where,
            ...(proteger ? { montantCorrigeHtCents: null } : {}),
          },
          data: corrigee ? sansMontant : data,
        });
        if (r.count > 0 || !proteger) return r;
        return prisma.challengePrime.updateMany({
          where: { id: prime.id, ...where },
          data: sansMontant,
        });
      };
      for (const [apporteurId, r] of comptes) {
        if (bloque) break;
        if (c.paiementJusquAu === null) break; // création suspendue (alerte plus haut)
        if (!creationOuverte(apporteurId)) continue;
        if (!seuilAtteint(r.nbJournees, seuil) || r.atteintLe === null) continue;
        if (essais.has(apporteurId)) continue;
        const prime = existantes.find((p) => p.apporteurId === apporteurId);
        // Créée à la main sur pièces : le constat n'y touche jamais.
        if (prime?.creeePar) continue;
        const personne = paliers
          ? await niveauxPour(apporteurId, prime ?? null, r.nbJournees)
          : null;
        const comprise = !!personne && personne.comprise.etat !== "sans_objet";
        const du = personne ? palierDu(personne.pourVerser, r) : null;
        // Aucun niveau à verser aujourd'hui : rien ne naît au montant publié.
        if (comprise && !du) continue;
        // Carte de l'année et Premiers pas : une décision prise plus tôt dans la période ferme la prime. Le
        // constat ne la rouvre pas, mais un niveau dû ne se perd jamais en silence. Une fois par prime et niveau.
        if (
          (carte || (paliersActifs && niveauDe(c) === "demarrage")) &&
          du &&
          prime &&
          primeFermeeParUnePersonne(prime) &&
          !niveauDejaRefuse(prime, du.palier.marche)
        )
          await alerterNiveauFerme(prime.id, du.palier.marche, maintenant);
        // La fenêtre propre est écrite avec la prime : création, validation et reprise lisent la même.
        const propre = aDesFenetresIndividuelles(regles) ? fenetres.get(apporteurId) : null;
        const donnees = {
          // Comprise : le niveau d'une prime corrigée à la main ne bouge pas non plus.
          ...donneesDe(r, comprise && prime?.montantCorrigeHtCents != null ? null : du),
          ...(propre
            ? {
                fenetreDebutLe: dateDuJour(propre.debutLe),
                fenetreFinLe: dateDuJour(propre.finLe),
                fenetrePaiementJusquAu: propre.paiementJusquAu
                  ? dateDuJour(propre.paiementJusquAu)
                  : null,
              }
            : {}),
        };
        try {
          if (!prime) {
            const nouvelle = await prisma.challengePrime.create({
              data: { challengeId: c.id, apporteurId, statut: "a_valider", ...donnees },
            });
            creees += 1;
            const f = fenetreDe(apporteurId)!;
            if (aujourdhui > lendemainDe(f.paiementJusquAu ?? f.finLe)) {
              await alerteInterne({
                jobId: `challenge-prime-rattrapage-${nouvelle.id}`,
                code: "challenge_prime_rattrapage",
                titre: "Prime de challenge créée en rattrapage",
                message:
                  "Une prime a été créée après la fenêtre normale de constat (passage manqué ou interrupteur allumé en retard). Elle attend votre validation comme les autres.",
                cibleType: "challenge_prime",
                cibleId: nouvelle.id,
                maintenant,
              });
            }
          } else if (prime.statut === "a_valider") {
            // Conditionnelle : une prime validée ou refusée entre-temps garde son palier et son montant.
            await ecrireRecompte(prime, { statut: "a_valider" }, donnees);
          } else if (
            prime.statut === "refusee" &&
            prime.motif === MOTIF_REFUS_RECOMPTE &&
            !prime.decideePar
          ) {
            // Refus posé par le constat (aucune personne ne l'a décidé) et compte remonté. L'écriture
            // reprend ces trois conditions : une décision arrivée entre-temps n'est pas écrasée.
            const rouverte = await ecrireRecompte(
              prime,
              { statut: "refusee", motif: MOTIF_REFUS_RECOMPTE, decideePar: null },
              { statut: "a_valider", motif: null, decideeAt: null, ...donnees },
            );
            if (rouverte.count === 1)
              await alerteInterne({
                jobId: `challenge-prime-rouverte-${prime.id}-${maintenant.getTime()}`,
                code: "challenge_prime_rouverte",
                titre: "Prime de challenge de nouveau à valider",
                message:
                  "Le compte d'une prime refusée automatiquement est remonté au-dessus du seuil : elle est de nouveau à valider.",
                cibleType: "challenge_prime",
                cibleId: prime.id,
                maintenant,
              });
          }
        } catch (err) {
          // P2002 : une prime existe déjà sur cette période (deux constats en même temps) — rien à signaler.
          if ((err as { code?: string } | null)?.code === "P2002") continue;
          // Même cas, vu par le déclencheur de la base avant l'unicité : la prime est là, posée par l'autre passage.
          if (
            !prime &&
            (await prisma.challengePrime
              .findFirst({ where: { challengeId: c.id, apporteurId } })
              .catch(() => null))
          )
            continue;
          // Tout autre refus : le constat est interrompu (la console ne doit pas annoncer un succès),
          // mais la boucle continue pour les autres apporteurs.
          interrompu = "technique";
          signalerErreurReseau("constat challenge : prime refusée", err);
          await alerteInterne({
            jobId: `challenge-prime-refusee:${c.id}:${apporteurId}`,
            code: "challenge_prime_refusee",
            titre: "Prime de challenge refusée par la base",
            message:
              "La base a refusé une prime de challenge (déjà une prime sur cette période ?). À vérifier dans la console.",
            cibleType: "challenge",
            cibleId: c.id,
            maintenant,
          });
        }
      }
      // Un complément n'est dû que pour un palier franchi pendant que le contrat courait.
      const validees = paliers
        ? existantes.filter((p) => p.statut === "validee" || p.statut === "a_reprendre")
        : [];
      const fiches = new Map(
        validees.length === 0
          ? []
          : (
              await prisma.apporteurReseau.findMany({
                where: { id: { in: validees.map((p) => p.apporteurId) } },
                select: { id: true, signeParSocieteAt: true, resilieAt: true, effaceLe: true },
              })
            ).map((a) => [a.id, a] as const),
      );
      // Une prime dont le recompte retombe sous le seuil (remboursement) : validée → à reprendre ;
      // à valider → refusée avec un motif automatique (le lot J ne validera pas une prime qui n'est plus due).
      for (const lue of existantes) {
        let p = lue;
        // Une erreur sur une personne n'arrête jamais le constat des suivantes.
        try {
          if (p.statut !== "validee" && p.statut !== "a_valider" && p.statut !== "a_reprendre")
            continue;
          // Créée à la main : jamais montée ni refusée par le constat. Validée, ses pièces doivent encore
          // compter : un client remboursé avant le virement la fait baisser ou la met à reprendre.
          if (p.creeePar && p.statut === "a_valider") continue;
          if (bloque && p.statut !== "validee") continue;
          const brut = p.creeePar
            ? compteDesPieces(
                p,
                // Rétablie par une personne : l'avoir mixte va sur l'autre prestation, comme au clic.
                estPrimeRetablie(p.motif) ? acquises.map(avoirSurAutrePrestation) : acquises,
                periode,
              )
            : comptes.get(p.apporteurId);
          // Prime validée : le même compte qu'à la validation (contrat au jour de la commande).
          const r =
            brut && p.statut !== "a_valider"
              ? await recompteDeLaPrimeValidee(brut, p.apporteurId, c.reglement, seuil)
              : brut;
          const auDessus = !!r && seuilAtteint(r.nbJournees, seuil);
          if (p.statut === "a_reprendre") {
            // Le compte est remonté avant toute décision : la prime est de nouveau due, le gel automatique
            // (et lui seul) est levé.
            if (!auDessus) continue;
            await remettreValidee(p.id, maintenant);
            // Le compte est peut-être remonté à un niveau PLUS BAS : la somme s'ajuste dans ce même passage,
            // sinon l'ancien total partirait en autofacture d'ici au suivant.
            const relue = await prisma.challengePrime.findUnique({ where: { id: p.id } });
            if (relue?.statut !== "validee") continue;
            p = relue;
          }
          if (auDessus) {
            // Une prime validée et due ne garde pas un gel automatique (compte remonté pendant un
            // passage en retard) : lui seul est levé.
            if (p.statut === "validee" && !bloque) {
              await leverGelPrime(p, maintenant);
              if (prises.has(c.id) && !p.creeePar)
                aEcrire.set(p.apporteurId, [
                  ...(aEcrire.get(p.apporteurId) ?? []),
                  { challenge: c, prime: p, r: r! },
                ]);
              const fiche = fiches.get(p.apporteurId);
              // Le niveau franchi pendant le contrat, comme à la validation.
              const vu =
                paliers && r && fiche
                  ? await preuvesSousContrat(r, fiche, c.reglement, seuil)
                  : null;
              const personne = vu ? await niveauxPour(p.apporteurId, p, r!.nbJournees) : null;
              const couvert = (liste: readonly Palier[]) =>
                vu ? (paliersCouverts(liste, vu.preuves, vu.contrat).at(-1)?.palier ?? null) : null;
              const garde = personne ? couvert(personne.pourGarder) : null;
              const atteint = personne ? couvert(personne.pourVerser) : null;
              if (garde) await ajusterALaBaisse(p.id, garde, maintenant);
              if (garde && personne!.comprise.etat === "lue")
                await alerterTropVerse(
                  p,
                  garde,
                  couvert(paliers!)!,
                  personne!.comprise.primeHtCents,
                  maintenant,
                );
              if (paliers && c.paiementJusquAu && !p.creeePar) {
                const { nouveau, efface, regagne, corrigee, resteDu } = await ajusterComplement(
                  p.id,
                  atteint,
                  !!fiche?.effaceLe,
                  maintenant,
                );
                if (resteDu && personne?.comprise.etat === "lue")
                  // Sans date : une seule fois par prime et par somme.
                  await alerteInterne({
                    jobId: `challenge-prime-comprise-reste-du-${p.id}-${resteDu}`,
                    code: "challenge_prime_comprise_reste_du",
                    titre: "Challenge de démarrage : une somme reste due",
                    message: `Un complément est déjà engagé à ce niveau et il manque encore ${euros(resteDu)} HT : aucun second complément ne peut être créé. À régler à la main.`,
                    cibleType: "challenge_prime",
                    cibleId: p.id,
                    niveau: "critique",
                    maintenant,
                  });
                if (nouveau)
                  await alerteInterne({
                    jobId: `challenge-complement-${nouveau}-${maintenant.getTime()}`,
                    code: "challenge_complement_a_valider",
                    titre: "Prime de challenge : un complément à valider",
                    message:
                      "Un niveau plus haut est atteint après la validation : un complément (la différence, pas une somme) attend votre validation.",
                    cibleType: "challenge_prime",
                    cibleId: p.id,
                    maintenant,
                  });
                if (corrigee)
                  // Sans date : une seule fois par prime et par niveau.
                  await alerteInterne({
                    jobId: `challenge-niveau-apres-correction-${p.id}-${corrigee}`,
                    code: "challenge_niveau_apres_correction",
                    titre: "Prime de challenge : niveau plus haut après une correction",
                    message:
                      "Un niveau plus haut est atteint, mais le montant de cette prime a été corrigé à la main : aucun complément n'est créé. Si la correction ne tient plus, retirez-la depuis les primes du challenge : le complément sera proposé.",
                    cibleType: "challenge_prime",
                    cibleId: p.id,
                    niveau: "critique",
                    maintenant,
                  });
                if (regagne)
                  // Sans date : une seule fois par prime et par niveau.
                  await alerteInterne({
                    jobId: `challenge-niveau-regagne-${p.id}-${regagne}`,
                    code: "challenge_niveau_regagne",
                    titre: "Prime de challenge : niveau regagné après une reprise",
                    message:
                      "Un niveau est atteint, mais une somme de cette prime a été annulée ou reprise : aucun complément ne peut être créé seul. Vérifiez ce qui reste dû et réglez-le à la main.",
                    cibleType: "challenge_prime",
                    cibleId: p.id,
                    niveau: "critique",
                    maintenant,
                  });
                if (efface)
                  // Sans date : une seule fois par prime.
                  await alerteInterne({
                    jobId: `challenge-complement-personne-effacee-${p.id}`,
                    code: "challenge_complement_personne_effacee",
                    titre: "Prime de challenge : complément à décider à la main",
                    message:
                      "Un niveau plus haut est atteint, mais cette personne a demandé l'effacement de ses données : aucun complément n'est créé. Décider s'il lui reste dû.",
                    cibleType: "challenge_prime",
                    cibleId: p.id,
                    niveau: "critique",
                    maintenant,
                  });
              }
            }
            // Fenêtre de création fermée : le palier d'une prime encore à valider suit toujours le compte.
            const personne =
              paliers && !creationOuverte(p.apporteurId) && p.statut === "a_valider"
                ? await niveauxPour(p.apporteurId, p, r.nbJournees)
                : null;
            const comprise = !!personne && personne.comprise.etat !== "sans_objet";
            const du = personne ? palierDu(personne.pourVerser, r) : null;
            // Le même niveau peut avoir été relevé par une amélioration. Un montant corrigé à la main ne bouge pas.
            const releve =
              !!du &&
              p.montantCorrigeHtCents == null &&
              p.montantHtCents != null &&
              du.palier.montantHtCents > p.montantHtCents;
            // Comprise : hausse ou baisse, mais jamais sur une prime corrigée à la main.
            const change = comprise
              ? p.montantCorrigeHtCents == null &&
                !!du &&
                (du.palier.marche !== p.palierRang || du.palier.montantHtCents !== p.montantHtCents)
              : !!du && (du.palier.marche !== p.palierRang || releve);
            if (p.statut === "a_valider" && du && change)
              await ecrireRecompte(p, { statut: "a_valider" }, donneesDe(r, du));
            continue;
          }
          // Le dirigeant a gardé cette prime : le constat ne la repasse plus à reprendre.
          if (
            p.statut === "validee" &&
            (p.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE)
          )
            continue;
          if (p.statut === "a_valider") {
            // Conditionnelle : une validation ou un refus arrivé entre-temps n'est pas écrasé.
            const refusee = await prisma.challengePrime.updateMany({
              where: { id: p.id, statut: "a_valider" },
              data: { statut: "refusee", motif: MOTIF_REFUS_RECOMPTE, decideeAt: maintenant },
            });
            if (refusee.count !== 1) continue;
            await alerteInterne({
              // L'instant est dans l'identifiant : après une réouverture, un nouveau refus alerte encore.
              jobId: `challenge-prime-sous-le-seuil-${p.id}-${maintenant.getTime()}`,
              code: "challenge_prime_sous_le_seuil",
              titre: "Prime de challenge retirée avant validation",
              message:
                "Le recompte d'une prime à valider est repassé sous le seuil (remboursement) : elle est refusée automatiquement. Rien n'est supprimé.",
              cibleType: "challenge_prime",
              cibleId: p.id,
              niveau: "critique",
              maintenant,
            });
            continue;
          }
          // Sous verrou et relue : de deux passages croisés, un seul écrit et alerte.
          const reprise = await passerAReprendre(p.id, maintenant);
          if (!reprise) continue;
          await alerteInterne({
            // Daté : remontée puis de nouveau sous le seuil, l'alerte repart.
            jobId: `challenge-prime-a-reprendre-${p.id}-${maintenant.getTime()}`,
            code: "challenge_prime_a_reprendre",
            titre: "Prime de challenge à reprendre",
            message:
              (reprise.partVersee
                ? "Le recompte d'une prime validée est repassé sous le seuil (remboursement). La part déjà virée reste acquise ; l'autre part est à reprendre. Confirmer la reprise dans la console. "
                : "Le recompte d'une prime validée, pas encore versée, est repassé sous le seuil (remboursement). Confirmer la reprise dans la console. ") +
              (reprise.gelee
                ? "La commission de la prime est gelée en attendant votre décision."
                : "Sa commission n'est PAS gelée : vérifiez son état avant tout virement."),
            cibleType: "challenge_prime",
            cibleId: p.id,
            niveau: "critique",
            maintenant,
          });
        } catch (err) {
          interrompu = "technique";
          signalerErreurReseau("constat challenge : prime non recomptée", err);
          await alerteInterne({
            jobId: `challenge-prime-non-recomptee-${p.id}-${aujourdhui}`,
            code: "challenge_prime_non_recomptee",
            titre: "Prime de challenge non recomptée",
            message:
              "Une erreur a empêché de recompter une prime. Les autres primes ont été traitées. Vérifiez cette prime dans la console avant tout virement ; le prochain passage recommence.",
            cibleType: "challenge_prime",
            cibleId: p.id,
            niveau: "critique",
            maintenant,
          });
        }
      }
    }
    for (const lot of aEcrire.values()) {
      try {
        await ecrireVentesTenues(lot, lues);
      } catch (err) {
        interrompu = "technique";
        signalerErreurReseau("constat challenge : ventes d'une prime non écrites", err);
      }
    }
  } catch (err) {
    if (tableAbsente(err)) return { creees, interrompu };
    interrompu = "technique";
    signalerErreurReseau("constat challenge", err);
    await alerteInterne({
      jobId: `challenge-constat-technique-${jourParisDe(maintenant)}`,
      code: "challenge_constat_technique",
      titre: "Constat des challenges interrompu",
      message:
        "Une erreur technique a arrêté le constat des primes avant la fin : certaines primes n'ont pas été regardées. Le prochain passage recommence ; si l'alerte revient, prévenez l'équipe technique.",
      cibleType: "challenge",
      cibleId: options.challengeId ?? "tous",
      niveau: "critique",
      maintenant,
    });
  }
  return { creees, interrompu };
}
