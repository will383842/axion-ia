/**
 * « À traiter » : les files qui avaient un écran mais aucune ligne (CONSOLE COUV 1). Une lecture par
 * file, la même sélection que l'écran ouvert par la ligne. Lecture seule, des nombres et des dates.
 * Chaque lecture LÈVE si elle échoue : l'appelant écrit « indisponible », jamais zéro.
 */
import { MOTIF_FACTURE_APPORTEUR } from "@/features/apporteurs-reseau/contrat-primes-reglement";
import { MOTIF_OPPOSITION_SANS_RETOUR } from "@/features/apporteurs-reseau/changement-email-regles";
import {
  OBJET_HISTORIQUE_ORIGINE,
  ORIGINES_VENTE,
} from "@/features/apporteurs-reseau/origine-vente";
import { PREFIXE_MOTIF_SOLDE_NEGATIF } from "@/features/apporteurs-reseau/etat-commission";
import { ACTIVITE_PRIME_CHALLENGE } from "@/features/apporteurs-reseau/prime-challenge";
import { origineEnBaseGroupee } from "@/features/apporteurs-reseau/expiration-lien";
import { lireAppelsListe } from "@/features/commercial-application/appels-relance-lecture";
import { AUCUN_APPEL, estAAppeler } from "@/lib/commercial-application/a-appeler";
import { prisma } from "@/lib/prisma";

export const FILE_AVENANTS_A_ENREGISTRER = "avenants-a-enregistrer";

export interface AvenantAEnregistrer {
  apporteurId: string;
  accepteAt: Date | null;
}

/**
 * Les avenants acceptés qui n'ont pas pris effet (clic « Enregistrer l'acceptation » attendu) :
 * la MÊME liste sert au compte et à la liste filtrée. Effacés, résiliés et retirés exclus.
 */
export async function lireAvenantsAEnregistrer(
  retires: ReadonlySet<string>,
): Promise<AvenantAEnregistrer[]> {
  const lignes = await prisma.apporteurAvenant.findMany({
    where: { statut: "accepte", enregistreAt: null },
    orderBy: { accepteAt: "asc" },
    select: { apporteurId: true, accepteAt: true },
  });
  if (lignes.length === 0) return [];
  const actifs = await prisma.apporteurReseau.findMany({
    where: {
      id: { in: lignes.map((l) => l.apporteurId) },
      effaceLe: null,
      resilieAt: null,
      statut: { not: "resilie" },
    },
    select: { id: true },
  });
  const ids = new Set(actifs.map((a) => a.id));
  return lignes.filter((l) => ids.has(l.apporteurId) && !retires.has(l.apporteurId));
}

/**
 * Les candidats dont le contrat est parti depuis 10 jours sans signature, ou dont le rappel prévu
 * est arrivé : la même sélection que l'alerte du passage quotidien (`etapeAAppeler`) et que
 * l'onglet « À appeler » de la liste, sans le plancher de retard (la liste montre aussi les
 * retards). Aucun nom, aucune note : un nombre.
 */
export async function candidatsAAppeler(
  retires: ReadonlySet<string>,
  maintenant: Date,
): Promise<number> {
  const candidats = await prisma.apporteurReseau.findMany({
    where: { statut: "dossier_en_cours", signeParApporteurAt: null, effaceLe: null },
    select: { id: true, submissionId: true },
  });
  const actifs = candidats.filter((c) => !retires.has(c.id));
  if (actifs.length === 0) return 0;
  const appels = await lireAppelsListe(actifs.map((c) => c.id));
  let n = 0;
  const origines = await origineEnBaseGroupee(actifs, { partisSeulement: true });
  for (const c of actifs) {
    const origine = origines.get(c.id);
    if (!origine) continue;
    const etape = { type: "contrat-envoye", le: origine } as const;
    if (estAAppeler(etape, appels.get(c.id) ?? AUCUN_APPEL, maintenant)) n += 1;
  }
  return n;
}

/** Oppositions « accès coupé » qu'aucune correction d'adresse par la console n'a encore levées. */
export async function lireAdressesContestees(): Promise<Array<Date | null>> {
  const contestees = await prisma.apporteurChangementEmail.findMany({
    where: { motifAbandon: MOTIF_OPPOSITION_SANS_RETOUR },
    orderBy: { opposeeAt: "asc" },
    select: { apporteurId: true, opposeeAt: true },
  });
  if (contestees.length === 0) return [];
  const ids = [...new Set(contestees.map((c) => c.apporteurId))];
  const [corrections, presents] = await Promise.all([
    prisma.apporteurChangementEmail.findMany({
      where: { apporteurId: { in: ids }, origine: "console", statut: "confirmee" },
      select: { apporteurId: true, confirmeeAt: true },
    }),
    prisma.apporteurReseau.findMany({
      where: { id: { in: ids }, effaceLe: null },
      select: { id: true },
    }),
  ]);
  const restent = new Set(presents.map((p) => p.id));
  const vues = new Set<string>();
  return contestees
    .filter((c) => {
      const oppose = c.opposeeAt?.getTime() ?? Number.NEGATIVE_INFINITY;
      const levee = corrections.some(
        (k) => k.apporteurId === c.apporteurId && (k.confirmeeAt?.getTime() ?? 0) >= oppose,
      );
      if (levee || !restent.has(c.apporteurId) || vues.has(c.apporteurId)) return false;
      vues.add(c.apporteurId);
      return true;
    })
    .map((c) => c.opposeeAt);
}

/** Autofactures qui attendent une donnée (ni la facture de la personne, ni un solde négatif). */
export async function lireAutofacturesBloquees(): Promise<Array<Date | null>> {
  const lignes = await prisma.commissionApporteur.findMany({
    where: {
      statut: "due",
      autofactureNumero: null,
      autofactureAttenteMotif: { not: null },
      apporteur: { effaceLe: null },
    },
    select: { autofactureAttenteMotif: true, autofactureAttenteDepuis: true },
  });
  return lignes
    .filter(
      (l) =>
        l.autofactureAttenteMotif !== MOTIF_FACTURE_APPORTEUR &&
        !l.autofactureAttenteMotif?.startsWith(PREFIXE_MOTIF_SOLDE_NEGATIF),
    )
    .map((l) => l.autofactureAttenteDepuis);
}

/** Nombre d'autofactures à virer retenues par un changement de compte ouvert. */
export async function compterVirementsGeles(maintenant: Date): Promise<number> {
  const ouvertes = await prisma.apporteurChangementIban.findMany({
    where: { statut: { in: ["a_confirmer", "confirmee"] } },
    select: { apporteurId: true },
  });
  if (ouvertes.length === 0) return 0;
  const { demandesQuiGelent } = await import("@/features/apporteurs-reseau/virement-compte");
  const gels = await demandesQuiGelent(
    ouvertes.map((o) => o.apporteurId),
    maintenant,
  );
  if (gels.size === 0) return 0;
  const virements = await prisma.commissionApporteur.groupBy({
    by: ["autofactureNumero"],
    where: {
      statut: "due",
      autofactureNumero: { not: null },
      apporteurId: { in: [...gels.keys()] },
    },
  });
  return virements.length;
}

/**
 * Le nombre de ventes dont l'origine reste à dire, sans lire l'écran entier (ni devis, ni avoirs, ni
 * noms déchiffrés). Même règle que `lireVentes` : une commande (le devis, ou la facture sans devis)
 * est dite quand toutes ses lignes portent la même origine connue ET qu'une personne l'a écrite.
 */
export async function compterVentesSansOrigineDite(): Promise<number> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee"] },
    },
    select: { factureId: true },
  });
  if (commissions.length === 0) return 0;
  const select = { id: true, devisId: true } as const;
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: [...new Set(commissions.map((c) => c.factureId))] } },
    select,
  });
  const devisIds = [...new Set(factures.flatMap((f) => (f.devisId ? [f.devisId] : [])))];
  const soeurs = devisIds.length
    ? await prisma.factureFormation.findMany({ where: { devisId: { in: devisIds } }, select })
    : [];
  // Commande → ses factures, pour les seules commandes qui portent une commission.
  const toutes = new Map([...soeurs, ...factures].map((x) => [x.id, x]));
  const cleDe = (f: { id: string; devisId: string | null }) => f.devisId ?? f.id;
  const commandes = new Map<string, string[]>();
  for (const c of commissions) {
    const f = toutes.get(c.factureId);
    if (f) commandes.set(cleDe(f), []);
  }
  for (const f of toutes.values()) commandes.get(cleDe(f))?.push(f.id);
  const ids = [...commandes.values()].flat();
  const [lignes, historique] = await Promise.all([
    prisma.venteOrigine.findMany({
      where: { factureId: { in: ids } },
      select: { factureId: true, origine: true },
    }),
    prisma.challengeHistorique.findMany({
      where: { objetType: OBJET_HISTORIQUE_ORIGINE, objetId: { in: ids } },
      select: { objetId: true, motif: true },
    }),
  ]);
  const ecrites = new Set(
    historique.filter((h) => h.motif === "pose" || h.motif === "correction").map((h) => h.objetId),
  );
  const origines = new Map(lignes.map((l) => [l.factureId, l.origine]));
  const connues: ReadonlyArray<string> = ORIGINES_VENTE;
  return [...commandes.values()].filter((factureIds) => {
    const lues = new Set(factureIds.flatMap((i) => origines.get(i) ?? []));
    const [seule] = lues;
    const dite =
      lues.size === 1 && connues.includes(seule!) && factureIds.some((i) => ecrites.has(i));
    return !dite;
  }).length;
}
