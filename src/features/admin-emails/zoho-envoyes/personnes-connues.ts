// RAPPROCHEMENT « PERSONNE CONNUE » — e-mails écrits à la main dans Zoho (2026-12).
//
// Un e-mail du dossier « Envoyés » n'est enregistré que si son destinataire est une personne que
// le site connaît déjà. Une personne inconnue : rien n'est écrit, aucun en-tête n'est lu.
//
// Le rapprochement se fait par EMPREINTE (`hashEmailForLookup`), jamais par adresse en clair —
// sauf `Client.contactEmail`, seule source en clair (`citext`), comparée par adresse.
//
// ⚠️ Tourne dans le WORKER : ni `server-only`, ni `@/env`.

import { prisma } from "@/lib/prisma";
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";

type Lecture = (empreintes: string[]) => Promise<Array<string | null>>;

/** Une requête par source, une seule colonne d'empreinte lue ; les lignes supprimées sont exclues. */
const SOURCES: ReadonlyArray<{ nom: string; lire: Lecture }> = [
  {
    nom: "submission",
    lire: async (e) =>
      (
        await prisma.submission.findMany({
          where: { contactEmailHash: { in: e }, deletedAt: null },
          select: { contactEmailHash: true },
        })
      ).map((l) => l.contactEmailHash),
  },
  {
    nom: "apporteur",
    lire: async (e) =>
      (
        await prisma.apporteurReseau.findMany({
          where: { emailHash: { in: e } },
          select: { emailHash: true },
        })
      ).map((l) => l.emailHash),
  },
  {
    nom: "contact-crm",
    lire: async (e) =>
      (
        await prisma.clientContactAdresse.findMany({
          where: { emailHash: { in: e }, effaceLe: null },
          select: { emailHash: true },
        })
      ).map((l) => l.emailHash),
  },
  {
    nom: "candidature",
    lire: async (e) =>
      (
        await prisma.jobApplication.findMany({
          where: { emailHash: { in: e } },
          select: { emailHash: true },
        })
      ).map((l) => l.emailHash),
  },
  {
    nom: "formateur",
    lire: async (e) =>
      (
        await prisma.trainer.findMany({
          where: { emailHash: { in: e } },
          select: { emailHash: true },
        })
      ).map((l) => l.emailHash),
  },
  {
    nom: "presentation",
    lire: async (e) =>
      (
        await prisma.presentationEntreprise.findMany({
          where: { personneEmailHash: { in: e } },
          select: { personneEmailHash: true },
        })
      ).map((l) => l.personneEmailHash),
  },
];

/**
 * Le sous-ensemble des empreintes qui correspondent à une personne connue.
 * `adressesParEmpreinte` (empreinte → adresse normalisée) sert à `Client.contactEmail`, en clair.
 * Liste vide : aucune requête. Une source dont la table manque (`P2021`) est sautée.
 */
export async function empreintesConnues(
  empreintes: readonly string[],
  adressesParEmpreinte: ReadonlyMap<string, string> = new Map(),
): Promise<Set<string>> {
  const liste = [...new Set(empreintes)];
  const connues = new Set<string>();
  if (liste.length === 0) return connues;

  const parSource = SOURCES.map(async (s) => {
    try {
      for (const h of await s.lire(liste)) if (h) connues.add(h);
    } catch (e) {
      if (!estTableAbsente(e)) throw e;
    }
  });

  const parClient = (async () => {
    const adresses = liste.map((h) => adressesParEmpreinte.get(h)).filter((a): a is string => !!a);
    if (adresses.length === 0) return;
    const empreinteDe = new Map([...adressesParEmpreinte].map(([h, a]) => [a, h]));
    try {
      const lignes = await prisma.client.findMany({
        where: { contactEmail: { in: adresses } },
        select: { contactEmail: true },
      });
      for (const l of lignes) {
        const h = l.contactEmail ? empreinteDe.get(l.contactEmail.trim().toLowerCase()) : undefined;
        if (h) connues.add(h);
      }
    } catch (e) {
      if (!estTableAbsente(e)) throw e;
    }
  })();

  await Promise.all([...parSource, parClient]);
  return connues;
}
