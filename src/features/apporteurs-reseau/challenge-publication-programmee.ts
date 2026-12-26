/**
 * Challenges d'apporteurs — PUBLICATION PROGRAMMÉE (lot 5-D3).
 *
 * Toute publication, même programmée, demande un accord pour CE challenge, CE règlement et CETTE
 * date : la programmation l'enregistre (empreinte de la règle, niveaux compris, et ligne
 * d'historique). L'étape du passage quotidien ne publie que le jour dit, seulement si la règle est
 * encore exactement celle de l'accord, et repasse par les contrôles de la publication. Éteinte, elle
 * ne lit rien. Elle n'annonce jamais : aucun e-mail. Module sans `server-only` (worker).
 */
import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { publierChallenge } from "./challenge-donnees";
import { afficheDepuisBase } from "./challenge-affiche-cartes";
import { MESSAGES_ERREUR } from "./challenge-messages";
import {
  empreinteChallenge,
  jourParisDe,
  jourValide,
  type CritereChallenge,
  type ProduitChallenge,
} from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { publicationProgrammeeActive } from "./interrupteur-challenges-publication-programmee";
import { nomErreurNeutre } from "./nom-erreur-neutre";

export const MOTIF_ACCORD_MAX = 300;
const ACCORD = "programmation";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

interface LigneProgrammable {
  id: string;
  titre: string;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  produit: string;
  critere: string;
  seuil: number;
  primeHtCents: number;
  reglement: string;
  affiche: unknown;
  version: number | null;
}

/**
 * Empreinte de ce que l'accord couvre : la règle complète, plus les niveaux s'il y en a plus d'un
 * (celle d'un challenge à un seuil est celle de la publication).
 */
export async function empreinteProgrammee(c: LigneProgrammable): Promise<string> {
  const base = empreinteChallenge({
    titre: c.titre,
    debutLe: enJour(c.debutLe),
    finLe: enJour(c.finLe),
    paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
    produit: c.produit as ProduitChallenge,
    critere: c.critere as CritereChallenge,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    reglement: c.reglement,
    affiche: afficheDepuisBase(c.affiche),
  });
  const paliers = await prisma.challengePalier.findMany({
    where: { challengeId: c.id, versionReglement: c.version ?? 1 },
    orderBy: { rang: "asc" },
    select: { rang: true, seuilJournees: true, montantHtCents: true },
  });
  if (paliers.length <= 1) return base;
  return createHash("sha256")
    .update(
      JSON.stringify([base, paliers.map((p) => [p.rang, p.seuilJournees, p.montantHtCents])]),
      "utf8",
    )
    .digest("hex");
}

export type ResultatProgrammation = { ok: true } | { ok: false; message: string };

const non = (message: string): ResultatProgrammation => ({ ok: false, message });

export interface DemandeProgrammation {
  id: string;
  /** Jour de Paris de la publication. */
  jour: string;
  /** Version de la ligne relue à l'écran. */
  version: string;
  /** Empreinte du règlement montré à l'écran : c'est lui qui reçoit l'accord. */
  empreinte: string;
  /** Qui a donné le oui, quand : sans nom d'apporteur. */
  accord: string;
  auteur: string;
  aujourdhui: string;
  confirmeDejaCommence: boolean;
  confirmeAffiche: boolean;
}

export async function programmerPublication(
  d: DemandeProgrammation,
): Promise<ResultatProgrammation> {
  if (!publicationProgrammeeActive()) return non(MESSAGES_ERREUR.eteint);
  const accord = d.accord.trim();
  if (!accord || accord.length > MOTIF_ACCORD_MAX)
    return non("Indiquez la référence de l'accord pour ce challenge, ce règlement et cette date.");
  if (!jourValide(d.jour) || d.jour <= d.aujourdhui)
    return non("La date de publication doit être après aujourd'hui.");
  const c = await prisma.challengeApporteur.findUnique({ where: { id: d.id } });
  if (!c || c.statut !== "brouillon") return non(MESSAGES_ERREUR.pas_publiable);
  if (c.majAt.toISOString() !== d.version) return non(MESSAGES_ERREUR.modifie);
  if (c.paiementJusquAu === null) return non(MESSAGES_ERREUR.sans_date_limite);
  if (d.jour > enJour(c.finLe)) return non(MESSAGES_ERREUR.termine);
  if (d.jour > enJour(c.debutLe) && !d.confirmeDejaCommence)
    return non(MESSAGES_ERREUR.deja_commence);
  const cartes = afficheDepuisBase(c.affiche)?.cartes.length ? true : false;
  if (cartes && !d.confirmeAffiche) return non(MESSAGES_ERREUR.cases);
  if ((await empreinteProgrammee(c)) !== d.empreinte) return non(MESSAGES_ERREUR.modifie);

  return prisma.$transaction(
    async (tx) => {
      const r = await tx.challengeApporteur.updateMany({
        where: { id: d.id, statut: "brouillon", majAt: c.majAt },
        data: {
          publicationProgrammeeLe: new Date(`${d.jour}T08:00:00.000Z`),
          programmeePar: d.auteur,
          programmeeAt: new Date(),
          programmeeEmpreinte: d.empreinte,
          programmeeDejaCommence: d.confirmeDejaCommence,
        },
      });
      if (r.count !== 1) return non(MESSAGES_ERREUR.modifie);
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: d.id,
          apres: { geste: ACCORD, jour: d.jour, empreinte: d.empreinte, cartes },
          auteur: d.auteur,
          motif: accord,
        },
      });
      return { ok: true } as const;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function annulerProgrammation(
  id: string,
  auteur: string,
): Promise<ResultatProgrammation> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.challengeApporteur.updateMany({
      where: { id, statut: "brouillon", publicationProgrammeeLe: { not: null } },
      data: {
        publicationProgrammeeLe: null,
        programmeePar: null,
        programmeeAt: null,
        programmeeEmpreinte: null,
        programmeeDejaCommence: null,
      },
    });
    if (r.count !== 1) return non("Aucune programmation à annuler.");
    await tx.challengeHistorique.create({
      data: {
        objetType: "challenge",
        objetId: id,
        apres: { geste: "programmation_annulee" },
        auteur,
        motif: "annulation",
      },
    });
    return { ok: true } as const;
  });
}

/** Vrai si l'historique porte un accord pour ce jour et cette règle, non annulé depuis. */
async function lireAccord(
  id: string,
  jour: string,
  empreinte: string,
): Promise<{ cartes: boolean } | null> {
  const dernier = await prisma.challengeHistorique.findMany({
    where: { objetType: "challenge", objetId: id },
    orderBy: { creeAt: "desc" },
    take: 50,
    select: { apres: true, auteur: true },
  });
  for (const h of dernier) {
    const a = h.apres as Record<string, unknown> | null;
    if (a?.["geste"] === "programmation_annulee") return null;
    if (a?.["geste"] !== ACCORD) continue;
    return a["jour"] === jour && a["empreinte"] === empreinte && h.auteur
      ? { cartes: a["cartes"] === true }
      : null;
  }
  return null;
}

async function alerter(id: string, jour: string, pourquoi: string, maintenant: Date) {
  await alerteInterne({
    jobId: `challenge-publication-programmee-${id}-${jour}`,
    code: "challenge_publication_programmee_refusee",
    titre: "Challenge : la publication programmée n'a pas eu lieu",
    message: `${pourquoi} Rien n'est publié. Ouvrez le calendrier des challenges.`,
    cibleType: "challenge_apporteur",
    cibleId: id,
    chemin: "apporteurs/challenges/calendrier",
    maintenant,
  });
}

/** L'étape du passage quotidien. Rend le nombre de challenges publiés. */
export async function etapePublicationProgrammee(maintenant: Date): Promise<number> {
  if (!publicationProgrammeeActive()) return 0;
  const aujourdhui = jourParisDe(maintenant);
  const prevus = await prisma.challengeApporteur.findMany({
    where: { statut: "brouillon", publicationProgrammeeLe: { not: null }, suspenduLe: null },
    orderBy: { publicationProgrammeeLe: "asc" },
  });
  let publies = 0;
  for (const c of prevus) {
    const jour = jourParisDe(c.publicationProgrammeeLe!);
    if (aujourdhui < jour) continue;
    try {
      // L'accord nomme une date : passée, elle n'autorise plus rien.
      if (aujourdhui > jour) {
        await alerter(c.id, jour, "La date prévue est passée.", maintenant);
        continue;
      }
      const accord =
        c.programmeePar && c.programmeeEmpreinte
          ? await lireAccord(c.id, jour, c.programmeeEmpreinte)
          : null;
      if (!accord) {
        await alerter(c.id, jour, "Aucun accord enregistré pour cette date.", maintenant);
        continue;
      }
      if ((await empreinteProgrammee(c)) !== c.programmeeEmpreinte) {
        await alerter(c.id, jour, "Le challenge a changé depuis l'accord.", maintenant);
        continue;
      }
      // Plusieurs niveaux sans le programme à niveaux : seul le premier serait payé.
      if (
        !challengesPaliersActifs() &&
        (await prisma.challengePalier.count({ where: { challengeId: c.id } })) > 1
      ) {
        await alerter(c.id, jour, MESSAGES_ERREUR.paliers_eteint, maintenant);
        continue;
      }
      const r = await publierChallenge(c.id, c.programmeePar!, c.majAt.toISOString(), {
        aujourdhui,
        confirmeDejaCommence: c.programmeeDejaCommence === true,
        confirmeAffiche: accord.cartes,
        annoncer: false,
      });
      if (!r.ok) {
        await alerter(c.id, jour, r.message, maintenant);
        continue;
      }
      publies += 1;
      await prisma.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: c.id,
          apres: { statut: "publie", programmee: jour },
          auteur: c.programmeePar,
          motif: "publication programmée",
        },
      });
    } catch (err) {
      console.error("[challenge] publication programmée en échec :", nomErreurNeutre(err));
      await alerter(c.id, jour, "La publication a échoué.", maintenant);
    }
  }
  return publies;
}
