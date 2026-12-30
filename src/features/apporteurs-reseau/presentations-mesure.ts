/**
 * Présenter un contact — les mesures par groupe de personnes présentées, sur tout le réseau : aucun
 * nom, aucune ligne par apporteur, aucun classement. Lit, n'écrit rien, ne change aucune prime.
 *
 * L'indicateur dit si les ventes complémentaires couvrent ce que les Journées des personnes
 * présentées ne couvrent pas (coût de production, commissions, primes). La marge des ventes
 * complémentaires n'étant réglée nulle part, il ne tranche que ce qui est certain :
 *   · « vert » : les Journées couvrent seules leurs coûts ;
 *   · « rouge » : même tout le chiffre d'affaires complémentaire ne couvrirait pas le manque ;
 *   · « a_trancher » : la réponse dépend de la marge des ventes complémentaires ;
 *   · « pas_assez_de_recul » : trop peu de personnes, ou une donnée manque.
 * « rouge » alerte l'équipe ; il ne bloque aucune validation.
 *
 * Lecture stricte : une source en échec lève, jamais un état supposé.
 */
import { prisma } from "@/lib/prisma";
import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";

import {
  calculerChiffres,
  lireArgent,
  ligneRacine,
  lirePrimesEngagees,
  type LigneArgent,
  type Vente,
} from "./challenge-budget";
import { netDesJournees } from "./challenge-constat";
import { lireReglagesChallenges } from "./challenge-reglages";
import { jourParisDe } from "./challenge-regles";
import { netDeLaCommande } from "./commandes";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { lireSiretsDevis, siretDeLaCommande } from "./etablissement-presentation";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { STATUTS_COMMISSION_ETEINTE } from "./prime-challenge";
import { ajouterMois } from "./regles";

/** En dessous, ni chiffre ni verdict : un groupe plus petit désignerait des personnes. */
export const PRESENTES_MINIMUM = 10;
/** Une personne présentée depuis moins longtemps n'entre pas dans l'indicateur. */
export const RECUL_MOIS = 2;

export type EtatIndicateur = "vert" | "rouge" | "a_trancher" | "pas_assez_de_recul";

export interface IndicateurPresentations {
  etat: EtatIndicateur;
  /** Phrase lisible en console, sans nom ni montant. */
  motif: string;
}

export interface ChiffresPresentes {
  avecJournee: number;
  avecDeuxJournees: number;
  nbJournees: number;
  /** Journées nettes, moins commissions, coût de production et primes ; `null` : coût non réglé. */
  resultatJourneesCents: number | null;
  primesCents: number;
  /** Au plus : les ventes sans commission d'une entreprise présentée sont toutes comptées. */
  complementairesHtCents: number;
}

export interface GroupePresentes {
  /** Mois (Paris) de la présentation, « AAAA-MM » ; `null` : tous ceux qui ont assez de recul. */
  mois: string | null;
  /** `null` sous le minimum. */
  presentes: number | null;
  /** `null` aussi quand moins de personnes que le minimum ont une Journée. */
  chiffres: ChiffresPresentes | null;
  indicateur: IndicateurPresentations;
}

export interface MesurePresentations {
  ensemble: GroupePresentes;
  groupes: GroupePresentes[];
}

const MOTIFS = {
  peu: `Moins de ${PRESENTES_MINIMUM} personnes présentées avec une Journée et ${RECUL_MOIS} mois de recul.`,
  cout: "Le coût de production d'une Journée n'est pas réglé.",
  prix: "Une ligne de devis n'a pas de prix.",
  montant: "Des commissions n'ont pas encore de montant.",
  vert: "Les Journées des personnes présentées couvrent leurs commissions, leurs primes et leur coût.",
  rouge:
    "Les ventes complémentaires ne couvrent pas ce que les Journées des personnes présentées ne couvrent pas.",
  trancher:
    "Les Journées ne couvrent pas leurs coûts ; les ventes complémentaires dépassent le manque, mais leur marge n'est pas connue.",
} as const;

/** Pur. Jamais de « vert » ni de « rouge » sans assez de monde ni sans coût de production. */
export function jugerPresentes(e: {
  chiffres: ChiffresPresentes;
  nbAQualifier: number;
  /** Une vente avec Journée dont le devis a une ligne sans prix. */
  prixManquant?: boolean;
}): IndicateurPresentations {
  const c = e.chiffres;
  const dire = (etat: EtatIndicateur, motif: string) => ({ etat, motif });
  if (c.avecJournee < PRESENTES_MINIMUM) return dire("pas_assez_de_recul", MOTIFS.peu);
  if (c.resultatJourneesCents === null) return dire("pas_assez_de_recul", MOTIFS.cout);
  if (e.prixManquant) return dire("pas_assez_de_recul", MOTIFS.prix);
  const manque = -c.resultatJourneesCents;
  // Un montant manquant ne fait que creuser le manque : « rouge » reste certain, « vert » non.
  if (manque > 0 && c.complementairesHtCents < manque) return dire("rouge", MOTIFS.rouge);
  if (e.nbAQualifier > 0) return dire("pas_assez_de_recul", MOTIFS.montant);
  return manque > 0 ? dire("a_trancher", MOTIFS.trancher) : dire("vert", MOTIFS.vert);
}

interface Presente {
  id: string;
  mois: string;
  /** Présentation assez ancienne pour compter dans l'indicateur. */
  mure: boolean;
}

/** Présentations ni coupées ni effacées, hors dossiers d'essai des deux côtés. */
async function lirePresentes(maintenant: Date): Promise<Presente[]> {
  const liens = await prisma.presentationContact.findMany({
    where: { coupeLe: null, presenteId: { not: null }, presentateurId: { not: null } },
    select: { presentateurId: true, presenteId: true, presenteLe: true },
  });
  if (liens.length === 0) return [];
  const essais = await idsDossiersEssai([
    ...new Set(liens.flatMap((l) => [l.presentateurId!, l.presenteId!])),
  ]);
  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: liens.map((l) => l.presenteId!) }, effaceLe: null },
    select: { id: true },
  });
  const presentes = new Set(fiches.map((f) => f.id));
  return liens
    .filter(
      (l) =>
        presentes.has(l.presenteId!) &&
        !essais.has(l.presenteId!) &&
        !essais.has(l.presentateurId!),
    )
    .map((l) => ({
      id: l.presenteId!,
      mois: jourParisDe(l.presenteLe).slice(0, 7),
      mure: ajouterMois(l.presenteLe, RECUL_MOIS) <= maintenant,
    }));
}

interface VenteSansCommission {
  apporteurIds: string[];
  horsJourneesHtCents: number;
}

/**
 * Les prestations payées hors Journée des entreprises présentées par ces personnes qui n'ont donné
 * AUCUNE commission (conférence, accompagnement, vente hors délai). Volontairement large (toute
 * facture émise après la réception de la présentation) : ce chiffre ne peut qu'éviter un « rouge ».
 */
async function lireVentesSansCommission(
  ids: readonly string[],
  lignes: readonly LigneArgent[],
): Promise<VenteSansCommission[]> {
  const entreprises = await prisma.presentationEntreprise.findMany({
    where: { apporteurId: { in: [...ids] } },
    select: { apporteurId: true, siren: true, recueAt: true },
  });
  if (entreprises.length === 0) return [];
  const sirens = [...new Set(entreprises.map((p) => p.siren))];
  const depuis = new Date(Math.min(...entreprises.map((p) => p.recueAt.getTime())));
  // Une commission annulée ou retenue ne compte plus : sa vente redevient « sans commission ».
  const commissionnees = lignes
    .filter((l) => l.statut !== "annulee" && l.statut !== "retenue")
    .map((l) => l.factureId);
  const devisCommissionnes = (
    await prisma.factureFormation.findMany({
      where: { id: { in: commissionnees } },
      select: { devisId: true },
    })
  ).flatMap((f) => (f.devisId ? [f.devisId] : []));
  const lues = await prisma.factureFormation.findMany({
    where: {
      ...FACTURE_HORS_ESSAI,
      statut: "payee",
      avoirDeId: null,
      id: { notIn: commissionnees },
      emiseAt: { gte: depuis },
      AND: [
        { OR: [{ devisId: null }, { devisId: { notIn: devisCommissionnes } }] },
        {
          OR: [
            { client: { siren: { in: sirens } } },
            { client: { OR: [{ siren: null }, { siren: "" }] } },
          ],
        },
      ],
    },
    select: {
      id: true,
      devisId: true,
      montantHtCents: true,
      emiseAt: true,
      client: { select: { siren: true, siret: true } },
      devis: { select: { journeeIa: true, lignes: true } },
    },
  });
  if (lues.length === 0) return [];
  const sirets = await lireSiretsDevis(lues.flatMap((f) => (f.devisId ? [f.devisId] : [])));
  const avoirs = await prisma.factureFormation.findMany({
    where: { avoirDeId: { in: lues.map((f) => f.id) } },
    select: {
      id: true,
      devisId: true,
      statut: true,
      avoirDeId: true,
      montantHtCents: true,
      emiseAt: true,
    },
  });
  return lues.flatMap((f): VenteSansCommission[] => {
    // Client sans SIREN : celui du SIRET porté par le devis ou la fiche.
    const siren =
      f.client?.siren ||
      siretDeLaCommande({
        devisSiret: f.devisId ? sirets.get(f.devisId) : null,
        clientSiret: f.client?.siret,
      })?.slice(0, 9);
    const apporteurIds = entreprises
      .filter((p) => p.siren === siren && f.emiseAt !== null && f.emiseAt >= p.recueAt)
      .map((p) => p.apporteurId);
    if (apporteurIds.length === 0) return [];
    const net = Math.max(
      0,
      netDeLaCommande([{ ...f, statut: "payee", avoirDeId: null }], avoirs).netCents,
    );
    // Un prix de ligne manque : tout compte hors Journée, ce chiffre doit rester un majorant.
    const journees = f.devis?.journeeIa ? (netDesJournees(f.devis.lignes, net) ?? 0) : 0;
    return [{ apporteurIds, horsJourneesHtCents: net - journees }];
  });
}

interface Argent {
  lignes: ReadonlyArray<LigneArgent & { apporteurId: string }>;
  ventes: ReadonlyMap<string, Vente>;
  sansCommission: readonly VenteSansCommission[];
  coutJourneeCents: number | null;
}

async function mesurerGroupe(
  mois: string | null,
  ids: ReadonlySet<string>,
  a: Argent,
): Promise<GroupePresentes> {
  if (ids.size < PRESENTES_MINIMUM) {
    return {
      mois,
      presentes: null,
      chiffres: null,
      indicateur: { etat: "pas_assez_de_recul", motif: MOTIFS.peu },
    };
  }
  // Leurs ventes, puis tout ce qui s'y rattache (part du parrain, reprise, complément).
  const siennes = a.lignes.filter(
    (l) => ids.has(l.apporteurId) && !l.parrainage && a.ventes.has(l.factureId),
  );
  const factures = new Set(siennes.map((l) => l.factureId));
  const parId = new Map(a.lignes.map((l) => [l.id, l]));
  const chiffres = calculerChiffres({
    annee: null,
    lignes: a.lignes.filter((l) => factures.has(ligneRacine(parId, l).factureId)),
    ventes: a.ventes,
    coutJourneeCents: a.coutJourneeCents,
  });

  const journeesDe = new Map<string, Map<string, number>>();
  for (const l of siennes) {
    if (l.statut === "annulee" || l.statut === "retenue") continue;
    const v = a.ventes.get(l.factureId)!;
    const commandes = journeesDe.get(l.apporteurId) ?? new Map<string, number>();
    commandes.set(v.commande, v.journees);
    journeesDe.set(l.apporteurId, commandes);
  }
  const prixManquant = siennes.some(
    (l) =>
      l.statut !== "annulee" &&
      l.statut !== "retenue" &&
      a.ventes.get(l.factureId)!.prixManquant === true,
  );
  const totaux = [...journeesDe.values()].map((c) => [...c.values()].reduce((s, j) => s + j, 0));

  // Leurs primes, et celles que leur présentation a fait naître (chez qui les a présentées).
  const liste = [...ids];
  const primes = await lirePrimesEngagees({
    OR: [{ presenteId: { in: liste } }, { apporteurId: { in: liste }, presenteId: null }],
  });
  const primesCents = primes
    .filter((p) => {
      const l = p.commissionId ? parId.get(p.commissionId) : undefined;
      return !l || !STATUTS_COMMISSION_ETEINTE.includes(l.statut);
    })
    .reduce((s, p) => s + p.montantCents, 0);

  const sansCommission = a.sansCommission
    .filter((v) => v.apporteurIds.some((id) => ids.has(id)))
    .reduce((s, v) => s + v.horsJourneesHtCents, 0);

  const resume: ChiffresPresentes = {
    avecJournee: totaux.filter((n) => n >= 1).length,
    avecDeuxJournees: totaux.filter((n) => n >= 2).length,
    nbJournees: chiffres.nbJournees,
    resultatJourneesCents:
      chiffres.margeParJourneeCents === null
        ? null
        : chiffres.margeParJourneeCents * chiffres.nbJournees - primesCents,
    primesCents,
    complementairesHtCents: chiffres.complementairesHtCents + sansCommission,
  };
  return {
    mois,
    presentes: ids.size,
    // Trop peu de personnes avec une Journée : l'argent affiché serait le leur.
    chiffres: resume.avecJournee < PRESENTES_MINIMUM ? null : resume,
    indicateur: jugerPresentes({
      chiffres: resume,
      nbAQualifier: chiffres.nbAQualifier,
      prixManquant,
    }),
  };
}

/** `null` : réglage éteint, rien n'est lu. */
export async function mesurerPresentations(
  maintenant: Date = new Date(),
): Promise<MesurePresentations | null> {
  if (!challengesPaliersActifs()) return null;
  const presentes = await lirePresentes(maintenant);
  const vide: Argent = {
    lignes: [],
    ventes: new Map(),
    sansCommission: [],
    coutJourneeCents: null,
  };
  let argent = vide;
  if (presentes.length >= PRESENTES_MINIMUM) {
    const [reglages, lu] = await Promise.all([lireReglagesChallenges(), lireArgent()]);
    const cout = reglages.cout_production_journee_cents.valeur;
    argent = {
      ...lu,
      sansCommission: await lireVentesSansCommission(
        presentes.map((p) => p.id),
        lu.lignes,
      ),
      coutJourneeCents: typeof cout === "number" ? cout : null,
    };
  }
  const parMois = new Map<string, Set<string>>();
  for (const p of presentes) parMois.set(p.mois, (parMois.get(p.mois) ?? new Set()).add(p.id));
  const groupes: GroupePresentes[] = [];
  for (const [mois, ids] of [...parMois].sort(([x], [y]) => x.localeCompare(y)))
    groupes.push(await mesurerGroupe(mois, ids, argent));
  const mures = new Set(presentes.filter((p) => p.mure).map((p) => p.id));
  return { ensemble: await mesurerGroupe(null, mures, argent), groupes };
}

/** L'indicateur du jalon (lot 5-F3) ; `null` : réglage éteint. « rouge » alerte seulement. */
export async function lireIndicateurPresentations(
  maintenant: Date = new Date(),
): Promise<IndicateurPresentations | null> {
  return (await mesurerPresentations(maintenant))?.ensemble.indicateur ?? null;
}
