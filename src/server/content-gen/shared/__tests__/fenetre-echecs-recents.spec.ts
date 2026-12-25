import { describe, expect, it } from "vitest";

import {
  FENETRE_ECHECS_RECENTS_JOURS,
  debutFenetreEchecsRecents,
  filtreEchecsRecents,
} from "../fenetre-echecs-recents";

describe("fenêtre du badge « jobs en échec »", () => {
  it("couvre les 30 derniers jours", () => {
    expect(FENETRE_ECHECS_RECENTS_JOURS).toBe(30);
    const maintenant = new Date("2026-10-07T12:00:00Z");
    expect(debutFenetreEchecsRecents(maintenant).toISOString()).toBe("2026-09-07T12:00:00.000Z");
  });

  it("un échec de juillet sort de la fenêtre, un échec d'hier y reste", () => {
    const debut = debutFenetreEchecsRecents(new Date("2026-10-07T12:00:00Z"));
    expect(new Date("2026-07-15T00:00:00Z") >= debut).toBe(false);
    expect(new Date("2026-10-06T00:00:00Z") >= debut).toBe(true);
  });
});

type Ligne = {
  status: string;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
};

/** Évalue le sous-ensemble de filtre Prisma utilisé ici : `in`, `gte`, `OR`. */
function correspond(where: Record<string, unknown>, ligne: Ligne): boolean {
  return Object.entries(where).every(([cle, cond]) => {
    if (cle === "OR") return (cond as Record<string, unknown>[]).some((c) => correspond(c, ligne));
    const valeur = ligne[cle as keyof Ligne];
    const c = cond as { in?: string[]; gte?: Date };
    if (c.in) return c.in.includes(valeur as string);
    if (c.gte) return valeur !== null && (valeur as Date) >= c.gte;
    throw new Error(`condition non gérée : ${cle}`);
  });
}

describe("règle des échecs récents", () => {
  const maintenant = new Date("2026-12-25T12:00:00Z");
  const juillet = new Date("2026-07-15T08:00:00Z");
  const hier = new Date("2026-12-24T12:00:00Z");
  const vieux: Ligne = {
    status: "failed",
    createdAt: juillet,
    startedAt: juillet,
    completedAt: juillet,
    updatedAt: juillet,
  };
  const compte = (ligne: Partial<Ligne>) =>
    correspond(filtreEchecsRecents(maintenant) as Record<string, unknown>, { ...vieux, ...ligne });

  it("un vieil échec dont la ligne a été modifiée hier n'est pas compté", () => {
    expect(compte({ updatedAt: hier })).toBe(false);
    expect(compte({ updatedAt: hier, startedAt: null, completedAt: null })).toBe(false);
  });

  it.each(["failed", "quarantined_critical", "quarantined_factcheck"])(
    "un %s d'hier est compté",
    (status) => {
      expect(compte({ status, createdAt: hier, startedAt: hier, completedAt: hier })).toBe(true);
    },
  );

  it("un statut hors échec n'est pas compté", () => {
    expect(compte({ status: "published", completedAt: hier })).toBe(false);
  });

  it("colonnes nulles : repli sur la date de création", () => {
    expect(compte({ createdAt: hier, startedAt: null, completedAt: null })).toBe(true);
  });

  it("un vieux job relancé qui échoue aujourd'hui est compté", () => {
    expect(compte({ startedAt: maintenant, completedAt: maintenant })).toBe(true);
    // Échec qui n'écrit pas `completedAt` : la nouvelle prise suffit.
    expect(compte({ startedAt: maintenant, completedAt: null })).toBe(true);
  });

  it("limite sans migration : échec tardif sans nouvelle prise ni `completedAt`, non compté", () => {
    // Publication ou quarantaine d'un vieux job : seul `updatedAt` bouge.
    expect(compte({ status: "quarantined_factcheck", updatedAt: maintenant })).toBe(false);
  });

  it("borne des 30 jours, incluse", () => {
    const borne = debutFenetreEchecsRecents(maintenant);
    expect(compte({ completedAt: borne })).toBe(true);
    expect(compte({ completedAt: new Date(borne.getTime() - 1) })).toBe(false);
  });
});
