/**
 * « Prestations sans demande » (C12, M06, M07) : devis livrés pour lesquels aucune demande d'avis
 * n'existe, avec la raison. Lecture seule ; l'adresse n'est jamais renvoyée en clair.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import type { ReglageDemandes } from "@/lib/reviews/demandes";
import { lireReglageDemandes } from "./demandes-reglages";
import { lireCandidatsFin } from "./signaux-fin-prestation";

export type RaisonSansDemande =
  "interrupteur_eteint" | "avant_activation" | "aucune_adresse" | "a_traiter";

export const LIBELLE_RAISON: Record<RaisonSansDemande, string> = {
  interrupteur_eteint: "Les demandes aux clients sont éteintes",
  avant_activation: "Livrée avant l'allumage des demandes (jamais sollicitée)",
  aucune_adresse: "Aucune adresse e-mail pour ce client",
  a_traiter: "Pas encore traitée, ou écartée par une règle (adresse déjà sollicitée)",
};

export interface LigneSansDemande {
  readonly devisId: string;
  /** Clé de la prestation quand elle n'a pas de devis (`devisId` vide). */
  readonly entiteType: string;
  readonly entiteId: string;
  /** Libellé de la prestation (« devis AXI-DEV-… », « session », « coaching »…). */
  readonly numero: string;
  /** Signal qui l'a montrée : devis livré, session réalisée, fin prévue dépassée, facture payée. */
  readonly signal: string;
  readonly client: string;
  readonly livreAt: Date;
  readonly raison: RaisonSansDemande;
  readonly aUneAdresse: boolean;
}

/** Fonction pure, testée : la raison pour laquelle une prestation n'a pas de demande. */
export function raisonSansDemande(
  reglage: ReglageDemandes,
  livreAt: Date,
  aUneAdresse: boolean,
): RaisonSansDemande {
  if (!reglage.actif || reglage.depuis === null) return "interrupteur_eteint";
  if (livreAt.getTime() < reglage.depuis.getTime()) return "avant_activation";
  if (!aUneAdresse) return "aucune_adresse";
  return "a_traiter";
}

export async function listerPrestationsSansDemande(limite = 100): Promise<LigneSansDemande[]> {
  const reglage = await lireReglageDemandes("clients");
  const devis = await prisma.devis.findMany({
    where: { livreAt: { not: null } },
    orderBy: { livreAt: "desc" },
    take: limite * 3,
    select: {
      id: true,
      numero: true,
      livreAt: true,
      client: { select: { contactEmail: true, raisonSociale: true, contactNom: true } },
    },
  });
  const deja = devis.length
    ? await prisma.reviewInvitation.findMany({
        where: {
          publicCible: "client",
          entiteType: "Devis",
          entiteId: { in: devis.map((d) => d.id) },
        },
        select: { entiteId: true },
      })
    : [];
  const pris = new Set(deja.map((d) => d.entiteId));
  const lignes: LigneSansDemande[] = [];
  for (const d of devis) {
    if (pris.has(d.id) || !d.livreAt) continue;
    let adresse = false;
    try {
      const e = d.client.contactEmail ? decryptPii(d.client.contactEmail) : null;
      adresse = !!e && isDecryptedEmailUsable(e);
    } catch {
      adresse = false;
    }
    lignes.push({
      devisId: d.id,
      entiteType: "Devis",
      entiteId: d.id,
      numero: d.numero,
      signal: "devis_livre",
      client: d.client.raisonSociale ?? d.client.contactNom ?? "Client",
      livreAt: d.livreAt,
      raison: raisonSansDemande(reglage, d.livreAt, adresse),
      aUneAdresse: adresse,
    });
    if (lignes.length >= limite) break;
  }
  // Autres signaux (session réalisée, fin prévue dépassée, facture finale payée, coaching) :
  // lecture seule, fenêtre d'un an, jamais celles qui ont déjà une demande.
  try {
    const f = { debut: new Date(Date.now() - 365 * 86_400_000), fin: new Date() };
    const candidats = await lireCandidatsFin(f);
    const dejaCle = new Set(lignes.map((l) => `Devis:${l.devisId}`));
    const dejaIds = candidats.length
      ? await prisma.reviewInvitation.findMany({
          where: { publicCible: "client", entiteId: { in: candidats.map((c) => c.entiteId) } },
          select: { entiteType: true, entiteId: true },
        })
      : [];
    for (const d of dejaIds) dejaCle.add(`${d.entiteType}:${d.entiteId}`);
    for (const c of candidats) {
      if (lignes.length >= limite) break;
      const cle = `${c.entiteType}:${c.entiteId}`;
      if (dejaCle.has(cle)) continue;
      dejaCle.add(cle);
      lignes.push({
        devisId: c.entiteType === "Devis" ? c.entiteId : "",
        entiteType: c.entiteType,
        entiteId: c.entiteId,
        numero: LIBELLE_ENTITE[c.entiteType] ?? "prestation",
        signal: c.signal,
        client: c.entreprise ?? "Client",
        livreAt: c.dateSignal,
        raison: raisonSansDemande(reglage, c.dateSignal, c.email !== null),
        aUneAdresse: c.email !== null,
      });
    }
  } catch {
    // la liste des devis livrés reste affichée même si cette lecture échoue
  }
  return lignes;
}

const LIBELLE_ENTITE: Record<string, string> = {
  Devis: "devis (session ou prestation)",
  TrainingSession: "session de formation",
  AuditMission: "mission d'audit",
  CoachingContract: "accompagnement coaching",
  CoachingSession: "séance de coaching",
  FactureFormation: "facture payée",
};
