/**
 * Réseau d'apporteurs — l'accord « Axion-IA.com fait la facture de ma prime » (CGI, art. 289, I, 2).
 *
 * L'accord est une donnée À CÔTÉ du contrat : il n'ouvre aucun droit d'avenant, `voiesDesPrimes` ne change
 * pas. Il vaut pour UNE prime (challenge, apporteur), compléments et corrections compris. Preuve en ajout
 * seul : le retrait la date, rien ne l'efface.
 *
 * ⚠️ Atteint par le WORKER : aucun `server-only`.
 */
import type { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { lireEntrepriseParSiren, lireRegistre } from "./annuaire";
import { empreinteAccord, texteAccord, VERSION_TEXTE_ACCORD } from "./accord-facture-prime-texte";
import { MOTIF_FACTURE_APPORTEUR } from "./contrat-primes-reglement";
import { accordFacturePrimeActif } from "./interrupteur-accord-facture-prime";
import { mesCommissionsActive } from "./interrupteur-mes-commissions";
import { challengeIdDuPalier, estPrimeADecider, PREFIXE_PALIER_CHALLENGE } from "./prime-challenge";
import { apporteursCouvertsParLesPrimes, voiesDesPrimes } from "./primes-contrat-en-vigueur";
import { signalerErreurReseau } from "./signaler";
import { piecesFigeesDisponible } from "./tva-pieces";
import { siretDe } from "./siret-apporteur";

type Db = Prisma.TransactionClient | typeof prisma;

/** `origine` de la pièce émise sous cet accord : elle se vire seule, sans reprise de commission. */
export const ORIGINE_ACCORD_PRIME = "accord_prime";

export const MOTIFS_RETRAIT_ACCORD = {
  demande: "À la demande de la personne",
  activite_cessee: "Activité cessée",
  deces: "Décès",
  procedure_collective: "Procédure collective",
} as const;
export type MotifRetraitAccord = keyof typeof MOTIFS_RETRAIT_ACCORD;

export interface AccordFacturePrime {
  id: string;
  apporteurId: string;
  challengeId: string;
  donneLe: Date;
  canal: string;
  retireLe: Date | null;
}

const SELECTION = {
  id: true,
  apporteurId: true,
  challengeId: true,
  donneLe: true,
  canal: true,
  retireLe: true,
} as const;

/** Table pas encore migrée (fenêtre app/worker) : aucun accord ne peut exister. */
const tableAbsente = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === "P2021";

/**
 * La table est-elle en base ? Seule la PRÉSENCE est mémorisée (comme `piecesFigeesDisponible`). Dans une
 * TRANSACTION, lire une table absente la fait échouer en entier, même si l'erreur est rattrapée : on
 * demande donc d'abord, hors d'elle.
 */
let presence: { lu: number } | null = null;
const RELIRE_MS = 10 * 60 * 1000;

async function accordsDisponibles(): Promise<boolean> {
  if (presence && Date.now() - presence.lu < RELIRE_MS) return true;
  try {
    await prisma.challengeMandatFacture.findFirst({ select: { id: true } });
    presence = { lu: Date.now() };
    return true;
  } catch (e) {
    if (!tableAbsente(e)) throw e;
    presence = null;
    return false;
  }
}

/** L'accord ACTIF de cette prime, ou `null`. */
export async function accordActif(
  db: Db,
  apporteurId: string,
  challengeId: string,
): Promise<AccordFacturePrime | null> {
  return (await accordsActifs(db, apporteurId)).get(challengeId) ?? null;
}

/** Les accords actifs de la personne, par challenge. */
export async function accordsActifs(
  db: Db,
  apporteurId: string,
): Promise<Map<string, AccordFacturePrime>> {
  if (db !== prisma && !(await accordsDisponibles())) return new Map();
  try {
    const lus = await db.challengeMandatFacture.findMany({
      where: { apporteurId, retireLe: null },
      select: SELECTION,
    });
    return new Map(lus.filter((a) => a.retireLe === null).map((a) => [a.challengeId, a]));
  } catch (e) {
    if (tableAbsente(e)) return new Map();
    throw e;
  }
}

/** Le dernier accord donné pour cette prime, retiré compris (mention d'une pièce déjà établie). */
export async function dernierAccord(
  apporteurId: string,
  challengeId: string,
): Promise<AccordFacturePrime | null> {
  try {
    return await prisma.challengeMandatFacture.findFirst({
      where: { apporteurId, challengeId },
      orderBy: { donneLe: "desc" },
      select: SELECTION,
    });
  } catch (e) {
    if (tableAbsente(e)) return null;
    throw e;
  }
}

/** Parmi ces numéros, les pièces établies SOUS UN ACCORD : virées seules, aucune reprise n'y est déduite. */
export async function piecesSousAccord(numeros: readonly string[]): Promise<Set<string>> {
  if (numeros.length === 0 || !(await piecesFigeesDisponible())) return new Set();
  const lues = await prisma.pieceAutofactureApporteur.findMany({
    where: { numero: { in: [...numeros] }, origine: ORIGINE_ACCORD_PRIME },
    select: { numero: true, origine: true },
  });
  return new Set(lues.filter((p) => p.origine === ORIGINE_ACCORD_PRIME).map((p) => p.numero));
}

/** Les pièces de CETTE personne établies sous un accord : un virement global ne les emporte jamais. */
export async function piecesSousAccordDe(apporteurId: string): Promise<Set<string>> {
  if (!(await piecesFigeesDisponible())) return new Set();
  const lues = await prisma.pieceAutofactureApporteur.findMany({
    where: { apporteurId, origine: ORIGINE_ACCORD_PRIME },
    select: { numero: true, origine: true },
  });
  return new Set(lues.filter((p) => p.origine === ORIGINE_ACCORD_PRIME).map((p) => p.numero));
}

export interface LigneDePrimeDue {
  id: string;
  activite: string;
  palier: string | null;
}

export interface ClassementPrimes {
  /** Une facture À PART par accord : les lignes de la prime, jamais mêlées à une commission. */
  accords: Array<{ accord: AccordFacturePrime; ids: string[] }>;
  /** Primes que ni le contrat ni un accord ne permettent de facturer : JAMAIS facturées. */
  sansMandat: string[];
}

/**
 * Garde avant émission, RÉGLAGE ALLUMÉ : une prime d'un contrat qui ne la prévoit pas n'est facturée
 * qu'avec un accord actif, même si aucun motif d'attente ne la retient. Réglage éteint : comme avant ce
 * lot, seul le motif retient une prime ; un accord déjà donné reste suivi. `null` : aucune ligne n'est
 * concernée (aucune prime, contrat qui les prévoit, ou réglage éteint sans accord). Contrats illisibles :
 * tout est retenu, sauf réglage éteint sans accord.
 */
export async function classerPrimesDues(
  apporteur: { id: string; signatureApporteur: unknown },
  lignes: readonly LigneDePrimeDue[],
  maintenant: Date,
): Promise<ClassementPrimes | null> {
  const primes = lignes.flatMap((l) => {
    const challengeId = estPrimeADecider(l) ? challengeIdDuPalier(l.palier) : null;
    return challengeId ? [{ id: l.id, challengeId }] : [];
  });
  if (primes.length === 0) return null;
  const garde = accordFacturePrimeActif();
  const accords = await accordsActifs(prisma, apporteur.id);
  if (!garde && !primes.some((p) => accords.has(p.challengeId))) return null;
  const couverts = await apporteursCouvertsParLesPrimes([apporteur], maintenant);
  if (couverts?.has(apporteur.id)) return null;
  const parChallenge = new Map<string, { accord: AccordFacturePrime; ids: string[] }>();
  const sansMandat: string[] = [];
  for (const p of primes) {
    const accord = accords.get(p.challengeId);
    if (!accord || couverts === null) {
      if (garde || accord) sansMandat.push(p.id);
      continue;
    }
    const lot = parChallenge.get(p.challengeId) ?? { accord, ids: [] };
    lot.ids.push(p.id);
    parChallenge.set(p.challengeId, lot);
  }
  return { accords: [...parChallenge.values()], sansMandat };
}

export const MESSAGE_ACCORD_RETIRE =
  "Cette prime a été facturée avec un accord que la personne a retiré : aucun avoir automatique, à traiter avec la direction.";

/** Pièce établie sous un accord depuis retiré : nous n'établissons plus rien à la place de la personne. */
export async function accordRetirePourLaPiece(c: {
  apporteurId: string;
  palier: string | null;
  autofactureNumero: string | null;
}): Promise<boolean> {
  const challengeId = challengeIdDuPalier(c.palier);
  if (!challengeId || !c.autofactureNumero) return false;
  if (!(await piecesSousAccord([c.autofactureNumero])).has(c.autofactureNumero)) return false;
  return (await accordActif(prisma, c.apporteurId, challengeId)) === null;
}

/** Page des primes : le jour de l'accord actif de chaque personne pour ce challenge. */
export async function accordsDuChallenge(challengeId: string): Promise<Map<string, Date>> {
  try {
    const lus = await prisma.challengeMandatFacture.findMany({
      where: { challengeId, retireLe: null },
      select: { apporteurId: true, donneLe: true },
    });
    return new Map(lus.map((a) => [a.apporteurId, a.donneLe]));
  } catch (e) {
    if (tableAbsente(e)) return new Map();
    throw e;
  }
}

// ── Ce que l'espace et la console montrent ───────────────────────────────

export type EtatAccordPrime =
  /** Prime constatée, pas encore validée : l'accord peut se donner d'avance. */
  | "a_verifier"
  /** Prime validée qui attend une facture. */
  | "a_donner"
  /** Accord donné, facture pas encore établie. */
  | "donne"
  /** La facture de la personne est déjà reçue : rien d'autre à faire. */
  | "deja_recue";

export interface DemandeAccord {
  challengeId: string;
  titre: string;
  etat: EtatAccordPrime;
  /** Montant HT attendu ; `null` tant que la prime n'est pas validée. */
  montantHtCents: number | null;
  donneLe: Date | null;
  /** Ce qui retient encore la facture après l'accord. */
  attente: "tva" | "pieces" | "ferme" | null;
}

const EN_ATTENTE_DE_FACTURE = ["due", "en_attente_vigilance"] as const;

/**
 * Une entrée par prime où l'accord a un sens : voie « facture de la personne » seulement (jamais un
 * contrat qui prévoit les primes, ni un challenge fermé par un refus, ni une prime de présentation).
 */
export async function lireDemandesAccord(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<DemandeAccord[]> {
  const [apporteur, primes, lignes] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { id: true, signatureApporteur: true },
    }),
    prisma.challengePrime.findMany({
      where: { apporteurId, presenteId: null, statut: { in: ["a_valider", "validee"] } },
      select: { id: true, challengeId: true, statut: true },
    }),
    prisma.commissionApporteur.findMany({
      where: {
        apporteurId,
        autofactureNumero: null,
        statut: { in: [...EN_ATTENTE_DE_FACTURE] },
        palier: { startsWith: PREFIXE_PALIER_CHALLENGE },
      },
      select: {
        id: true,
        activite: true,
        palier: true,
        statut: true,
        montantCents: true,
        autofactureAttenteMotif: true,
      },
    }),
  ]);
  if (!apporteur || primes.length === 0) return [];
  const accords = await accordsActifs(prisma, apporteurId);
  const factures = lignes.some((l) => l.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR)
    ? await prisma.apporteurFactureRecue.findMany({
        where: { apporteurId, statut: "a_controler" },
        select: { commissionIds: true },
      })
    : [];
  const recues = new Set(factures.flatMap((f) => f.commissionIds));
  const ids = [...new Set(primes.map((p) => p.challengeId))];
  const [challenges, versements] = await Promise.all([
    prisma.challengeApporteur.findMany({
      where: { id: { in: ids } },
      select: { id: true, titre: true, reglement: true },
    }),
    prisma.challengePrimeVersement.findMany({
      where: { primeId: { in: primes.map((p) => p.id) }, statut: "a_valider" },
      select: { primeId: true },
    }),
  ]);
  const sorties: DemandeAccord[] = [];
  for (const c of challenges) {
    const voies = await voiesDesPrimes([apporteur], c, maintenant);
    if (voies?.get(apporteurId) !== "facture_apporteur") continue;
    const miennes = lignes.filter(
      (l) => estPrimeADecider(l) && challengeIdDuPalier(l.palier) === c.id,
    );
    const attendues = miennes.filter((l) => l.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR);
    const aValider = primes.some(
      (p) =>
        p.challengeId === c.id &&
        (p.statut === "a_valider" || versements.some((v) => v.primeId === p.id)),
    );
    const accord = accords.get(c.id) ?? null;
    let etat: EtatAccordPrime;
    let montant: number | null = null;
    if (attendues.length > 0) {
      montant = attendues.reduce((s, l) => s + (l.montantCents ?? 0), 0);
      // Facture refusée ou retirée après un premier accord : on le propose de nouveau.
      etat = attendues.some((l) => recues.has(l.id)) ? "deja_recue" : "a_donner";
    } else if (accord && (miennes.length > 0 || aValider)) {
      etat = "donne";
      montant = miennes.length ? miennes.reduce((s, l) => s + (l.montantCents ?? 0), 0) : null;
    } else if (!accord && aValider && miennes.length === 0) {
      etat = "a_verifier";
    } else continue;
    const motifs = miennes.map((l) => l.autofactureAttenteMotif ?? "").join(" ");
    const attente = /radiée|introuvable au registre/.test(motifs)
      ? "ferme"
      : /régime de TVA/.test(motifs)
        ? "tva"
        : miennes.some((l) => l.statut === "en_attente_vigilance")
          ? "pieces"
          : null;
    sorties.push({
      challengeId: c.id,
      titre: c.titre,
      etat,
      montantHtCents: montant,
      donneLe: accord?.donneLe ?? null,
      attente: etat === "donne" ? attente : null,
    });
  }
  return sorties;
}

/**
 * Les challenges dont la prime VALIDÉE attend un accord que la personne peut donner tout de suite dans son
 * espace. Réglage ou « Mes commissions » éteints : vide, et rien n'est lu. Une panne : vide (aucune promesse).
 */
export async function challengesAvecAccordADonner(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<Set<string>> {
  if (!accordFacturePrimeActif() || !mesCommissionsActive()) return new Set();
  try {
    const demandes = await lireDemandesAccord(apporteurId, maintenant);
    return new Set(demandes.flatMap((d) => (d.etat === "a_donner" ? [d.challengeId] : [])));
  } catch (err) {
    signalerErreurReseau("accord de facturation : lecture", err);
    return new Set();
  }
}

// ── Donner et retirer ────────────────────────────────────────────────────

export type ResultatAccord =
  | { ok: true; deja: boolean; factureRecue: boolean }
  | { ok: false; code: "indisponible" | "change" | "ferme" | "sans_objet" };

/** Verrous dans l'ordre du contrôle d'une facture reçue : la personne, puis chaque prime, triées. */
async function verrous(tx: Prisma.TransactionClient, apporteurId: string, cles: string[]) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`facture-recue:${apporteurId}`}))`;
  for (const id of [...new Set(cles)].sort())
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prime-challenge:${id}`}))`;
}

/** Les primes de cette personne pour ce challenge, et leurs lignes pas encore facturées. */
async function lirePrimeEtLignes(db: Db, apporteurId: string, challengeId: string) {
  const [primes, lignes] = await Promise.all([
    db.challengePrime.findMany({
      where: { apporteurId, challengeId, statut: { in: ["a_valider", "validee"] } },
      select: { id: true, presenteId: true },
    }),
    db.commissionApporteur.findMany({
      where: {
        apporteurId,
        autofactureNumero: null,
        statut: { in: [...EN_ATTENTE_DE_FACTURE] },
        palier: `${PREFIXE_PALIER_CHALLENGE}${challengeId}`,
      },
      select: { id: true, factureId: true, autofactureAttenteMotif: true },
    }),
  ]);
  return { primes: primes.filter((p) => !p.presenteId), lignes };
}

export async function donnerAccord(e: {
  apporteurId: string;
  challengeId: string;
  canal: "espace_clic" | "courriel_archive";
  saisiPar?: string;
  ipHash?: string | null;
  /** Empreinte du texte lu à l'écran : un autre texte depuis, et rien n'est enregistré. */
  empreinte?: string;
  maintenant?: Date;
}): Promise<ResultatAccord> {
  const non = (code: "indisponible" | "change" | "ferme" | "sans_objet") =>
    ({ ok: false, code }) as const;
  if (!accordFacturePrimeActif()) return non("indisponible");
  if (e.canal === "courriel_archive" && !e.saisiPar) return non("indisponible");
  const maintenant = e.maintenant ?? new Date();
  const [apporteur, challenge] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { id: e.apporteurId },
      select: { id: true, signatureApporteur: true, siren: true, resilieAt: true },
    }),
    prisma.challengeApporteur.findUnique({
      where: { id: e.challengeId },
      select: { id: true, titre: true, reglement: true },
    }),
  ]);
  if (!apporteur || !challenge) return non("sans_objet");
  // Le courriel n'est que la voie de ceux dont l'espace est fermé.
  if (e.canal === "courriel_archive" && !apporteur.resilieAt) return non("sans_objet");
  const texte = texteAccord(challenge.titre);
  const sha = empreinteAccord(texte);
  if (e.canal === "espace_clic" && e.empreinte !== sha) return non("change");
  const voies = await voiesDesPrimes([apporteur], challenge, maintenant);
  if (voies === null) return non("indisponible");
  if (voies.get(apporteur.id) !== "facture_apporteur") return non("sans_objet");
  // Entreprise fermée : nous ne facturons pas en son nom. Registre muet : la facturation le relira.
  const siret = await siretDe(apporteur.id);
  const reg = siret
    ? await lireRegistre(siret)
    : await lireEntrepriseParSiren(apporteur.siren ?? "");
  if (reg.ok && !reg.entreprise.active) return non("ferme");

  const avant = await lirePrimeEtLignes(prisma, apporteur.id, challenge.id);
  if (avant.primes.length === 0) return non("sans_objet");

  return prisma.$transaction(
    async (tx): Promise<ResultatAccord> => {
      await verrous(tx, apporteur.id, [
        ...avant.primes.map((p) => p.id),
        ...avant.lignes.map((l) => l.factureId),
      ]);
      const { primes, lignes } = await lirePrimeEtLignes(tx, apporteur.id, challenge.id);
      if (primes.length === 0) return non("sans_objet");
      const deja = await accordActif(tx, apporteur.id, challenge.id);
      if (!deja)
        await tx.challengeMandatFacture.create({
          data: {
            apporteurId: apporteur.id,
            challengeId: challenge.id,
            versionTexte: VERSION_TEXTE_ACCORD,
            texte,
            texteSha256: sha,
            donneLe: maintenant,
            canal: e.canal,
            saisiPar: e.saisiPar ?? null,
            ipHash: e.ipHash ?? null,
          },
          select: { id: true },
        });
      const attendues = lignes.filter((l) => l.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR);
      const recue =
        attendues.length > 0 &&
        (await tx.apporteurFactureRecue.count({
          where: {
            apporteurId: apporteur.id,
            statut: "a_controler",
            commissionIds: { hasSome: attendues.map((l) => l.id) },
          },
        })) > 0;
      // Facture de la personne en cours de contrôle : l'attente reste, un seul paiement.
      // La DATE d'attente est gardée : le relevé d'un mois clos doit encore la montrer.
      if (!recue && attendues.length > 0)
        await tx.commissionApporteur.updateMany({
          where: {
            id: { in: attendues.map((l) => l.id) },
            autofactureNumero: null,
            autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
          },
          data: { autofactureAttenteMotif: null },
        });
      return { ok: true, deja: !!deja, factureRecue: recue };
    },
    { timeout: 15_000, maxWait: 15_000 },
  );
}

/**
 * Retrait (à la demande, activité cessée, décès, procédure collective). Les lignes pas encore facturées
 * redemandent la facture de la personne ; les factures déjà établies restent. Possible réglage éteint.
 */
export async function retirerAccord(e: {
  apporteurId: string;
  challengeId: string;
  motif: MotifRetraitAccord;
  par: string;
  maintenant?: Date;
}): Promise<{ ok: boolean }> {
  const maintenant = e.maintenant ?? new Date();
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: { id: true, signatureApporteur: true },
  });
  if (!apporteur) return { ok: false };
  const couverts = await apporteursCouvertsParLesPrimes([apporteur], maintenant);
  if (couverts === null) return { ok: false };
  const avant = await lirePrimeEtLignes(prisma, e.apporteurId, e.challengeId);
  return prisma.$transaction(
    async (tx) => {
      await verrous(tx, e.apporteurId, [
        ...avant.primes.map((p) => p.id),
        ...avant.lignes.map((l) => l.factureId),
      ]);
      const r = await tx.challengeMandatFacture.updateMany({
        where: { apporteurId: e.apporteurId, challengeId: e.challengeId, retireLe: null },
        data: { retireLe: maintenant, retireMotif: e.motif, retirePar: e.par },
      });
      if (r.count !== 1) return { ok: false };
      // Contrat qui prévoit les primes désormais : la facture part par le contrat, rien à remettre.
      if (!couverts.has(e.apporteurId)) {
        const base = {
          apporteurId: e.apporteurId,
          autofactureNumero: null,
          statut: { in: [...EN_ATTENTE_DE_FACTURE] },
          palier: `${PREFIXE_PALIER_CHALLENGE}${e.challengeId}`,
        };
        await tx.commissionApporteur.updateMany({
          where: { ...base, autofactureAttenteDepuis: null },
          data: {
            autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
            autofactureAttenteDepuis: maintenant,
          },
        });
        await tx.commissionApporteur.updateMany({
          where: base,
          data: { autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR },
        });
      }
      return { ok: true };
    },
    { timeout: 15_000, maxWait: 15_000 },
  );
}
