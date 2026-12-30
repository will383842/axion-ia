/**
 * Le registre des vérifications d'entreprise (contrat, article 3.5) : écriture, et lecture de la
 * réserve de 30 jours que la Société s'impose ensuite.
 *
 * L'écriture LÈVE : l'appelant ne donne alors pas la réponse. « Vérifier » garde chaque réponse ;
 * « Trouver » ne garde que la FICHE OUVERTE qui répond « disponible », une fois par établissement et
 * par jour (la relire n'ajoute rien) ; la liste des résultats n'est pas une vérification.
 *
 * La réserve ne vise que les démarches de la Société. Quand l'entreprise l'appelle elle-même, la Société
 * répond : `prendreEnChargeDansTx` ne lit pas ce registre, seul le geste de la console le lit.
 */

import { createHash, randomUUID } from "node:crypto";

import { prisma } from "@/lib/prisma";

import { idsApporteursHorsEssai, idsDossiersEssai } from "./dossiers-essai-lecture";
import { lireEtablissements, memePerimetre, signeAvant26 } from "./etablissement-presentation";
import { JOURS_SANS_DECLARATION_APRES_FIN, jourParis } from "./regle-attribution";
import { finDuNiemeJourParis } from "./regles";
import { tableAbsente } from "./reservation-presentation";

const JOUR_MS = 86_400_000;

/** Les trois réponses. Ici, et non dans `verifier-disponibilite.ts` : le WORKER lit ce module. */
export type Disponibilite = "disponible" | "non_disponible" | "deja_a_vous";

/** « Vérifier une entreprise » : une ligne par vérification, quelle que soit la réponse. */
export async function enregistrerVerification(
  apporteurId: string,
  siret: string,
  reponse: Disponibilite,
  maintenant: Date = new Date(),
): Promise<void> {
  await prisma.apporteurVerification.createMany({
    data: [
      {
        id: randomUUID(),
        apporteurId,
        origine: "verifier",
        siren: siret.slice(0, 9),
        siret,
        reponse,
        verifieeAt: maintenant,
      },
    ],
  });
}

/** La même fiche, ouverte le même jour (Paris) par le même apporteur : le même identifiant. */
function idDuJour(apporteurId: string, siret: string, maintenant: Date): string {
  const h = createHash("sha256")
    .update(JSON.stringify(["trouver", apporteurId, siret, jourParis(maintenant)]))
    .digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** « Trouver » : l'apporteur a ouvert la fiche d'un établissement « disponible ». */
export async function enregistrerFicheOuverte(
  apporteurId: string,
  siret: string,
  maintenant: Date = new Date(),
): Promise<void> {
  await prisma.apporteurVerification.createMany({
    data: [
      {
        id: idDuJour(apporteurId, siret, maintenant),
        apporteurId,
        origine: "trouver",
        siren: siret.slice(0, 9),
        siret,
        reponse: "disponible",
        verifieeAt: maintenant,
      },
    ],
    skipDuplicates: true,
  });
}

/**
 * Fin de la réserve (article 3.5) : dans les 30 jours qui suivent une vérification, la Société ne
 * prend pas l'entreprise en charge. `null` : aucune réserve. Seule une réponse « disponible » compte :
 * une entreprise déjà connue de la Société, ou occupée ce jour-là, a reçu une autre réponse.
 * `siret` nul : l'entreprise entière. Dossiers d'essai écartés. Table pas encore migrée : aucune.
 */
export async function finReserveVerification(
  siren: string,
  siret: string | null,
  maintenant: Date,
): Promise<Date | null> {
  let lignes: { apporteurId: string; siret: string | null; verifieeAt: Date }[];
  try {
    lignes = await prisma.apporteurVerification.findMany({
      where: {
        siren,
        reponse: "disponible",
        verifieeAt: {
          gte: new Date(maintenant.getTime() - (JOURS_SANS_DECLARATION_APRES_FIN + 2) * JOUR_MS),
        },
      },
      orderBy: { verifieeAt: "desc" },
      select: { apporteurId: true, siret: true, verifieeAt: true },
    });
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
  if (lignes.length === 0) return null;
  const ids = [...new Set(lignes.map((l) => l.apporteurId))];
  const [essais, dossiers] = await Promise.all([
    idsDossiersEssai(ids),
    prisma.apporteurReseau.findMany({
      where: { id: { in: ids } },
      select: { id: true, signatureApporteur: true },
    }),
  ]);
  const signatures = new Map(dossiers.map((d) => [d.id, d.signatureApporteur]));
  const visee = { siret, entreprise: siret === null, exclus: [] };
  const derniere = lignes.find(
    (l) =>
      !essais.has(l.apporteurId) &&
      // Contrat signé avant la 2.6 : l'entreprise entière, comme à la déclaration.
      memePerimetre(visee, {
        siret: l.siret,
        entreprise: signeAvant26(signatures.get(l.apporteurId)),
        exclus: [],
      }),
  );
  if (!derniere) return null;
  // « Les 30 jours qui suivent » : le jour de la vérification est le premier, on en compte donc 31.
  const fin = finDuNiemeJourParis(derniere.verifieeAt, JOURS_SANS_DECLARATION_APRES_FIN + 1);
  return fin.getTime() > maintenant.getTime() ? fin : null;
}

const jourDe = (d: Date, jours: number) => jourParis(finDuNiemeJourParis(d, jours));

/**
 * La même réserve, pour la liste « ne pas démarcher » du CRM : une clé (SIRET, ou SIREN pour un contrat
 * d'avant la 2.6) et son dernier jour, inclus. L'apporteur a ensuite déclaré l'entreprise : le même
 * article permet à la Société de la contacter, la clé repart donc avec la veille de la vérification
 * (levée) ; la réserve due à un autre apporteur demeure. Table pas encore migrée : liste vide ; toute
 * autre erreur remonte.
 */
export async function abstentionsDesVerifications(
  maintenant: Date,
): Promise<{ cle: string; finLe: string }[]> {
  let lignes: {
    apporteurId: string;
    siren: string | null;
    siret: string | null;
    verifieeAt: Date;
  }[];
  try {
    lignes = await prisma.apporteurVerification.findMany({
      where: {
        reponse: "disponible",
        effaceeAt: null,
        verifieeAt: {
          gte: new Date(maintenant.getTime() - (JOURS_SANS_DECLARATION_APRES_FIN + 2) * JOUR_MS),
        },
      },
      select: { apporteurId: true, siren: true, siret: true, verifieeAt: true },
    });
  } catch (err) {
    if (tableAbsente(err)) return [];
    throw err;
  }
  if (lignes.length === 0) return [];
  const ids = [...new Set(lignes.map((l) => l.apporteurId))];
  const [horsEssai, dossiers, declarations] = await Promise.all([
    idsApporteursHorsEssai(ids),
    prisma.apporteurReseau.findMany({
      where: { id: { in: ids } },
      select: { id: true, signatureApporteur: true },
    }),
    prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: ids }, statut: { in: ["reservee", "confirmee"] } },
      select: { id: true, apporteurId: true, siren: true },
    }),
  ]);
  const signatures = new Map(dossiers.map((d) => [d.id, d.signatureApporteur]));
  const etablissements = await lireEtablissements(declarations.map((p) => p.id));
  const aujourdhui = jourParis(maintenant);
  const fins: { cle: string; finLe: string }[] = [];
  for (const l of lignes) {
    if (!l.siren || !l.siret || !horsEssai.has(l.apporteurId)) continue;
    const fin = jourDe(l.verifieeAt, JOURS_SANS_DECLARATION_APRES_FIN + 1);
    if (fin < aujourdhui) continue;
    const entreprise = signeAvant26(signatures.get(l.apporteurId));
    const verifiee = { siret: l.siret, entreprise, exclus: [] };
    const declaree = declarations.some(
      (p) =>
        p.apporteurId === l.apporteurId &&
        p.siren === l.siren &&
        memePerimetre(verifiee, etablissements.get(p.id)!),
    );
    fins.push({
      cle: entreprise ? l.siren : l.siret,
      finLe: declaree ? jourDe(l.verifieeAt, 0) : fin,
    });
  }
  return fins;
}
