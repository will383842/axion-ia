/**
 * Factures REÇUES des apporteurs (lot 4-F1) : enregistrer, déclarer conforme, refuser, retirer, lire.
 * Une prime due sans mandat attend la facture de la personne ; déclarée conforme, elle donne à la commission
 * une référence `AXI-FRA-…` et suit le chemin ordinaire du virement. Aucun montant n'est calculé ici : on
 * compare au centime la facture à la commission.
 *
 * ⚠️ Atteint par le WORKER (alertes du passage quotidien) : aucun `server-only`.
 */
import { randomUUID } from "node:crypto";

import * as Sentry from "@sentry/nextjs";

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { isR2Configured, uploadToR2 } from "@/lib/r2-storage";
import { chiffrerPieceAuRepos, controlerPiece } from "@/server/pieces/depot-controle";
import {
  marquerAControler,
  prevenirFichierAControler,
  messageControle,
} from "@/server/securite/fichiers-a-controler";
import { verifierFichier } from "@/server/securite/reprise-fichiers-a-controler";

import type { Prisma } from "../../../prisma/generated/client";

import { jourParis } from "./autofacture-donnees";
import { MOTIF_FACTURE_APPORTEUR } from "./contrat-primes-reglement";
import { lirePaliersDeLaVersion } from "./challenge-paliers";
import { jourSeuilFacture, type PreuvePayee } from "./date-promise-prime";
import { regleFactureRecue } from "./echeance-contrat";
import type { RegleEcheance } from "./echeance-contrat-regles";
import {
  comprendUnePrime,
  datesPromisesDeLaLigne,
  verifieesAuSeuil,
  type LignePayee,
  type NiveauPublie,
} from "./echeance-prime";
import {
  CASES_CONTROLE,
  controlerSaisie,
  echeanceFactureRecue,
  MOTIFS_REFUS_FACTURE,
  normaliserNumero,
  PREFIXE_FACTURE_RECUE,
  type CaseControle,
  type MotifRefusFacture,
  type SaisieFacture,
} from "./facture-recue-regles";
import { ACTIVITE_PRIME_CHALLENGE, STATUTS_VERSEMENT_ENGAGE } from "./prime-challenge";
import { figerPiece, regimeApplicableAu } from "./tva-pieces";

export type ResultatFacture = { ok: true; id: string } | { ok: false; message: string };

const echec = (message: string): ResultatFacture => ({ ok: false, message });

export const TAILLE_MAX_FACTURE = 10 * 1024 * 1024;
const PAS_EN_ATTENTE = "Cette prime n'attend pas de facture. Rechargez la page.";
const DEJA_UNE = "Une facture attend déjà un contrôle pour cette prime.";
const DEJA_ENREGISTREE = "Cette facture est déjà enregistrée.";
const DEJA_DECIDEE = "Cette facture a déjà été contrôlée. Rechargez la page.";
export const SANS_FICHIER =
  "Le fichier de cette facture n'existe plus. Demandez une nouvelle facture à la personne.";

export const cleFactureRecue = (apporteurId: string, id: string): string =>
  `apporteurs/factures-recues/${apporteurId}/${id}.pdf`;

type Tx = Prisma.TransactionClient;

/** « AAAA-MM-JJ » → colonne `@db.Date`. */
const dateCivile = (j: string): Date => new Date(`${j}T00:00:00.000Z`);
const jourCivil = (d: Date): string => d.toISOString().slice(0, 10);

async function verrouFacture(tx: Tx, apporteurId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`facture-recue:${apporteurId}`}))`;
}

/** Les commissions de prime qui attendent la facture de la personne. */
const EN_ATTENTE = {
  activite: ACTIVITE_PRIME_CHALLENGE,
  autofactureNumero: null,
  autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
  montantCents: { not: null },
  statut: { in: ["due" as const, "en_attente_vigilance" as const] },
};

export interface PrimeAttendue {
  commissionId: string;
  apporteurId: string;
  personne: string;
  statut: string;
  montantCents: number;
  challengeId: string | null;
  challengeTitre: string;
  /** La ligne paie un niveau atteint APRÈS le premier versement : la différence seule. */
  complement: boolean;
  nbJournees: number;
  /** Jour où le niveau a été atteint. */
  atteintLe: string | null;
  datePromise: string | null;
  /** Une date par niveau que la ligne paie (un niveau sauté a la sienne), la plus proche en premier. */
  datesPromises: string[];
  /** Non nul : la ligne est gelée (prime « à reprendre », contestation). */
  litigeDepuis: Date | null;
  preuves: PreuvePayee[];
}

/** Le détail de chaque ligne en attente : challenge, Journées, date promise. */
export async function lirePrimesAttendues(
  filtre: {
    apporteurId?: string;
    ids?: readonly string[];
  } = {},
): Promise<PrimeAttendue[]> {
  const lignes = await prisma.commissionApporteur.findMany({
    where: {
      ...EN_ATTENTE,
      ...(filtre.apporteurId ? { apporteurId: filtre.apporteurId } : {}),
      ...(filtre.ids ? { id: { in: [...filtre.ids] } } : {}),
    },
    select: {
      id: true,
      apporteurId: true,
      statut: true,
      montantCents: true,
      factureId: true,
      litigeDepuis: true,
      apporteur: { select: { prenom: true, nom: true } },
    },
    orderBy: { creeAt: "asc" },
  });
  if (lignes.length === 0) return [];
  // La ligne d'une prime porte l'identifiant de la prime comme `factureId` ; un complément, celui de son
  // versement (ou un identifiant neuf après une réouverture : seul le versement le relie alors à sa prime).
  const ids = lignes.map((l) => l.id);
  const factureIds = lignes.map((l) => l.factureId);
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { OR: [{ commissionId: { in: ids } }, { id: { in: factureIds } }] },
  });
  const primes = await prisma.challengePrime.findMany({
    where: {
      OR: [
        { commissionId: { in: ids } },
        { id: { in: [...factureIds, ...versements.map((v) => v.primeId)] } },
      ],
    },
  });
  const engages = await prisma.challengePrimeVersement.findMany({
    where: {
      primeId: { in: primes.map((p) => p.id) },
      statut: { in: [...STATUTS_VERSEMENT_ENGAGE] },
    },
    select: { id: true, primeId: true, palierRang: true, montantHtCents: true },
  });
  const challenges = await prisma.challengeApporteur.findMany({
    where: { id: { in: [...new Set(primes.map((p) => p.challengeId))] } },
    select: { id: true, titre: true, reglement: true, seuil: true, publieAt: true },
  });
  return Promise.all(
    lignes.map(async (l) => {
      const versement =
        versements.find((v) => v.commissionId === l.id) ??
        versements.find((v) => v.id === l.factureId);
      const prime = primes.find(
        (p) => p.commissionId === l.id || p.id === l.factureId || p.id === versement?.primeId,
      );
      const c = prime ? challenges.find((x) => x.id === prime.challengeId) : undefined;
      const preuves = (Array.isArray(prime?.preuves)
        ? prime.preuves
        : []) as unknown as PreuvePayee[];
      const complement = !!versement && !!prime && prime.commissionId !== l.id;
      // Un complément a la date de SON niveau. Niveau illisible : seule une date écrite au règlement vaut.
      let seuil = c?.seuil ?? 0;
      let seuils = [seuil];
      let niveaux: NiveauPublie[] = [];
      let payee: LignePayee | null = null;
      let rangPremier: number | null = null;
      if (!complement && versement && prime && c && comprendUnePrime(c.reglement)) {
        rangPremier = versement.palierRang;
        const paliers = await lirePaliersDeLaVersion(
          c.id,
          versement.versionReglement ?? prime.versionReglement ?? 1,
        );
        niveaux = (paliers ?? []).map((p) => ({
          rang: p.marche,
          seuilJournees: p.seuil,
          montantHtCents: p.montantHtCents,
        }));
      }
      if (complement && c) {
        const paliers = await lirePaliersDeLaVersion(
          c.id,
          versement.versionReglement ?? prime.versionReglement ?? 1,
        );
        seuil =
          paliers?.find((p) => p.marche === versement.palierRang)?.seuil ??
          Number.POSITIVE_INFINITY;
        // Les niveaux sautés sont payés par cette ligne : chacun garde la date de SA Journée.
        const avant = engages.filter(
          (v) => v.primeId === prime.id && v.palierRang < versement.palierRang,
        );
        const dejaPaye = Math.max(0, ...avant.map((v) => v.palierRang));
        niveaux = (paliers ?? []).map((p) => ({
          rang: p.marche,
          seuilJournees: p.seuil,
          montantHtCents: p.montantHtCents,
        }));
        payee = {
          rang: versement.palierRang,
          avantCents: avant.reduce((n, v) => n + v.montantHtCents, 0),
          montantCents: versement.montantHtCents,
        };
        seuils = [
          ...(paliers ?? [])
            .filter((p) => p.marche > dejaPaye && p.seuil < seuil)
            .map((p) => p.seuil),
          seuil,
        ];
      }
      const verifiees = c ? await verifieesAuSeuil(c.reglement, preuves, seuils) : [];
      const publieLe = c?.publieAt ? jourParis(c.publieAt) : null;
      // Le même lecteur que l'échéance des autofactures (`echeance-prime.ts`).
      const datesPromises = c
        ? await datesPromisesDeLaLigne({
            reglement: c.reglement,
            apporteurId: l.apporteurId,
            preuves,
            seuils,
            niveaux,
            ligne: payee,
            rangPremier,
            verifiees,
            publieLe,
          })
        : [];
      return {
        commissionId: l.id,
        apporteurId: l.apporteurId,
        personne: [decryptPii(l.apporteur.prenom), decryptPii(l.apporteur.nom)]
          .filter(Boolean)
          .join(" "),
        statut: l.statut,
        montantCents: l.montantCents ?? 0,
        litigeDepuis: l.litigeDepuis,
        challengeId: prime?.challengeId ?? null,
        challengeTitre: c?.titre ?? "challenge",
        complement,
        nbJournees: prime?.nbJournees ?? 0,
        atteintLe: prime
          ? ((complement ? jourSeuilFacture(preuves, seuil) : null) ?? jourParis(prime.atteintLe))
          : null,
        preuves,
        datePromise: datesPromises[0] ?? null,
        datesPromises,
      };
    }),
  );
}

/** L'échéance d'une facture : la plus proche de celles de chaque date promise. Une date passée n'efface pas la suivante. */
const echeanceDe = (recueLe: string, promises: readonly string[], regle: RegleEcheance): string =>
  [null, ...promises].map((d) => echeanceFactureRecue(recueLe, d, regle)).sort()[0]!;

export async function enregistrerFacture(e: {
  apporteurId: string;
  commissionIds: readonly string[];
  saisie: SaisieFacture;
  numeroTva?: string | null;
  fichier: { nom: string; octets: Uint8Array };
  adminId: string;
  maintenant?: Date;
  alerterAntivirusIndisponible: () => unknown;
}): Promise<ResultatFacture> {
  const maintenant = e.maintenant ?? new Date();
  const ids = [...new Set(e.commissionIds)];
  if (ids.length === 0) return echec("Cochez au moins une prime.");
  const primes = await lirePrimesAttendues({ apporteurId: e.apporteurId, ids });
  if (primes.length !== ids.length) return echec(PAS_EN_ATTENTE);

  const regime = /^\d{4}-\d{2}-\d{2}$/.test(e.saisie.dateFacture)
    ? await regimeApplicableAu(e.apporteurId, e.saisie.dateFacture)
    : { regimeTva: null, numeroTva: null };
  const refus = controlerSaisie(e.saisie, {
    duHtCents: primes.reduce((t, p) => t + p.montantCents, 0),
    regimeTva: regime.regimeTva,
    atteintLe:
      primes
        .flatMap((p) => (p.atteintLe ? [p.atteintLe] : []))
        .sort()
        .at(-1) ?? null,
    aujourdhui: jourParis(maintenant),
  });
  if (refus) return echec(refus);
  // Relu AVANT le dépôt (et de nouveau sous verrou) : le refus courant ne laisse aucun fichier au stockage.
  if ((await dejaEnAttente(prisma, e.apporteurId, ids)) > 0) return echec(DEJA_UNE);
  const memeNumero = await prisma.apporteurFactureRecue.count({
    where: {
      apporteurId: e.apporteurId,
      numeroNorme: normaliserNumero(e.saisie.numero),
      statut: { not: "refusee" },
    },
  });
  if (memeNumero > 0) return echec(DEJA_ENREGISTREE);

  const { nom, octets } = e.fichier;
  if (!/\.pdf$/i.test(nom) || Buffer.from(octets.subarray(0, 5)).toString("latin1") !== "%PDF-")
    return echec("La facture doit être un fichier PDF.");
  if (octets.length > TAILLE_MAX_FACTURE) return echec("Fichier trop lourd : 10 Mo au plus.");
  const controle = await controlerPiece(nom, octets, {
    alerterAntivirusIndisponible: e.alerterAntivirusIndisponible,
    accepterSiMuet: true,
  });
  if (!controle.ok) return echec(controle.message);
  if (!isR2Configured()) return echec("Le stockage des fichiers est indisponible. Réessayez.");

  const id = randomUUID();
  const cle = cleFactureRecue(e.apporteurId, id);
  // Dépôt d'abord : un échec en base laisse au pire un fichier chiffré sans ligne.
  await uploadToR2(cle, chiffrerPieceAuRepos(controle.octets), "application/octet-stream");
  try {
    const resultat = await prisma.$transaction(async (tx): Promise<ResultatFacture> => {
      await verrouFacture(tx, e.apporteurId);
      const libres = await tx.commissionApporteur.count({
        where: { ...EN_ATTENTE, apporteurId: e.apporteurId, id: { in: ids } },
      });
      if (libres !== ids.length) return echec(PAS_EN_ATTENTE);
      if ((await dejaEnAttente(tx, e.apporteurId, ids)) > 0) return echec(DEJA_UNE);
      await tx.apporteurFactureRecue.create({
        data: {
          id,
          apporteurId: e.apporteurId,
          numeroFournisseur: e.saisie.numero.trim().slice(0, 60),
          numeroNorme: normaliserNumero(e.saisie.numero),
          dateFacture: dateCivile(e.saisie.dateFacture),
          recueLe: dateCivile(e.saisie.recueLe),
          regimeTva: regime.regimeTva!,
          numeroTva: e.numeroTva?.trim().slice(0, 20) || regime.numeroTva,
          totalHtCents: e.saisie.totalHtCents,
          totalTvaCents: e.saisie.totalTvaCents,
          totalTtcCents: e.saisie.totalTtcCents,
          commissionIds: ids,
          cleR2: cle,
          sha256: controle.sha256,
          taille: controle.taille,
          saisiePar: e.adminId,
        },
      });
      if (controle.aControler) await marquerAControler(tx, "ApporteurFactureRecue", id);
      return { ok: true, id };
    });
    if (!resultat.ok) await signalerFichierSansLigne(e.apporteurId, cle, e.adminId);
    else if (controle.aControler) await prevenirFichierAControler("ApporteurFactureRecue");
    return resultat;
  } catch (err) {
    await signalerFichierSansLigne(e.apporteurId, cle, e.adminId);
    if ((err as { code?: unknown })?.code === "P2002") return echec(DEJA_ENREGISTREE);
    throw err;
  }
}

const dejaEnAttente = (db: Tx | typeof prisma, apporteurId: string, ids: string[]) =>
  db.apporteurFactureRecue.count({
    where: { apporteurId, statut: "a_controler", commissionIds: { hasSome: ids } },
  });

/**
 * Fichier déposé mais sans ligne : noté au journal (clé seule), pour que l'effacement le retrouve. Rien n'est
 * supprimé automatiquement. La ligne a pu être écrite malgré l'erreur : on la relit avant de noter.
 */
async function signalerFichierSansLigne(
  apporteurId: string,
  cle: string,
  adminId: string,
): Promise<void> {
  try {
    if ((await prisma.apporteurFactureRecue.count({ where: { cleR2: cle } })) > 0) return;
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action: "prime.facture_fichier_sans_ligne",
        targetType: "apporteur",
        targetId: apporteurId,
        changes: { fichiers: [cle] },
      },
    });
  } catch {
    Sentry.captureMessage("apporteurs : fichier de facture sans ligne, non noté au journal");
  }
}

class ChangeEntreTemps extends Error {}

/** « Facture conforme » : référence, commissions, pièce figée et échéance, en une seule transaction. */
export async function declarerConforme(e: {
  id: string;
  cases: readonly string[];
  adminId: string;
  maintenant?: Date;
}): Promise<ResultatFacture & { memePersonne?: boolean }> {
  const maintenant = e.maintenant ?? new Date();
  if (!(Object.keys(CASES_CONTROLE) as CaseControle[]).every((c) => e.cases.includes(c)))
    return echec("Cochez les six contrôles avant de déclarer la facture conforme.");
  const facture = await prisma.apporteurFactureRecue.findUnique({ where: { id: e.id } });
  if (!facture) return echec("Facture inconnue.");
  if (facture.statut !== "a_controler") return echec(DEJA_DECIDEE);
  if (!facture.cleR2) return echec(SANS_FICHIER);
  // ARGENT : pas de virement au vu d'un fichier sans verdict « sain » de l'antivirus.
  const controleFichier = await verifierFichier("ApporteurFactureRecue", facture.id);
  if (controleFichier !== "ok") {
    return echec(messageControle(controleFichier));
  }
  const ids = [...facture.commissionIds].sort();
  const promises = (await lirePrimesAttendues({ apporteurId: facture.apporteurId, ids })).flatMap(
    (p) => p.datesPromises,
  );
  const regle = await regleFactureRecue(facture.apporteurId, jourCivil(facture.recueLe));
  const annee = jourParis(maintenant).slice(0, 4);
  try {
    return await prisma.$transaction(
      async (tx): Promise<ResultatFacture & { memePersonne?: boolean }> => {
        await verrouFacture(tx, facture.apporteurId);
        const lignesAvant = await tx.commissionApporteur.findMany({
          where: { id: { in: ids }, apporteurId: facture.apporteurId },
          select: { factureId: true },
        });
        // Les verrous des primes, toujours dans le même ordre (jamais d'interblocage avec une reprise).
        for (const primeId of lignesAvant.map((l) => l.factureId).sort())
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prime-challenge:${primeId}`}))`;
        const relue = await tx.apporteurFactureRecue.findUnique({ where: { id: e.id } });
        if (relue?.statut !== "a_controler") return echec(DEJA_DECIDEE);
        if (!relue.cleR2) return echec(SANS_FICHIER);
        const lignes = await tx.commissionApporteur.findMany({
          where: { id: { in: ids }, apporteurId: facture.apporteurId },
          select: {
            statut: true,
            montantCents: true,
            autofactureNumero: true,
            autofactureAttenteMotif: true,
            litigeDepuis: true,
          },
        });
        if (lignes.some((l) => l.statut === "en_attente_vigilance"))
          return echec("La prime attend les pièces de vigilance de la personne.");
        if (
          lignes.length !== ids.length ||
          lignes.some(
            (l) =>
              l.statut !== "due" ||
              l.litigeDepuis !== null ||
              l.autofactureNumero !== null ||
              l.autofactureAttenteMotif !== MOTIF_FACTURE_APPORTEUR,
          ) ||
          lignes.reduce((t, l) => t + (l.montantCents ?? 0), 0) !== facture.totalHtCents
        )
          return echec(PAS_EN_ATTENTE);

        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('serie-facture-recue'))`;
        const prefixe = `${PREFIXE_FACTURE_RECUE}${annee}-`;
        const dernier = await tx.apporteurFactureRecue.findFirst({
          where: { reference: { startsWith: prefixe } },
          orderBy: { reference: "desc" },
          select: { reference: true },
        });
        const rang = dernier?.reference ? Number(dernier.reference.slice(prefixe.length)) + 1 : 1;
        const reference = `${prefixe}${String(rang).padStart(4, "0")}`;

        const maj = await tx.commissionApporteur.updateMany({
          where: {
            id: { in: ids },
            statut: "due",
            autofactureNumero: null,
            autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
          },
          data: {
            autofactureNumero: reference,
            // La date de la PIÈCE est celle du contrôle : un mois déjà clos ne change pas.
            autofactureEmiseAt: maintenant,
            autofactureAttenteMotif: null,
            autofactureAttenteDepuis: null,
          },
        });
        if (maj.count !== ids.length) throw new ChangeEntreTemps();
        await figerPiece(tx, {
          numero: reference,
          apporteurId: facture.apporteurId,
          genre: "facture",
          origine: "facture_recue",
          regimeTva: facture.regimeTva,
          numeroTva: facture.numeroTva,
          totalHtCents: facture.totalHtCents,
          totalTvaCents: facture.totalTvaCents,
          totalTtcCents: facture.totalTtcCents,
          emiseAt: maintenant,
        });
        const faite = await tx.apporteurFactureRecue.updateMany({
          where: { id: e.id, statut: "a_controler" },
          data: {
            statut: "conforme",
            reference,
            echeanceLe: dateCivile(echeanceDe(jourCivil(facture.recueLe), promises, regle)),
            mentions: e.cases.filter((c) => c in CASES_CONTROLE),
            decideePar: e.adminId,
            decideeAt: maintenant,
          },
        });
        if (faite.count !== 1) throw new ChangeEntreTemps();
        return { ok: true, id: e.id, memePersonne: facture.saisiePar === e.adminId };
      },
      { timeout: 15_000, maxWait: 15_000 },
    );
  } catch (err) {
    if (err instanceof ChangeEntreTemps) return echec(PAS_EN_ATTENTE);
    throw err;
  }
}

/** « Facture à refaire » : la prime reste due, le même numéro pourra resservir. */
export async function refuserFacture(e: {
  id: string;
  motifCode: string;
  motif: string;
  adminId: string;
}): Promise<ResultatFacture> {
  if (!Object.hasOwn(MOTIFS_REFUS_FACTURE, e.motifCode)) return echec("Choisissez un motif.");
  const r = await prisma.apporteurFactureRecue.updateMany({
    where: { id: e.id, statut: "a_controler" },
    data: {
      statut: "refusee",
      motifCode: e.motifCode as MotifRefusFacture,
      motif: e.motif.trim().slice(0, 300) || null,
      decideePar: e.adminId,
      decideeAt: new Date(),
    },
  });
  return r.count === 1 ? { ok: true, id: e.id } : echec(DEJA_DECIDEE);
}

export interface FactureRecueLue {
  id: string;
  apporteurId: string;
  personne: string;
  statut: string;
  reference: string | null;
  numero: string;
  dateFacture: string;
  recueLe: string;
  regimeTva: string;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  commissionIds: string[];
  saisiePar: string;
  echeanceLe: string | null;
  /** Faux : le fichier a été effacé (effacement d'une personne). */
  fichierPresent: boolean;
}

/** Les factures à contrôler ou à virer (console). Lève si la lecture échoue : la page le dit. */
export async function lireFacturesRecues(): Promise<FactureRecueLue[]> {
  const factures = await prisma.apporteurFactureRecue.findMany({
    where: { statut: { in: ["a_controler", "conforme"] } },
    orderBy: { saisieAt: "asc" },
  });
  if (factures.length === 0) return [];
  // Une facture déjà virée ne s'affiche plus.
  const dues = await prisma.commissionApporteur.findMany({
    where: {
      autofactureNumero: { in: factures.flatMap((f) => (f.reference ? [f.reference] : [])) },
      statut: "due",
    },
    select: { autofactureNumero: true },
  });
  const aVirer = new Set(dues.map((d) => d.autofactureNumero));
  const personnes = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...new Set(factures.map((f) => f.apporteurId))] } },
    select: { id: true, prenom: true, nom: true },
  });
  const nom = new Map(
    personnes.map((p) => [
      p.id,
      [decryptPii(p.prenom), decryptPii(p.nom)].filter(Boolean).join(" "),
    ]),
  );
  return factures
    .filter((f) => f.statut === "a_controler" || aVirer.has(f.reference))
    .map((f) => ({
      id: f.id,
      apporteurId: f.apporteurId,
      personne: nom.get(f.apporteurId) ?? "",
      statut: f.statut,
      reference: f.reference,
      numero: f.numeroFournisseur,
      dateFacture: jourCivil(f.dateFacture),
      recueLe: jourCivil(f.recueLe),
      regimeTva: f.regimeTva,
      totalHtCents: f.totalHtCents,
      totalTvaCents: f.totalTvaCents,
      totalTtcCents: f.totalTtcCents,
      commissionIds: f.commissionIds,
      saisiePar: f.saisiePar,
      echeanceLe: f.echeanceLe ? jourCivil(f.echeanceLe) : null,
      fichierPresent: f.cleR2 !== null,
    }));
}
