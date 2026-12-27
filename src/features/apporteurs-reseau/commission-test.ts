/**
 * Commission de test de 1 € (outil de la console, super administrateur seul).
 *
 * Sert à Will à essayer le circuit de bout en bout : vigilance, autofacture AXI-APP à la prochaine
 * facturation, alerte Telegram, bouton « Payé », relevé. La ligne est écrite par le MÊME chemin que
 * les autres commissions écrites à la main (`commissionApporteur.create`, comme la prime de challenge) :
 * activité `prime_challenge` (aucune facture client, aucune prestation à réaliser, jamais reprise par un
 * avoir client), montant FIXE de 100 centimes HT, statut déterminé par `statutApresVigilance`. Aucun
 * calcul d'argent ici, aucune migration.
 *
 * Étiquette lisible : le champ `palier` porte « TEST 1 € ».
 * Idempotence tenue par la BASE : le `factureId` est dérivé de l'apporteur (UUID déterministe), et la
 * contrainte unique existante (`factureId`, `apporteurId`, `parrainage`) refuse une seconde ligne.
 *
 * ⚠️ Atteint par la console : jamais de `delete` ni de `deleteMany` ici.
 */

import { createHash } from "node:crypto";

import * as Sentry from "@sentry/nextjs";

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { erreurNeutre } from "./nom-erreur-neutre";
import { demanderVigilance, statutApresVigilance } from "./commissions";
import { preuveContrat } from "./preuve-contrat";
import { ACTIVITE_PRIME_CHALLENGE, PALIER_COMMISSION_TEST } from "./prime-challenge";
import { versionContratSignee } from "./regles";

export const MONTANT_COMMISSION_TEST_CENTS = 100;
export { PALIER_COMMISSION_TEST };

export type ResultatCommissionTest =
  | { ok: true; commissionId: string; statut: "due" | "en_attente_vigilance" }
  | { ok: false; code: "inconnu" | "non_signe" | "deja"; message: string };

const MESSAGES = {
  inconnu: "Apporteur introuvable.",
  non_signe: "Cet apporteur n'a pas de contrat signé en cours : commission de test impossible.",
  deja: "Une commission de test existe déjà pour cet apporteur : une seule par apporteur.",
} as const;

const refus = (code: keyof typeof MESSAGES) => ({
  ok: false as const,
  code,
  message: MESSAGES[code],
});

/** UUID déterministe (forme v5) de la commission de test d'un apporteur : porte l'unicité en base. */
export function factureIdDeTest(apporteurId: string): string {
  const h = createHash("sha1").update(`commission-test-1eur:${apporteurId}`).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

/** Les apporteurs au contrat signé en cours, pour la liste déroulante. */
export async function lireApporteursSignes(): Promise<Array<{ id: string; libelle: string }>> {
  const lus = await prisma.apporteurReseau.findMany({
    where: {
      statut: "signe",
      resilieAt: null,
      signeParApporteurAt: { not: null },
      signeParSocieteAt: { not: null },
    },
    select: { id: true, prenom: true, nom: true, denomination: true },
    orderBy: { creeAt: "asc" },
    take: 300,
  });
  return lus.map((a) => {
    const personne = `${decryptPii(a.prenom)} ${decryptPii(a.nom)}`.trim();
    return { id: a.id, libelle: a.denomination ? `${personne} (${a.denomination})` : personne };
  });
}

const estDoublon = (err: unknown) => (err as { code?: unknown } | null)?.code === "P2002";

/** Crée la commission de test de 1 € HT d'un apporteur signé. Ne contrôle NI l'accès NI l'interrupteur (l'action le fait). */
export async function creerCommissionTest(
  apporteurId: string,
  maintenant: Date,
): Promise<ResultatCommissionTest> {
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      statut: true,
      signeParSocieteAt: true,
      signeParApporteurAt: true,
      resilieAt: true,
      signatureApporteur: true,
      contratSigneCle: true,
    },
  });
  if (!apporteur) return refus("inconnu");
  if (
    apporteur.statut !== "signe" ||
    !apporteur.signeParApporteurAt ||
    !apporteur.signeParSocieteAt ||
    preuveContrat(apporteur) === "signature_absente" ||
    apporteur.resilieAt
  )
    return refus("non_signe");

  const existante = await prisma.commissionApporteur.findFirst({
    where: { apporteurId, activite: ACTIVITE_PRIME_CHALLENGE, palier: PALIER_COMMISSION_TEST },
    select: { id: true },
  });
  if (existante) return refus("deja");

  const vigilance = await statutApresVigilance(
    apporteurId,
    MONTANT_COMMISSION_TEST_CENTS,
    maintenant,
  );
  let creee: { id: string };
  try {
    creee = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        presentationId: null,
        factureId: factureIdDeTest(apporteurId),
        parrainage: false,
        activite: ACTIVITE_PRIME_CHALLENGE,
        palier: PALIER_COMMISSION_TEST,
        prixPublicHtCents: null,
        factureHtCents: 0,
        montantCents: MONTANT_COMMISSION_TEST_CENTS,
        statut: vigilance.statut,
        regleAppliquee: "prime_challenge",
        versionContrat: versionContratSignee(apporteur.signatureApporteur),
      },
      select: { id: true },
    });
  } catch (err) {
    if (estDoublon(err)) return refus("deja");
    throw err;
  }
  // Après l'écriture, comme les autres créations : le seuil de vigilance déclenche la demande de pièces.
  if (vigilance.demander) {
    try {
      await demanderVigilance(apporteurId, "premiere");
    } catch (err) {
      // l'écriture est faite ; la demande sera reprise par le passage. L'échec est visible (nom neutre seulement).
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "apporteurs-commission-test-vigilance" },
      });
    }
  }
  return { ok: true, commissionId: creee.id, statut: vigilance.statut };
}
