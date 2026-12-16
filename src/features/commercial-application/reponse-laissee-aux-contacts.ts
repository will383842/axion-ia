// Réponses des contacts : ce que le relevé des apporteurs LAISSE passer (lot L5b, critique C18).
//
// Une personne à la fois contact (formulaire du site) et apporteur répond sur le fil d'une réponse
// « contact » partie de la console : le message porte notre en-tête `<reponse-<id>@axion-ia.com>`.
// Le relevé des apporteurs (:00, :15, :30, :45) et celui des contacts (:11, :26, :41, :56) lisent la même
// boîte : sans cette garde, le premier à voir le message le rattacherait à la fiche APPORTEUR (mauvaise
// fiche, mauvais salon d'alerte), et le second se tairait sur l'unicité de `zohoMessageId`.
// Il laisse donc passer un message dont l'en-tête désigne la réponse d'une demande qui n'est pas
// celle d'un apporteur ; le relevé des contacts le range sur la bonne fiche (unicité de
// `zohoMessageId` : une seule ligne, quel que soit le relevé qui passe le premier).
//
// 🔑 Éteint (interrupteur des contacts absent ou différent de "true") : rend `false` SANS lire la
// base — le relevé des apporteurs se comporte exactement comme avant ce lot.
// 🔑 Doute (lecture impossible) : `false` — le relevé des apporteurs garde son comportement d'avant.
//
// ⚠️ Atteint par le worker (tsx, hors Next) : ni `server-only`, ni `@/env`.

import { prisma } from "@/lib/prisma";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import {
  idReponseDepuisEntetes,
  type Entetes,
} from "@/lib/commercial-application/reponse-entrante";

/** Interrupteur du relevé des contacts (worker). Déclaré ici pour que le relevé des apporteurs n'importe pas l'autre. */
export const INTERRUPTEUR_CONTACTS = "CONTACTS_REPONSES_RECUES_ENABLED";

export async function reponseRevientAuxContacts(
  entetes: Entetes | null,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<boolean> {
  if (env[INTERRUPTEUR_CONTACTS] !== "true") return false;
  const ids = idReponseDepuisEntetes(entetes);
  if (ids.length === 0) return false;
  try {
    const reponses = await prisma.submissionReply.findMany({
      where: { id: { in: ids } },
      select: { submission: { select: { details: true, deletedAt: true } } },
    });
    return reponses.some(
      (r) => r.submission.deletedAt === null && !estApporteur(r.submission.details),
    );
  } catch {
    return false;
  }
}
