/**
 * Espace client (ADR 0086, lot L7) : lit en base ce que `construirePerimetre` exige. La règle, elle, est
 * dans le module pur ; rien ici ne décide de ce qui est montré.
 *
 * Une panne lève. `null` = aucun périmètre, à traiter comme un accès retiré.
 */
import { cache } from "react";

import { prisma } from "@/lib/prisma";
import {
  construirePerimetre,
  type FicheLue,
  type FusionLue,
  type PerimetreClient,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";

import { signalerPerimetreRefuse } from "./alerte-perimetre";
import { lirePassage } from "./passage";
import { lireSessionsJadisInter } from "./sessions-jadis-inter";

export { lirePassage, REGLE_SANS_PIECE_DEPUIS, TRACE_SURE_DEPUIS } from "./passage";

/** Profondeur des fusions. Au-delà, on ne sait plus : refus. */
const CHAINE_MAX = 10;

const SELECT_FICHE = { id: true, type: true, siren: true, createdAt: true } as const;

interface FicheEnBase extends Omit<FicheLue, "passageEnEntrepriseLe"> {
  readonly createdAt: Date;
}

/** Les fusions vivantes de toute la chaîne, ou `null` si elle est trop longue. */
async function lireFusions(clientId: string) {
  const fusions: (Omit<FusionLue, "absorbe"> & { readonly absorbe: FicheEnBase })[] = [];
  const vues = new Set([clientId]);
  let front = [clientId];
  for (let tour = 0; front.length > 0; tour++) {
    if (tour >= CHAINE_MAX) return null;
    const lues = await prisma.clientFusion.findMany({
      where: { absorbantId: { in: front }, defaiteLe: null },
      select: {
        absorbantId: true,
        sirenAbsorbeAvant: true,
        defaiteLe: true,
        absorbe: { select: SELECT_FICHE },
        elements: { where: { type: "projet" }, select: { elementId: true } },
      },
    });
    front = [];
    for (const { elements, ...f } of lues) {
      fusions.push({ ...f, projetsDeplaces: elements.map((e) => e.elementId) });
      if (vues.has(f.absorbe.id)) continue;
      vues.add(f.absorbe.id);
      front.push(f.absorbe.id);
    }
  }
  return fusions;
}

async function lire(
  clientId: string,
  signaler: typeof signalerPerimetreRefuse,
): Promise<PerimetreClient | null> {
  const [fiche, absorbante, fusions] = await Promise.all([
    prisma.client.findUnique({ where: { id: clientId }, select: SELECT_FICHE }),
    prisma.clientFusion.findFirst({
      where: { absorbeId: clientId, defaiteLe: null },
      select: { id: true },
    }),
    lireFusions(clientId),
  ]);
  if (fiche === null || fiche.type !== "entreprise" || absorbante !== null) return null;
  if (fusions === null) {
    await signaler(clientId, "chaine");
    return null;
  }

  const passage = await lirePassage(fiche);
  if (passage.etat === "incoherent") {
    await signaler(clientId, "passage");
    return null;
  }
  const absorbees = await Promise.all(
    fusions.map(async (f): Promise<FusionLue> => {
      const p = await lirePassage(f.absorbe);
      if (p.etat === "connu") {
        return { ...f, absorbe: { ...f.absorbe, passageEnEntrepriseLe: p.emisDepuis } };
      }
      if (f.absorbe.type === "entreprise") {
        await signaler(clientId, "passage_absorbee");
      }
      // Ce que dit le journal l'emporte : la règle refuse alors la fiche, et exclut ses projets.
      return { ...f, absorbe: { ...f.absorbe, type: "particulier", passageEnEntrepriseLe: null } };
    }),
  );

  return construirePerimetre(
    { ...fiche, passageEnEntrepriseLe: passage.emisDepuis },
    absorbees,
    null,
    await lireSessionsJadisInter([clientId, ...absorbees.map((f) => f.absorbe.id)]),
  );
}

/** Une seule lecture par requête (`cache`), jamais partagée entre deux requêtes. */
export const lirePerimetre = cache((clientId: string) => lire(clientId, signalerPerimetreRefuse));

/**
 * Pour la tâche de nuit (lot L8), qui compte ses refus sans créer d'alerte à chaque passage. Un périmètre
 * incomplet (fiche absorbée au journal incohérent) vaut refus : la ligne figée ne se corrigerait plus.
 */
export const lirePerimetreSansAlerte = async (
  clientId: string,
): Promise<PerimetreClient | null> => {
  let incomplet = false;
  const perimetre = await lire(clientId, async () => {
    incomplet = true;
  });
  return incomplet ? null : perimetre;
};
