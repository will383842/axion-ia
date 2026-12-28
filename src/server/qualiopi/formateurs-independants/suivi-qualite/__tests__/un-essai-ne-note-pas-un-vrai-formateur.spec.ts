// @vitest-environment node
/**
 * Qualiopi ind. 21 — une session d'ESSAI ne mesure pas un vrai formateur : ni sa note,
 * ni sa grille, ni la mission elle-même n'entrent dans son suivi. Et dans l'autre sens,
 * tout ce qui vient d'une session réelle compte comme avant.
 *
 * La doublure applique les filtres de la requête, comme la base : un filtre retiré de
 * `lecture.ts` laisse entrer l'essai, et le test rougit.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

type Objet = Record<string, unknown>;

const h = vi.hoisted(() => ({
  grilles: [] as Record<string, unknown>[],
  sessions: [] as Record<string, unknown>[],
}));

/** Les seules formes de filtre dont `lecture.ts` se sert pour écarter un essai. */
function retenue(ligne: Objet, where: Objet | undefined): boolean {
  if (where === undefined) return true;
  if (where["estTestInterne"] === false && ligne["estTestInterne"] === true) return false;
  if ("session" in where) {
    const s = ligne["session"] as Objet | null;
    return s !== null && retenue(s, where["session"] as Objet);
  }
  if ("sessionId" in where) return ligne["sessionId"] === where["sessionId"];
  const ou = where["OR"] as Objet[] | undefined;
  if (ou?.some((o) => "session" in o)) return ou.some((o) => retenue(ligne, o));
  return true;
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainer: {
      findUnique: async ({ select }: { select: Record<string, { where?: Objet }> }) => ({
        statut: "sous_traitant",
        habilitations: [],
        grillesSuiviQualite: h.grilles.filter((g) =>
          retenue(g, select["grillesSuiviQualite"]!.where),
        ),
        decisionsSuiviQualite: [],
      }),
    },
    trainingSession: {
      findMany: async ({
        where,
        select,
      }: {
        where: Objet;
        select: { enrollments: { where?: Objet } };
      }) =>
        h.sessions
          .filter((s) => retenue(s, where))
          .map((s) => ({
            ...s,
            enrollments: (s["enrollments"] as Objet[]).filter((e) =>
              retenue(e, select.enrollments.where),
            ),
          })),
    },
  },
}));

import { lireFaitsSuiviQualite } from "../lecture";
import { etatObservation, manquesSuiviQualite, MANQUES_SUIVI_QUALITE } from "../regles";

const ALLUME = "2026-11-01";
const MAINTENANT = new Date("2026-12-20T10:00:00Z");

const inscription = (note: number, essai = false) => ({
  estTestInterne: essai,
  questionnaires: [{ noteGlobale: note }],
});
const session = (id: string, essai: boolean, notes: ReturnType<typeof inscription>[]) => ({
  id,
  estTestInterne: essai,
  dateDebut: new Date("2026-11-05T08:00:00Z"),
  dateFin: new Date("2026-11-06T16:00:00Z"),
  statut: "realisee",
  enrollments: notes,
});
const grille = (type: string, essai: boolean | null, plus: Objet = {}) => ({
  type,
  sessionId: essai === null ? null : essai ? "essai" : "reelle",
  session: essai === null ? null : { estTestInterne: essai },
  favorable: true,
  satisfactionSaisie: null,
  createdAt: new Date("2026-11-08T08:00:00Z"),
  ...plus,
});
const lire = () => lireFaitsSuiviQualite("t-1", ALLUME);

beforeEach(() => {
  h.grilles = [];
  h.sessions = [];
});

describe("ce qui vient d'un essai ne compte pas", () => {
  it("une mauvaise note d'essai ne suspend pas le formateur", async () => {
    h.sessions = [
      session("essai", true, [inscription(1)]),
      session("reelle", false, [inscription(5)]),
    ];
    h.grilles = [
      grille("observation", false),
      grille("evaluation_mission", true, { satisfactionSaisie: 1 }),
    ];
    const f = await lire();
    expect(f.missions.map((m) => m.sessionId)).toEqual(["reelle"]);
    expect(f.evaluations).toEqual([]);
    expect(manquesSuiviQualite(f, undefined, MAINTENANT)).toEqual([]);
  });

  it("une inscription d'essai sur une session réelle ne change pas sa moyenne", async () => {
    h.sessions = [session("reelle", false, [inscription(5), inscription(1, true)])];
    expect((await lire()).missions[0]?.satisfaction).toBe(5);
  });

  it("une observation favorable faite en essai ne masque pas l'observation à faire", async () => {
    h.sessions = [session("reelle", false, [])];
    h.grilles = [grille("observation", true)];
    expect(etatObservation(await lire(), MAINTENANT).alerte).toBe("manquante");
  });
});

describe("ce qui est réel compte toujours", () => {
  it("une mauvaise note réelle suspend, même à côté d'une bonne note d'essai", async () => {
    h.sessions = [
      session("reelle", false, [inscription(1)]),
      session("essai", true, [inscription(5)]),
    ];
    h.grilles = [grille("observation", false)];
    expect(manquesSuiviQualite(await lire(), undefined, MAINTENANT)).toEqual([
      MANQUES_SUIVI_QUALITE.suspension,
    ]);
  });

  it("une note réelle saisie en grille suspend aussi", async () => {
    h.sessions = [session("reelle", false, [])];
    h.grilles = [
      grille("observation", false),
      grille("evaluation_mission", false, { satisfactionSaisie: 1 }),
    ];
    expect(manquesSuiviQualite(await lire(), undefined, MAINTENANT)).toEqual([
      MANQUES_SUIVI_QUALITE.suspension,
    ]);
  });

  it("la réévaluation annuelle, sans session, est gardée", async () => {
    h.grilles = [grille("reevaluation", null)];
    expect((await lire()).reevaluations).toHaveLength(1);
  });
});
