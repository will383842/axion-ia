/**
 * Réseau d'apporteurs — « Contrat envoyé le JJ/MM » : UNE seule règle, lue partout (2026-12-07).
 *
 * La date est le plus récent `email_logs.sent_at` des envois RÉELLEMENT partis :
 *   · gabarit « lien du dossier » (`apporteur-dossier-lien`) sur le dossier du réseau, OU
 *     gabarit « Retenu » (`apporteur-issue-retenu`) sur une fiche de la même personne (même
 *     empreinte d'adresse) ;
 *   · `status = 'sent'` ET `sent_at` posé : ni en attente, ni en échec, ni rejeté ;
 *   · hors relances automatiques (clé d'envoi `apporteur-dossier-rappel-…`).
 *
 * L'ANTI-DOUBLE-ENVOI (`dernierLienEnvoyeLe`, `verification.ts`) reste une autre lecture, à
 * dessein : il doit compter les envois engagés (`pending`). Ici, on AFFICHE ce qui est parti.
 *
 * Lecture seule, un nombre FIXE de requêtes pour toute la liste (jamais une par ligne).
 * Aucune pièce jointe ici : la liste fermée des lecteurs des annexes le refuserait.
 *
 * Pas de `server-only` (2026-12-08) : le worker lit le dossier des apporteurs par
 * `etape-apporteur-liste` (archivage des « Sans nouvelles »), et `server-only` n'y
 * résout pas. Le module ne lit que Prisma ; aucun secret, aucune écriture.
 */

import { prisma } from "@/lib/prisma";
import { PREFIXE_RAPPEL_DOSSIER } from "@/lib/commercial-application/etape-suivi-apporteur";

/** Le gabarit du lien du dossier envoyé seul (`apporteurs-reseau/envois.ts`). */
const GABARIT_LIEN_DOSSIER = "apporteur-dossier-lien";
/** L'e-mail « Retenu » (`admin-rendezvous/issue-apporteur.ts`, `GABARIT_ISSUE_RETENU`). */
const GABARIT_RETENU = "apporteur-issue-retenu";

export interface PersonneContrat {
  /** Clé de rendu : la même revient dans la table résultat. */
  readonly cle: string;
  /** Fiches (`submissions`) connues de la personne. */
  readonly submissionIds?: readonly string[];
  readonly apporteurId?: string | null;
  /** Empreinte de l'adresse (`contactEmailHash` / `emailHash`). */
  readonly emailHash?: string | null;
}

function nonVides(valeurs: readonly (string | null | undefined)[]): string[] {
  return [...new Set(valeurs.filter((v): v is string => !!v))];
}

/**
 * La date d'envoi du contrat de chaque personne ; clé absente = jamais envoyé.
 * Quatre lectures au plus, quel que soit le nombre de personnes.
 */
export async function lireContratEnvoyeLe(
  personnes: readonly PersonneContrat[],
): Promise<Map<string, Date>> {
  const resultat = new Map<string, Date>();
  if (personnes.length === 0) return resultat;

  const idsFiches = nonVides(personnes.flatMap((p) => p.submissionIds ?? []));
  const idsDossiers = nonVides(personnes.map((p) => p.apporteurId));
  const hashDonnes = nonVides(personnes.map((p) => p.emailHash));

  // 1. L'empreinte des fiches données : une personne a souvent plusieurs lignes.
  const fichesDonnees = idsFiches.length
    ? await prisma.submission.findMany({
        where: { id: { in: idsFiches } },
        select: { id: true, contactEmailHash: true },
      })
    : [];
  const hashDeFiche = new Map(fichesDonnees.map((f) => [f.id, f.contactEmailHash]));

  // 2. Les dossiers du réseau de ces personnes (id, fiche d'origine ou empreinte).
  const hashRecherches = nonVides([...hashDonnes, ...fichesDonnees.map((f) => f.contactEmailHash)]);
  const dossiers =
    idsDossiers.length || idsFiches.length || hashRecherches.length
      ? await prisma.apporteurReseau.findMany({
          where: {
            OR: [
              ...(idsDossiers.length ? [{ id: { in: idsDossiers } }] : []),
              ...(idsFiches.length ? [{ submissionId: { in: idsFiches } }] : []),
              ...(hashRecherches.length ? [{ emailHash: { in: hashRecherches } }] : []),
            ],
          },
          select: { id: true, submissionId: true, emailHash: true },
        })
      : [];

  // 3. Toutes les fiches de ces empreintes : l'e-mail « Retenu » est journalisé sur la fiche de
  //    l'échange, qui n'est pas forcément celle affichée.
  const hashTous = nonVides([...hashRecherches, ...dossiers.map((d) => d.emailHash)]);
  const fichesDesPersonnes = hashTous.length
    ? await prisma.submission.findMany({
        where: { contactEmailHash: { in: hashTous } },
        select: { id: true, contactEmailHash: true },
      })
    : [];

  // Ce qui revient à chaque personne.
  const perimetres = personnes.map((p) => {
    const hashPerso = new Set(
      nonVides([p.emailHash, ...(p.submissionIds ?? []).map((id) => hashDeFiche.get(id))]),
    );
    const sesFiches = new Set(p.submissionIds ?? []);
    const sesDossiers = new Set<string>(p.apporteurId ? [p.apporteurId] : []);
    for (const d of dossiers) {
      const lui =
        d.id === p.apporteurId ||
        (d.submissionId !== null && sesFiches.has(d.submissionId)) ||
        hashPerso.has(d.emailHash);
      if (!lui) continue;
      sesDossiers.add(d.id);
      hashPerso.add(d.emailHash);
      if (d.submissionId) sesFiches.add(d.submissionId);
    }
    for (const f of fichesDesPersonnes) {
      if (f.contactEmailHash && hashPerso.has(f.contactEmailHash)) sesFiches.add(f.id);
    }
    return { cle: p.cle, sesFiches, sesDossiers };
  });

  const toutesFiches = nonVides(perimetres.flatMap((p) => [...p.sesFiches]));
  const tousDossiers = nonVides(perimetres.flatMap((p) => [...p.sesDossiers]));
  if (toutesFiches.length === 0 && tousDossiers.length === 0) return resultat;

  // 4. Les envois réellement partis, hors relances.
  const envois = await prisma.emailLog.findMany({
    where: {
      status: "sent",
      sentAt: { not: null },
      AND: [
        { OR: [{ jobId: null }, { NOT: { jobId: { startsWith: PREFIXE_RAPPEL_DOSSIER } } }] },
        {
          OR: [
            ...(tousDossiers.length
              ? [
                  {
                    template: GABARIT_LIEN_DOSSIER,
                    entityType: "ApporteurReseau",
                    entityId: { in: tousDossiers },
                  },
                ]
              : []),
            ...(toutesFiches.length
              ? [
                  {
                    template: GABARIT_RETENU,
                    entityType: "Submission",
                    entityId: { in: toutesFiches },
                  },
                ]
              : []),
          ],
        },
      ],
    },
    select: { template: true, entityType: true, entityId: true, sentAt: true, jobId: true },
  });

  for (const p of perimetres) {
    for (const e of envois) {
      if (!e.sentAt || !e.entityId) continue;
      // Garde-fou en plus du filtre de la requête : un rappel n'est jamais un envoi du contrat.
      if (e.jobId?.startsWith(PREFIXE_RAPPEL_DOSSIER)) continue;
      const concerne =
        (e.template === GABARIT_LIEN_DOSSIER &&
          e.entityType === "ApporteurReseau" &&
          p.sesDossiers.has(e.entityId)) ||
        (e.template === GABARIT_RETENU &&
          e.entityType === "Submission" &&
          p.sesFiches.has(e.entityId));
      if (!concerne) continue;
      const avant = resultat.get(p.cle);
      if (!avant || e.sentAt > avant) resultat.set(p.cle, e.sentAt);
    }
  }
  return resultat;
}

/** Le même calcul pour UNE personne (fiche apporteur, détail d'un rendez-vous). */
export async function lireContratEnvoyeLeUn(
  personne: Omit<PersonneContrat, "cle">,
): Promise<Date | null> {
  const r = await lireContratEnvoyeLe([{ cle: "une", ...personne }]);
  return r.get("une") ?? null;
}
