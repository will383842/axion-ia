/**
 * Challenges d'apporteurs — les données de « Pourquoi ce montant ? » pour UNE prime (lot 5-C5).
 * Lecture seule. Aucun prix de client ne sort d'ici : l'objet rendu est construit champ par champ.
 *
 * Les Journées COMPTÉES viennent de la photographie du constat (`preuves`) : ce qui a été retenu à
 * l'époque. Les Journées ÉCARTÉES ne sont pas photographiées : elles sont relues MAINTENANT, avec la
 * règle du constat, et l'écart avec la photographie est signalé.
 *
 * Aucun contrôle d'accès ici : la page ou l'action qui appelle le fait côté serveur. Côté espace,
 * passer `apporteurId` : la prime d'un autre répond « inconnue ».
 */
import { prisma } from "@/lib/prisma";

import { compterParApporteur, type JourneeLue, type PreuveJournee } from "./challenge-constat";
import { lirePaliers, niveauDe } from "./challenge-paliers";
import { journeesAuPrixMinimum } from "./challenge-regles";
import {
  explicationsActives,
  lireVentesDuChallenge,
  periodeDuChallenge,
  SELECTION_CHALLENGE,
  type ChallengeLu,
} from "./challenge-simulation";
import { OBJET_HISTORIQUE_ORIGINE, type OrigineVente } from "./origine-vente";
import { commissionsDeLaPrime } from "./prime-challenge";

/** Les ventes écartées pour leur seule date ne sont montrées que près de la période. */
export const JOURS_AUTOUR_DE_LA_PERIODE = 31;

export type MotifEcart =
  | "hors_periode"
  | "auto_achat"
  | "trouvee_par_axion"
  | "prix_sous_minimum"
  | "prix_illisible"
  | "remboursee"
  | "pas_payee"
  | "payee_trop_tard"
  | "case_non_cochee"
  | "sans_devis";

export interface OrigineExpliquee {
  origine: OrigineVente;
  /** Faux : aucune personne ne l'a posée ni confirmée. */
  confirmeeParUnePersonne: boolean;
  poseePar: string | null;
  poseeLe: Date | null;
}

export interface JourneeComptee {
  factureId: string;
  numero: string;
  jourFacture: string;
  journees: number;
  journeesDevis: number | null;
  payeeLe: string | null;
  /** Origine telle qu'elle est enregistrée aujourd'hui. */
  origine: OrigineExpliquee;
}

export interface JourneeEcartee {
  factureId: string;
  numero: string | null;
  jourFacture: string;
  journees: number | null;
  payeeLe: string | null;
  motif: MotifEcart;
}

export interface ExplicationPrime {
  primeId: string;
  apporteurId: string;
  statut: string;
  /** Prime saisie à la main : elle ne découle d'aucun compte. */
  manuelle: boolean;
  challenge: { id: string; titre: string; debutLe: Date; finLe: Date };
  palier: { marche: number; seuil: number; montantHtCents: number } | null;
  montantHtCents: number;
  nbJournees: number;
  atteintLe: Date;
  regle: {
    version: number;
    empreinte: string | null;
    publieLe: Date | null;
    paiementJusquAu: Date | null;
  };
  comptees: JourneeComptee[];
  /** `null` : la relecture d'aujourd'hui n'a pas pu se faire (source manquante ou règle illisible). */
  comparaison: {
    ecartees: JourneeEcartee[];
    nbJourneesAujourdhui: number;
    /** Vrai si le compte d'aujourd'hui diffère de la photographie. */
    ecart: boolean;
  } | null;
  decision: { par: string | null; le: Date | null; motif: string | null };
  versements: Array<{
    palierRang: number;
    montantHtCents: number;
    statut: string;
    decideeLe: Date | null;
  }>;
  commissions: Array<{
    id: string;
    montantHtCents: number | null;
    statut: string;
    suspendue: boolean;
  }>;
}

export type ResultatExplication =
  | { ok: true; explication: ExplicationPrime }
  | { ok: false; code: "eteint" | "inconnue" | "presentation" };

const cle = (p: { factureId: string; factureCleId?: string }): string =>
  p.factureCleId ?? p.factureId;

const decale = (j: string, n: number): string => {
  const d = new Date(`${j}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

type Periode = NonNullable<ReturnType<typeof periodeDuChallenge>>;

/** Pourquoi le compte n'a pas retenu cette Journée. L'ordre ne change que le motif affiché. */
function motifDe(l: JourneeLue, p: Periode): MotifEcart {
  if (l.jourFacture < p.debutLe || l.jourFacture > p.finLe) return "hors_periode";
  if (p.excluAutoAchat && l.autoAchat) return "auto_achat";
  if (p.excluVentesAxion && l.origineAxion) return "trouvee_par_axion";
  if (p.prixMinimumCents !== null) {
    const net = l.netJourneesCents === undefined ? l.netHtCents : l.netJourneesCents;
    if (l.netHtCents <= 0) return "remboursee";
    if (net === null) return "prix_illisible";
    if (journeesAuPrixMinimum(l.journeesDevis ?? l.journees, net, p.prixMinimumCents) === 0)
      return "prix_sous_minimum";
  } else if (l.journees < 1 || l.netHtCents <= 0) return "remboursee";
  return l.payeeIntegralementLe === null ? "pas_payee" : "payee_trop_tard";
}

/** L'origine enregistrée de chaque vente comptée (la commande entière : toutes ses factures). */
async function originesDe(ids: string[]): Promise<Map<string, OrigineExpliquee>> {
  const sansLigne: OrigineExpliquee = {
    origine: "trouvee_par_apporteur",
    confirmeeParUnePersonne: false,
    poseePar: null,
    poseeLe: null,
  };
  const out = new Map(ids.map((id) => [id, sansLigne]));
  if (ids.length === 0) return out;
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: ids } },
    select: { id: true, devisId: true },
  });
  const devisIds = [...new Set(factures.map((f) => f.devisId).filter((d): d is string => !!d))];
  const soeurs = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds } },
        select: { id: true, devisId: true },
      })
    : [];
  const lignes = await prisma.venteOrigine.findMany({
    where: { factureId: { in: [...new Set([...ids, ...soeurs.map((f) => f.id)])] } },
    select: { factureId: true, origine: true, poseePar: true, poseeLe: true },
  });
  if (lignes.length === 0) return out;
  const ecritures = await prisma.challengeHistorique.findMany({
    where: {
      objetType: OBJET_HISTORIQUE_ORIGINE,
      objetId: { in: lignes.map((l) => l.factureId) },
    },
    select: { objetId: true, motif: true },
  });
  const parUnePersonne = new Set(
    ecritures.filter((h) => h.motif !== "reprise").map((h) => h.objetId),
  );
  for (const id of ids) {
    const devisId = factures.find((f) => f.id === id)?.devisId;
    const commande = new Set([
      id,
      ...soeurs.filter((f) => devisId && f.devisId === devisId).map((f) => f.id),
    ]);
    const siennes = lignes.filter((l) => commande.has(l.factureId));
    const l = siennes.find((x) => x.origine === "trouvee_par_axion") ?? siennes[0];
    if (l)
      out.set(id, {
        origine: l.origine as OrigineVente,
        confirmeeParUnePersonne: siennes.some((x) => parUnePersonne.has(x.factureId)),
        poseePar: l.poseePar,
        poseeLe: l.poseeLe,
      });
  }
  return out;
}

/** Les Journées IA facturées pour cet apporteur que la lecture ne reconnaît pas. */
async function nonReconnuesDe(
  apporteurId: string,
  nonReconnues: ReadonlyArray<{ motif: MotifEcart; cibleId: string; jourFacture: string }>,
): Promise<JourneeEcartee[]> {
  if (nonReconnues.length === 0) return [];
  const commissions = await prisma.commissionApporteur.findMany({
    where: { apporteurId, parrainage: false },
    select: { factureId: true },
  });
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: commissions.map((c) => c.factureId) } },
    select: { id: true, devisId: true, numero: true },
  });
  return nonReconnues.flatMap((n) => {
    const f = factures.find((x) =>
      n.motif === "sans_devis" ? x.id === n.cibleId : x.devisId === n.cibleId,
    );
    return f
      ? [
          {
            factureId: f.id,
            numero: f.numero,
            jourFacture: n.jourFacture,
            journees: null,
            payeeLe: null,
            motif: n.motif,
          },
        ]
      : [];
  });
}

async function comparer(
  c: ChallengeLu,
  apporteurId: string,
  seuil: number,
  photo: readonly PreuveJournee[],
  nbPhoto: number,
): Promise<ExplicationPrime["comparaison"]> {
  const periode = periodeDuChallenge(c, seuil);
  if (!periode) return null;
  let lu: Awaited<ReturnType<typeof lireVentesDuChallenge>>;
  try {
    lu = await lireVentesDuChallenge(c);
  } catch {
    return null;
  }
  const aujourdhui = compterParApporteur(lu.lues, periode).get(apporteurId);
  const retenues = new Set((aujourdhui?.preuves ?? []).map(cle));
  const photographiees = new Set(photo.map(cle));
  const proche = (j: string): boolean =>
    j >= decale(periode.debutLe, -JOURS_AUTOUR_DE_LA_PERIODE) &&
    j <= decale(periode.finLe, JOURS_AUTOUR_DE_LA_PERIODE);
  const ecartees: JourneeEcartee[] = lu.lues
    .filter((l) => l.apporteurId === apporteurId && !retenues.has(cle(l)) && proche(l.jourFacture))
    .map((l) => ({
      factureId: l.factureId,
      numero: l.numero,
      jourFacture: l.jourFacture,
      journees: l.journeesDevis ?? l.journees,
      payeeLe: l.payeeIntegralementLe,
      motif: motifDe(l, periode),
    }));
  ecartees.push(
    ...(await nonReconnuesDe(
      apporteurId,
      lu.nonReconnues.filter((n) => proche(n.jourFacture)),
    )),
  );
  ecartees.sort(
    (a, b) => a.jourFacture.localeCompare(b.jourFacture) || a.factureId.localeCompare(b.factureId),
  );
  const nb = aujourdhui?.nbJournees ?? 0;
  return {
    ecartees,
    nbJourneesAujourdhui: nb,
    ecart:
      nb !== nbPhoto ||
      retenues.size !== photographiees.size ||
      [...retenues].some((k) => !photographiees.has(k)),
  };
}

export async function expliquerPrime(
  primeId: string,
  options: { apporteurId?: string } = {},
): Promise<ResultatExplication> {
  if (!explicationsActives()) return { ok: false, code: "eteint" };
  const prime = await prisma.challengePrime.findUnique({ where: { id: primeId } });
  if (!prime || (options.apporteurId !== undefined && prime.apporteurId !== options.apporteurId))
    return { ok: false, code: "inconnue" };
  const c: ChallengeLu | null = await prisma.challengeApporteur.findUnique({
    where: { id: prime.challengeId },
    select: SELECTION_CHALLENGE,
  });
  if (!c) return { ok: false, code: "inconnue" };
  // Une prime de présentation d'un contact ne se compte pas en Journées.
  if (niveauDe(c) === "cooptation") return { ok: false, code: "presentation" };

  const version = prime.versionReglement ?? c.version;
  const paliers = (await lirePaliers([{ ...c, version }])).get(c.id) ?? null;
  const palier = paliers?.find((p) => p.marche === prime.palierRang) ?? null;
  const photo = (Array.isArray(prime.preuves)
    ? prime.preuves
    : []) as unknown as readonly PreuveJournee[];
  const manuelle = !!prime.creeePar;
  const origines = await originesDe(photo.map(cle));
  const versements = await prisma.challengePrimeVersement.findMany({ where: { primeId } });
  const commissions = await commissionsDeLaPrime(prisma, prime);

  return {
    ok: true,
    explication: {
      primeId: prime.id,
      apporteurId: prime.apporteurId,
      statut: prime.statut,
      manuelle,
      challenge: { id: c.id, titre: c.titre, debutLe: c.debutLe, finLe: c.finLe },
      palier: palier
        ? { marche: palier.marche, seuil: palier.seuil, montantHtCents: palier.montantHtCents }
        : null,
      montantHtCents: prime.montantHtCents ?? c.primeHtCents,
      nbJournees: prime.nbJournees,
      atteintLe: prime.atteintLe,
      regle: {
        version: version ?? 1,
        empreinte: prime.empreinteReglement ?? c.reglementSha256,
        publieLe: c.publieAt,
        paiementJusquAu: c.paiementJusquAu,
      },
      comptees: photo.map((p) => ({
        factureId: p.factureId,
        numero: p.numero,
        jourFacture: p.jourFacture,
        journees: p.journees,
        journeesDevis: p.journeesDevis ?? null,
        payeeLe: p.payeeIntegralementLe,
        origine: origines.get(cle(p))!,
      })),
      comparaison: manuelle
        ? null
        : await comparer(
            c,
            prime.apporteurId,
            paliers?.[0]?.seuil ?? c.seuil,
            photo,
            prime.nbJournees,
          ),
      decision: { par: prime.decideePar, le: prime.decideeAt, motif: prime.motif },
      versements: versements
        .map((v) => ({
          palierRang: v.palierRang,
          montantHtCents: v.montantHtCents,
          statut: v.statut,
          decideeLe: v.decideeAt,
        }))
        .sort((a, b) => a.palierRang - b.palierRang),
      commissions: commissions.map(({ commission }) => ({
        id: commission.id,
        montantHtCents: commission.montantCents,
        statut: commission.statut,
        suspendue: !!commission.litigeDepuis,
      })),
    },
  };
}
