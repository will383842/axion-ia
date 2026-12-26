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
  challengeConstatable,
  dernierJourDeCreation,
  fenetreDeConstat,
  fenetreDeCreation,
  finEffective,
  journeeCompte,
  journeesAuPrixMinimum,
  journeesAuProrata,
  jourParisDe,
  lendemainDe,
  lireConditionDePrix,
  MOTIF_REFUS_RECOMPTE,
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
  PREFIXE_MOTIF_REPRISE_ABANDONNEE,
  reglementExclutLAutoAchat,
  seuilAtteint,
} from "./challenge-regles";
import { PrixMinimumNonRegle, prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { sousVerrouPrime } from "./challenge-verrou";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import {
  lirePaliers,
  palierAtteint,
  palierDu,
  rattraperPaliers,
  type Palier,
} from "./challenge-paliers";
import { memeSiren } from "@/server/equipe/demandes/recoupement-apporteur";

import { compteDansLaCommande, netDeLaCommande, PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { horsGesteCommercial } from "./geste-commercial";
import {
  ACTIVITE_PRIME_CHALLENGE,
  commissionsDeLaPrime,
  dejaEngageCents,
  STATUTS_VERSEMENT_ENGAGE,
} from "./prime-challenge";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";
import { analyserLignesJourneeIa, estLigneJourneeIa } from "./regles";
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
  /** Part des Journées dans le net ; `null` : un prix de ligne manque. */
  netJourneesCents?: number | null;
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
}

/** Pur : par apporteur, les Journées qui comptent, et le jour où le seuil est atteint. */
export function compterParApporteur(
  lues: readonly JourneeLue[],
  c: Periode,
): Map<string, { nbJournees: number; atteintLe: string | null; preuves: PreuveJournee[] }> {
  const minimum = c.prixMinimumCents ?? null;
  const retenues = lues
    .filter((l) => !(c.excluAutoAchat && l.autoAchat))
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
    .filter((l) => l.journees >= 1 && journeeCompte({ ...l, ...c }))
    .sort(
      (a, b) =>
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
    });
    out.set(l.apporteurId, cur);
  }
  return out;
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

/** Lit les Journées IA des commissions (hors parrainage, hors annulée / reprise / retenue). */
async function lireJournees(avecAutoAchat: boolean): Promise<{
  lues: JourneeLue[];
  nonReconnues: JourneeNonReconnue[];
}> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee", "reprise", "retenue"] },
    },
    select: { apporteurId: true, factureId: true, palier: true, factureHtCents: true },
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
  if (lignesDuDevis.size === 0 && lignesNonCochees.size === 0 && cle.every((f) => f.devisId))
    return { lues: [], nonReconnues: [] };
  const membres = await prisma.factureFormation.findMany({
    where: { OR: [{ devisId: { in: [...lignesDuDevis.keys()] } }] },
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
    if (!devisId || !lignesDuDevis.has(devisId)) continue;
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
    const journeesDevis = analyserLignesJourneeIa(lignesDuDevis.get(devisId)).journees;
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
      netJourneesCents: netDesJournees(lignesDuDevis.get(devisId), netCents),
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

/**
 * La condition de prix d'un challenge, lue dans SON règlement : `null` s'il n'en porte pas,
 * « illisible » si elle ne se lit pas, ou si le réglage du serveur manque ou diffère du montant écrit
 * (on refuse, sans rien supposer).
 */
function conditionDePrix(reglement: string): number | null | "illisible" {
  const lue = lireConditionDePrix(reglement);
  if (lue.etat === "aucune") return null;
  const regle = prixMinimumJourneeCents();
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
 * Lève le SEUL gel automatique d'une prime à reprendre (préfixe `[prime à reprendre]`), avec trace.
 * Une suspension saisie à la main, ou posée par une autre règle, n'est jamais levée.
 */
export async function leverGelPrime(
  p: { id: string; commissionId: string | null },
  maintenant: Date,
): Promise<void> {
  for (const commissionId of await commissionsDeLaPrime(prisma, p))
    await leverGelCommission(commissionId, PREFIXE_MOTIF_PRIME_A_REPRENDRE, p.id, maintenant);
}

/** Lève sur UNE commission le gel automatique qui porte ce préfixe, avec trace. */
async function leverGelCommission(
  commissionId: string,
  prefixe: string,
  primeId: string,
  maintenant: Date,
): Promise<void> {
  const avant = await prisma.commissionApporteur.findMany({ where: { id: commissionId } });
  const ligne = avant[0] as { litigeDepuis?: Date | null; litigeMotif?: string | null } | undefined;
  const motif = ligne?.litigeMotif ?? "";
  const depuis = ligne?.litigeDepuis ? new Date(ligne.litigeDepuis.getTime()) : null;
  if (!depuis || !motif.startsWith(prefixe)) return;
  const u = await prisma.commissionApporteur.updateMany({
    where: { id: commissionId, litigeMotif: motif },
    data: { litigeDepuis: null, litigeMotif: null },
  });
  if (u.count === 1)
    await tracerCommission("commission_apporteur.suspension_levee", commissionId, {
      suspendueDepuis: depuis.toISOString(),
      leveeLe: maintenant.toISOString(),
      motif,
      primeId,
    });
}

/**
 * Le compte est remonté : la prime redevient due et SEUL le gel automatique est levé. Sous le verrou
 * de la prime : une décision arrivée entre-temps (reprise, garde) n'est pas écrasée.
 */
async function remettreValidee(id: string, maintenant: Date): Promise<void> {
  await sousVerrouPrime(id, async (tx) => {
    const relue = await tx.challengePrime.findUnique({ where: { id } });
    if (!relue || relue.statut !== "a_reprendre") return;
    await leverGelPrime(relue, maintenant);
    await tx.challengePrime.updateMany({
      where: { id, statut: "a_reprendre" },
      data: { statut: "validee" },
    });
  });
}

/**
 * Passe une prime validée « à reprendre » et gèle sa commission, sous le verrou de la prime et après
 * relecture : une prime que le dirigeant vient de garder, ou dont le virement est fait (acquise), ne
 * change pas. `null` : rien à faire ; sinon dit si la commission est gelée.
 *
 * L'argent est gelé AVANT le changement de statut, dans la même transaction : si le gel échoue, la
 * prime reste validée et le prochain passage recommence. Jamais par-dessus une suspension déjà posée.
 */
async function passerAReprendre(id: string, maintenant: Date): Promise<{ gelee: boolean } | null> {
  const motif = `${PREFIXE_MOTIF_PRIME_A_REPRENDRE} le recompte de la prime est repassé sous le seuil : la commission attend la décision du dirigeant.`;
  const fait = await sousVerrouPrime(id, async (tx) => {
    const relue = await tx.challengePrime.findUnique({ where: { id } });
    if (!relue || relue.statut !== "validee") return null;
    if ((relue.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE)) return null;
    const commission = relue.commissionId
      ? await tx.commissionApporteur.findUnique({ where: { id: relue.commissionId } })
      : null;
    if (commission?.statut === "versee") return null;
    let posee = false;
    if (relue.commissionId) {
      const u = await tx.commissionApporteur.updateMany({
        where: { id: relue.commissionId, litigeDepuis: null, statut: { in: [...GELABLES] } },
        data: { litigeDepuis: maintenant, litigeMotif: motif },
      });
      posee = u.count === 1;
      // Le virement a pu être confirmé depuis la lecture : la prime est alors acquise.
      if (!posee) {
        const apres = await tx.commissionApporteur.findUnique({
          where: { id: relue.commissionId },
        });
        if (apres?.statut === "versee") return null;
      }
    }
    const autres = (await commissionsDeLaPrime(tx, relue)).filter((c) => c !== relue.commissionId);
    if (autres.length > 0)
      await tx.commissionApporteur.updateMany({
        where: { id: { in: autres }, litigeDepuis: null, statut: { in: [...GELABLES] } },
        data: { litigeDepuis: maintenant, litigeMotif: motif },
      });
    const u = await tx.challengePrime.updateMany({
      where: { id, statut: "validee" },
      data: { statut: "a_reprendre" },
    });
    if (u.count !== 1) return null;
    return {
      commissionId: relue.commissionId,
      posee,
      gelee: posee || !!commission?.litigeDepuis,
    };
  });
  if (!fait) return null;
  // La trace APRÈS la transaction : son échec ne doit pas l'annuler.
  if (fait.posee && fait.commissionId)
    await tracerCommission("commission_apporteur.suspendue", fait.commissionId, {
      depuis: maintenant.toISOString(),
      motif,
      primeId: id,
    });
  return { gelee: fait.gelee };
}

/** Motif d'un complément remplacé ou retiré par le constat : lui seul peut être rouvert. */
const MOTIF_COMPLEMENT_RETIRE = MOTIF_REFUS_RECOMPTE;

/**
 * Le complément à valider d'une prime VALIDÉE quand un palier plus haut est atteint : un seul à la
 * fois, égal au total du palier moins le déjà engagé. Sous le verrou de la prime. Rien n'est versé
 * ici. Rend le versement nouvellement à valider, sinon `null`.
 */
async function ajusterComplement(
  primeId: string,
  du: Palier | null,
  maintenant: Date,
): Promise<string | null> {
  return sousVerrouPrime(primeId, async (tx) => {
    const prime = await tx.challengePrime.findUnique({ where: { id: primeId } });
    if (!prime || prime.statut !== "validee" || !prime.commissionId) return null;
    const commission = await tx.commissionApporteur.findUnique({
      where: { id: prime.commissionId },
    });
    if (!commission || ["annulee", "retenue", "reprise"].includes(commission.statut)) return null;
    const reste = du ? du.montantHtCents - (await dejaEngageCents(tx, prime)) : 0;
    const marche = du && reste > 0 ? du.marche : null;
    // Tout autre complément en attente est retiré : deux à la fois paieraient deux fois.
    await tx.challengePrimeVersement.updateMany({
      where: {
        primeId,
        statut: "a_valider",
        ...(marche === null ? {} : { palierRang: { not: marche } }),
      },
      data: { statut: "refusee", motif: MOTIF_COMPLEMENT_RETIRE, decideeAt: maintenant },
    });
    if (marche === null) return null;
    const existant = (
      await tx.challengePrimeVersement.findMany({ where: { primeId, palierRang: marche } })
    )[0];
    if (!existant) {
      const cree = await tx.challengePrimeVersement.create({
        data: { primeId, palierRang: marche, montantHtCents: reste, statut: "a_valider" },
      });
      return cree.id;
    }
    if (existant.statut === "a_valider") {
      await tx.challengePrimeVersement.updateMany({
        where: { id: existant.id, statut: "a_valider" },
        data: { montantHtCents: reste },
      });
      return null;
    }
    // Retiré par le constat seul (refus sans personne, ou baisse avant versement) : rouvert.
    const rouvert = await tx.challengePrimeVersement.updateMany({
      where: {
        id: existant.id,
        motif: MOTIF_COMPLEMENT_RETIRE,
        ...(existant.statut === "refusee" ? { decideePar: null } : {}),
        statut: existant.statut === "reprise" ? "reprise" : "refusee",
      },
      data: {
        statut: "a_valider",
        motif: null,
        decideeAt: null,
        decideePar: null,
        commissionId: null,
        montantHtCents: reste,
      },
    });
    return rouvert.count === 1 ? existant.id : null;
  });
}

/** Gel d'une commission déjà sur autofacture, qui ne se baisse pas sans avoir : une personne décide. */
export const PREFIXE_MOTIF_NIVEAU_A_VERIFIER = "[niveau à vérifier]";

/**
 * AVANT versement, le compte a baissé : la prime descend au total du palier encore atteint (zéro
 * sous le premier, seulement pour ses compléments). Rien n'est repris de ce qui est versé. On
 * baisse ou annule d'abord les compléments, puis la première commission ; une commission déjà sur
 * autofacture est gelée pour qu'une personne décide. Sous le verrou de la prime, sans aucun avoir.
 */
async function baisserAvantVersement(
  primeId: string,
  du: Palier | null,
  maintenant: Date,
): Promise<{ baissees: number; bloquees: string[] }> {
  const fait = await sousVerrouPrime(primeId, async (tx) => {
    const rien = { baissees: [] as Array<Record<string, unknown>>, bloquees: [] as string[] };
    const prime = await tx.challengePrime.findUnique({ where: { id: primeId } });
    if (!prime || prime.statut !== "validee" || !prime.commissionId) return rien;
    if ((prime.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE)) return rien;
    // Sous le premier palier avec une première commission pas encore virée : c'est la voie
    // « à reprendre » (décision humaine), rien ne se baisse ici.
    if (!du) {
      const premiere = await tx.commissionApporteur.findUnique({
        where: { id: prime.commissionId },
      });
      if (premiere?.statut !== "versee") return rien;
    }
    const lignes = await tx.challengePrimeVersement.findMany({
      where: { primeId, statut: { in: [...STATUTS_VERSEMENT_ENGAGE] } },
      orderBy: { palierRang: "desc" },
    });
    // Les compléments du plus haut au plus bas, la première commission en dernier.
    const ids = [
      ...lignes.map((l) => l.commissionId).filter((c) => c !== prime.commissionId),
      prime.commissionId,
    ].filter((c): c is string => !!c);
    const commissions = [];
    for (const id of ids) {
      const c = await tx.commissionApporteur.findUnique({ where: { id } });
      if (c && !["annulee", "retenue", "reprise"].includes(c.statut)) commissions.push(c);
    }
    // Le versement baissé prend la marche atteinte, sauf si une autre ligne la porte déjà (unicité).
    const marcheLibre =
      !!du &&
      (await tx.challengePrimeVersement.findMany({ where: { primeId, palierRang: du.marche } }))
        .length === 0;
    let trop =
      commissions.reduce((n, c) => n + (c.montantCents ?? 0), 0) - (du?.montantHtCents ?? 0);
    for (const c of commissions) {
      if (trop <= 0) break;
      if (c.statut === "versee") continue;
      const montant = c.montantCents ?? 0;
      const apres = Math.max(0, montant - trop);
      if (c.autofactureNumero) {
        rien.bloquees.push(c.id);
        continue;
      }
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
      rien.baissees.push({ id: c.id, avantCents: montant, apresCents: apres });
      const ligne = lignes.find((l) => l.commissionId === c.id);
      if (ligne)
        await tx.challengePrimeVersement.updateMany({
          where: { id: ligne.id },
          data:
            apres === 0
              ? { statut: "reprise", motif: MOTIF_COMPLEMENT_RETIRE, decideeAt: maintenant }
              : { montantHtCents: apres, ...(du && marcheLibre ? { palierRang: du.marche } : {}) },
        });
    }
    if (rien.baissees.length > 0 && du)
      await tx.challengePrime.updateMany({
        where: { id: primeId, statut: "validee" },
        data: { palierRang: du.marche, montantHtCents: du.montantHtCents },
      });
    if (rien.bloquees.length > 0)
      await tx.commissionApporteur.updateMany({
        where: { id: { in: rien.bloquees }, litigeDepuis: null, statut: { in: [...GELABLES] } },
        data: {
          litigeDepuis: maintenant,
          litigeMotif: `${PREFIXE_MOTIF_NIVEAU_A_VERIFIER} le niveau atteint a baissé et la ligne est déjà sur autofacture.`,
        },
      });
    else
      for (const c of commissions)
        if ((c.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER))
          await tx.commissionApporteur.updateMany({
            where: { id: c.id, litigeMotif: c.litigeMotif },
            data: { litigeDepuis: null, litigeMotif: null },
          });
    return rien;
  });
  // Les traces après la transaction : leur échec ne l'annule pas.
  for (const b of fait.baissees)
    await tracerCommission("commission_apporteur.niveau_baisse", String(b["id"]), {
      ...b,
      primeId,
    });
  return { baissees: fait.baissees.length, bloquees: fait.bloquees };
}

/** Ajuste avant versement, et alerte : une baisse faite, ou une ligne qu'une personne doit traiter. */
async function ajusterALaBaisse(id: string, du: Palier | null, maintenant: Date): Promise<void> {
  const r = await baisserAvantVersement(id, du, maintenant);
  if (r.baissees === 0 && r.bloquees.length === 0) return;
  await alerteInterne({
    jobId: `challenge-niveau-baisse-${id}-${r.bloquees.length ? "bloque" : maintenant.getTime()}`,
    code: r.bloquees.length ? "challenge_niveau_a_verifier" : "challenge_niveau_baisse",
    titre: r.bloquees.length
      ? "Prime de challenge : une ligne à vérifier avant virement"
      : "Prime de challenge ajustée avant versement",
    message: r.bloquees.length
      ? "Le niveau atteint a baissé mais la ligne est déjà sur autofacture : elle est suspendue, à traiter à la main."
      : "Le niveau atteint a baissé avant le virement : le montant à virer a été ajusté, sans avoir.",
    cibleType: "challenge_prime",
    cibleId: id,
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
 * Recompter un apporteur avec la MÊME source et la MÊME règle que le constat, sans rien écrire.
 * Une source manquante ou incomplète LÈVE (le clic refuse, rien n'est validé) ; un apporteur hors
 * du compte rend `{ nbJournees: 0, atteintLe: null, preuves: [] }`.
 */
export async function recompterPrime(
  challenge: {
    debutLe: Date;
    finLe: Date;
    paiementJusquAu: Date | null;
    seuil: number;
    reglement: string;
    statut?: string;
    archiveAt?: Date | null;
  },
  apporteurId: string,
): Promise<RecomptePrime> {
  const prixMinimumCents = conditionDePrix(challenge.reglement);
  if (prixMinimumCents === "illisible") {
    const err = new PrixMinimumNonRegle();
    signalerErreurReseau("constat challenge : prix minimum non réglé", err);
    throw err;
  }
  const excluAutoAchat = reglementExclutLAutoAchat(challenge.reglement);
  const { lues } = await lireJournees(excluAutoAchat);
  const periode: Periode = {
    debutLe: jour(challenge.debutLe),
    finLe: finEffectiveDe(challenge),
    paiementJusquAu: challenge.paiementJusquAu ? jour(challenge.paiementJusquAu) : null,
    seuil: challenge.seuil,
    prixMinimumCents,
    excluAutoAchat,
  };
  return (
    compterParApporteur(lues, periode).get(apporteurId) ?? {
      nbJournees: 0,
      atteintLe: null,
      preuves: [],
    }
  );
}

export type InterruptionConstat = null | "source" | "technique" | "prix_minimum";

/** Le constat de tous les challenges publiés dans leur fenêtre. Ne lève pas : une table absente = rien. */
export async function constaterChallenges(
  maintenant: Date,
  options: { challengeId?: string } = {},
): Promise<number> {
  return (await constaterChallengesAvecEtat(maintenant, options)).creees;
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
      where: { statut: { in: ["publie", "archive"] } },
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
        // Colonnes des paliers lues SEULEMENT quand ils sont allumés : éteint, rien ne change.
        ...(paliersActifs ? { version: true, reglementSha256: true, primeHtCents: true } : {}),
      },
    });
    const challenges = lus.filter(
      (c) =>
        (options.challengeId === undefined || c.id === options.challengeId) &&
        challengeConstatable({
          debutLe: jour(c.debutLe),
          finLe: jour(c.finLe),
          statut: c.statut,
          archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
        }),
    );
    const periodeDe = (c: (typeof challenges)[number]) => ({
      finLe: jour(c.finLe),
      paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
    });
    // La CRÉATION des primes reste limitée à la fenêtre de création (fenêtre de constat + rattrapage) ;
    // le RECOMPTE des primes existantes continue tant que la période est finie (un remboursement peut
    // suivre la validation).
    const enFenetre = new Set(
      challenges.filter((c) => fenetreDeCreation(periodeDe(c), aujourdhui)).map((c) => c.id),
    );
    const dansLaFenetreNormale = new Set(
      challenges.filter((c) => fenetreDeConstat(periodeDe(c), aujourdhui)).map((c) => c.id),
    );
    const aConstater = challenges.filter((c) => aujourdhui > jour(c.finLe));
    if (aConstater.length === 0) return { creees: 0, interrompu };
    let paliersDe = new Map<string, readonly Palier[] | null>();
    if (paliersActifs) {
      const aPaliers = aConstater.map((c) => ({
        id: c.id,
        version: c.version ?? null,
        seuil: c.seuil,
        primeHtCents: c.primeHtCents!,
      }));
      await rattraperPaliers(aPaliers);
      paliersDe = await lirePaliers(aPaliers);
    }
    let lues: JourneeLue[];
    let nonReconnues: JourneeNonReconnue[];
    try {
      ({ lues, nonReconnues } = await lireJournees(
        aConstater.some((c) => reglementExclutLAutoAchat(c.reglement)),
      ));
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
            (c) => enFenetre.has(c.id) && aujourdhui >= dernierJourDeCreation(periodeDe(c)),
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
    for (const c of aConstater) {
      const paliers = paliersActifs ? (paliersDe.get(c.id) ?? null) : null;
      if (paliersActifs && paliers === null) {
        // Challenge sans palier lisible : aucune prime créée ni modifiée.
        interrompu = "source";
        await alerteInterne({
          jobId: `challenge-paliers-illisibles-${c.id}-${aujourdhui}`,
          code: "challenge_paliers_illisibles",
          titre: "Challenge : paliers illisibles",
          message:
            "Les paliers de ce challenge ne se lisent pas (absents, en double ou non croissants) : aucune prime n'est créée ni modifiée.",
          cibleType: "challenge",
          cibleId: c.id,
          niveau: "critique",
          maintenant,
        });
        continue;
      }
      // Avec des paliers, le premier palier est le seuil d'entrée.
      const seuil = paliers ? paliers[0]!.seuil : c.seuil;
      const condition = conditionDePrix(c.reglement);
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
      const periode: Periode = {
        debutLe: jour(c.debutLe),
        finLe: finEffectiveDe(c),
        paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
        seuil,
        prixMinimumCents,
        excluAutoAchat: reglementExclutLAutoAchat(c.reglement),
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
      const comptes = compterParApporteur(lues, periode);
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
      if (c.paiementJusquAu === null && enFenetre.has(c.id)) {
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
      const existantes = await prisma.challengePrime.findMany({ where: { challengeId: c.id } });
      // Les dossiers d'essai ne gagnent aucune prime (même filtre que l'annonce).
      const essais = enFenetre.has(c.id)
        ? await idsDossiersEssai(
            [...comptes].filter(([, r]) => seuilAtteint(r.nbJournees, seuil)).map(([id]) => id),
          )
        : new Set<string>();
      for (const [apporteurId, r] of comptes) {
        if (!enFenetre.has(c.id) || illisible) break;
        if (c.paiementJusquAu === null) break; // création suspendue (alerte plus haut)
        if (!seuilAtteint(r.nbJournees, seuil) || r.atteintLe === null) continue;
        if (essais.has(apporteurId)) continue;
        const prime = existantes.find((p) => p.apporteurId === apporteurId);
        const du = paliers ? palierDu(paliers, r) : null;
        const donnees = {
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
        };
        try {
          if (!prime) {
            const nouvelle = await prisma.challengePrime.create({
              data: { challengeId: c.id, apporteurId, statut: "a_valider", ...donnees },
            });
            creees += 1;
            if (!dansLaFenetreNormale.has(c.id)) {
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
            await prisma.challengePrime.update({ where: { id: prime.id }, data: donnees });
          } else if (
            prime.statut === "refusee" &&
            prime.motif === MOTIF_REFUS_RECOMPTE &&
            !prime.decideePar
          ) {
            // Refus posé par le constat (aucune personne ne l'a décidé) et compte remonté. L'écriture
            // reprend ces trois conditions : une décision arrivée entre-temps n'est pas écrasée.
            const rouverte = await prisma.challengePrime.updateMany({
              where: {
                id: prime.id,
                statut: "refusee",
                motif: MOTIF_REFUS_RECOMPTE,
                decideePar: null,
              },
              data: { statut: "a_valider", motif: null, decideeAt: null, ...donnees },
            });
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
            (await prisma.challengePrime.findFirst({ where: { challengeId: c.id, apporteurId } }))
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
      // Une prime dont le recompte retombe sous le seuil (remboursement) : validée → à reprendre ;
      // à valider → refusée avec un motif automatique (le lot J ne validera pas une prime qui n'est plus due).
      for (const p of existantes) {
        if (p.statut !== "validee" && p.statut !== "a_valider" && p.statut !== "a_reprendre")
          continue;
        if (illisible && p.statut !== "validee") continue;
        const r = comptes.get(p.apporteurId);
        const auDessus = !!r && seuilAtteint(r.nbJournees, seuil);
        if (p.statut === "a_reprendre") {
          // Le compte est remonté avant toute décision : la prime est de nouveau due, le gel automatique
          // (et lui seul) est levé.
          if (auDessus) await remettreValidee(p.id, maintenant);
          continue;
        }
        if (auDessus && p.statut === "a_valider" && paliers && !illisible) {
          // Hors fenêtre de création aussi : la prime à valider suit le palier encore atteint.
          const du = palierDu(paliers, r!);
          if (du && du.palier.montantHtCents !== p.montantHtCents)
            await prisma.challengePrime.updateMany({
              where: { id: p.id, statut: "a_valider" },
              data: {
                palierRang: du.palier.marche,
                montantHtCents: du.palier.montantHtCents,
                nbJournees: r!.nbJournees,
              },
            });
        }
        if (auDessus) {
          // Une prime validée et due ne garde pas un gel automatique (compte remonté pendant un
          // passage en retard) : lui seul est levé.
          if (p.statut === "validee") {
            if (!illisible) await leverGelPrime(p, maintenant);
            if (paliers)
              await ajusterALaBaisse(p.id, palierAtteint(paliers, r!.nbJournees), maintenant);
            if (paliers && !illisible && c.paiementJusquAu) {
              const versement = await ajusterComplement(
                p.id,
                palierAtteint(paliers, r!.nbJournees),
                maintenant,
              );
              if (versement)
                await alerteInterne({
                  jobId: `challenge-complement-${versement}-${maintenant.getTime()}`,
                  code: "challenge_complement_a_valider",
                  titre: "Prime de challenge : un complément à valider",
                  message:
                    "Un niveau plus haut est atteint après la validation : un complément (la différence, pas une somme) attend votre validation.",
                  cibleType: "challenge_prime",
                  cibleId: p.id,
                  maintenant,
                });
            }
          }
          continue;
        }
        // Le dirigeant a gardé cette prime : le constat ne la repasse plus à reprendre.
        if (p.statut === "validee" && (p.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE))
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
        // Première commission déjà virée (acquise) : seuls les compléments non virés descendent.
        if (paliers) await ajusterALaBaisse(p.id, null, maintenant);
        // Sous verrou et relue : de deux passages croisés, un seul écrit et alerte.
        const reprise = await passerAReprendre(p.id, maintenant);
        if (!reprise) continue;
        await alerteInterne({
          // Daté : remontée puis de nouveau sous le seuil, l'alerte repart.
          jobId: `challenge-prime-a-reprendre-${p.id}-${maintenant.getTime()}`,
          code: "challenge_prime_a_reprendre",
          titre: "Prime de challenge à reprendre",
          message:
            "Le recompte d'une prime validée, pas encore versée, est repassé sous le seuil (remboursement). Confirmer la reprise dans la console. " +
            (reprise.gelee
              ? "La commission de la prime est gelée en attendant votre décision."
              : "Sa commission n'est PAS gelée : vérifiez son état avant tout virement."),
          cibleType: "challenge_prime",
          cibleId: p.id,
          niveau: "critique",
          maintenant,
        });
      }
    }
  } catch (err) {
    if (tableAbsente(err)) return { creees, interrompu };
    interrompu = "technique";
    signalerErreurReseau("constat challenge", err);
  }
  return { creees, interrompu };
}
