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

export { lirePassage, REGLE_SANS_PIECE_DEPUIS, TRACE_SURE_DEPUIS } from "./passage";

/** Profondeur des fusions, et des reports de session. Au-delà, on ne sait plus : refus. */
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

/**
 * Les sessions intra de ces fiches qui ont été inter, d'après la trace de la bascule, ou qui reportent une
 * session qui l'est ou l'a été : le report crée une session intra et y déplace TOUTES les inscriptions.
 */
async function lireSessionsJadisInter(clientIds: readonly string[]): Promise<string[]> {
  const intra = await prisma.trainingSession.findMany({
    where: { clientId: { in: [...clientIds] }, interEntreprises: false },
    select: { id: true, sessionReporteeId: true },
  });
  if (intra.length === 0) return [];

  /** Chaque session lue, et les sessions intra qui en descendent. */
  const descendants = new Map(intra.map((s) => [s.id, new Set([s.id])]));
  const jadis = new Set<string>();
  let front = new Map<string, Set<string>>();
  const remonter = (
    vers: Map<string, Set<string>>,
    s: { id: string; sessionReporteeId: string | null },
  ) => {
    if (s.sessionReporteeId === null) return;
    const deja = vers.get(s.sessionReporteeId) ?? new Set<string>();
    for (const d of descendants.get(s.id) ?? []) deja.add(d);
    vers.set(s.sessionReporteeId, deja);
  };
  for (const s of intra) remonter(front, s);
  for (let tour = 0; front.size > 0; tour++) {
    // Chaîne trop longue, ou en boucle : dans le doute, ces sessions comptent comme jadis inter.
    if (tour >= CHAINE_MAX) {
      for (const ds of front.values()) for (const d of ds) jadis.add(d);
      break;
    }
    const lues = await prisma.trainingSession.findMany({
      where: { id: { in: [...front.keys()] } },
      select: { id: true, sessionReporteeId: true, interEntreprises: true },
    });
    const suivant = new Map<string, Set<string>>();
    for (const s of lues) {
      const ds = front.get(s.id) ?? new Set<string>();
      descendants.set(s.id, new Set([...(descendants.get(s.id) ?? []), ...ds]));
      if (s.interEntreprises) for (const d of ds) jadis.add(d);
      remonter(suivant, s);
    }
    front = suivant;
  }

  const traces = await prisma.activityLog.findMany({
    where: {
      action: "qualiopi.session.inter_entreprises",
      targetType: "TrainingSession",
      targetId: { in: [...descendants.keys()] },
    },
    distinct: ["targetId"],
    select: { targetId: true },
  });
  for (const { targetId } of traces) {
    for (const d of descendants.get(targetId ?? "") ?? []) jadis.add(d);
  }
  return [...jadis];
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
