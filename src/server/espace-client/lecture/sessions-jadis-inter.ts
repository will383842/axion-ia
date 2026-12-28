/**
 * Espace client (ADR 0086, lot L7) : les sessions intra qui ont été inter. Lu par le périmètre, et par la
 * moyenne publique, qui ne doit pas attribuer leurs inscrits sans employeur à l'entreprise de la session.
 */
import { prisma } from "@/lib/prisma";

/** Profondeur des reports de session. Au-delà, on ne sait plus : la session compte comme jadis inter. */
const CHAINE_MAX = 10;

/**
 * Les sessions intra de ces fiches qui ont été inter, d'après la trace de la bascule, ou qui reportent une
 * session qui l'est ou l'a été : le report crée une session intra et y déplace TOUTES les inscriptions.
 */
export async function lireSessionsJadisInter(clientIds: readonly string[]): Promise<string[]> {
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
