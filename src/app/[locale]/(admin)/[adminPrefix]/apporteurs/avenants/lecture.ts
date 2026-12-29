import "server-only";

import * as Sentry from "@sentry/nextjs";

import { numeroAvenantDe } from "@/features/apporteurs-reseau/avenant/cible";
import { lireEligiblesAvenant } from "@/features/apporteurs-reseau/avenant/console";
import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { idsRetires } from "@/features/apporteurs-reseau/retrait";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export interface LigneAvenant {
  id: string;
  apporteurId: string;
  nom: string;
  /** Avenant n° 1 à 4, déduit de la version cible (en base, `numero` n'est qu'un rang par personne). */
  numero: 1 | 2 | 3 | 4;
  versionDepart: string;
  versionCible: string;
  statut: string;
  proposeAt: Date;
  relanceAt: Date | null;
  accepteAt: Date | null;
  enregistreAt: Date | null;
  aPdf: boolean;
}

export interface VueAvenants {
  /** La dernière ligne de chaque apporteur et de chaque avenant. */
  lignes: LigneAvenant[];
  /** Éligibles à l'avenant choisi sans aucune ligne ; `null` : la liste n'a pas pu être lue. */
  pasProposes: Array<{ id: string; nom: string }> | null;
}

/**
 * Lecture seule. Fiches résiliées, effacées ou retirées du réseau : écartées, comme dans la ligne
 * « Avenants acceptés à enregistrer » d'« À traiter ».
 */
export async function lireVueAvenants(numero: 1 | 2 | 3 | 4): Promise<VueAvenants> {
  const toutes = await prisma.apporteurAvenant.findMany({
    orderBy: { proposeAt: "desc" },
    select: {
      id: true,
      apporteurId: true,
      versionDepart: true,
      versionCible: true,
      statut: true,
      proposeAt: true,
      relanceAt: true,
      accepteAt: true,
      enregistreAt: true,
      pdfCle: true,
    },
  });
  const retires = await idsRetires();
  const fiches = toutes.length
    ? await prisma.apporteurReseau.findMany({
        where: {
          id: { in: [...new Set(toutes.map((l) => l.apporteurId))] },
          effaceLe: null,
          resilieAt: null,
          statut: { not: "resilie" },
        },
        select: { id: true, prenom: true, nom: true },
      })
    : [];
  const noms = new Map(
    fiches
      .filter((f) => !retires.has(f.id))
      .map((f) => [
        f.id,
        `${decryptPii(f.prenom) ?? ""} ${decryptPii(f.nom) ?? ""}`.trim() || "(sans nom)",
      ]),
  );
  const vues = new Set<string>();
  const lignes: LigneAvenant[] = [];
  for (const { pdfCle, ...l } of toutes) {
    const numeroAvenant = numeroAvenantDe(l.versionCible);
    const nom = noms.get(l.apporteurId);
    if (numeroAvenant === null || nom === undefined) continue;
    const cle = `${l.apporteurId}:${numeroAvenant}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    lignes.push({ ...l, numero: numeroAvenant, nom, aPdf: pdfCle !== null });
  }
  let pasProposes: VueAvenants["pasProposes"] = null;
  try {
    const eligibles = contrat2_11Actif()
      ? await lireEligiblesAvenant(numero)
      : await lireEligiblesAvenant();
    pasProposes = eligibles.filter((e) => !vues.has(`${e.id}:${numero}`) && !retires.has(e.id));
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenants-eligibles" },
    });
  }
  return { lignes, pasProposes };
}
