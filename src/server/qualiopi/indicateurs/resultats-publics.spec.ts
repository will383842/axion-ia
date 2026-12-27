/**
 * Résultats PUBLICS d'une formation (encadré « Nos résultats », indicateur 2).
 *
 * Ce qui doit rougir :
 *  - un encadré rendu SANS accord de publication (`indicateursPubliesAt`) ;
 *  - un encadré rendu sans session réalisée ou sans stagiaire (bloc vide) ;
 *  - une requête en base sous `stub.invalid` (contrat de build ADR 0026) ;
 *  - un arrondi qui embellit (4,96 → 5) ;
 *  - la note d'une personne publiée, ou déductible au passage de 5 à 6 (ADR 0087) ;
 *  - un échantillon faible présenté comme représentatif ;
 *  - une assiduité publiée alors qu'une présence n'est pas saisie.
 *
 * Le rendu de l'encadré est testé à côté du composant
 * (`src/components/formations/ResultatsFormation.spec.tsx`).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    formation: { findUnique: vi.fn() },
    trainingSession: { findMany: vi.fn() },
    enrollment: { findMany: vi.fn() },
    questionnaire: { findMany: vi.fn() },
  },
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn().mockResolvedValue(80),
}));

import { prisma } from "@/lib/prisma";
import {
  aDesResultatsSurSaFichePublique,
  construireResultatsPublics,
  dateLongueFr,
  libelleEchantillon,
  libellePeriode,
  notesPubliables,
  noteFr,
  tronquerAuDixieme,
  type DonneesResultatsFormation,
  type ReponseNotee,
} from "./resultats-publics";
import {
  getResultatsPublicsFormation,
  listerFormationsAResultatsDiffuses,
} from "./resultats-publics-service";

const db = prisma as unknown as {
  formation: { findUnique: ReturnType<typeof vi.fn> };
  trainingSession: { findMany: ReturnType<typeof vi.fn> };
  enrollment: { findMany: ReturnType<typeof vi.fn> };
  questionnaire: { findMany: ReturnType<typeof vi.fn> };
};

// La réalité au 2026-10-01 : AXI-SESS-2026-001, 05/09/2026, 1 stagiaire, 5/5.
const SESSION_REELLE = {
  dateDebut: new Date("2026-09-05T07:00:00.000Z"),
  dateFin: new Date("2026-09-05T15:00:00.000Z"),
};
const MAINTENANT = new Date("2026-10-01T10:00:00.000Z");

/** Une réponse par minute, dans l'ordre des notes données. */
function reponses(...notes: number[]): ReponseNotee[] {
  return notes.map((noteGlobale, i) => ({
    id: `q-${String(i).padStart(3, "0")}`,
    reponduAt: new Date(SESSION_REELLE.dateFin.getTime() + i * 60_000),
    noteGlobale,
  }));
}

function donnees(p: Partial<DonneesResultatsFormation> = {}): DonneesResultatsFormation {
  return {
    indicateursPubliesAt: new Date("2026-10-01T09:00:00.000Z"),
    sessions: [SESSION_REELLE],
    inscriptions: [{ tauxPresencePct: 100 }],
    reponses: reponses(5),
    seuilPresencePct: 80,
    calculeLe: MAINTENANT,
    ...p,
  };
}

describe("construireResultatsPublics — quand afficher", () => {
  it("rien sans accord de publication", () => {
    expect(construireResultatsPublics(donnees({ indicateursPubliesAt: null }))).toBeNull();
  });
  it("rien sans session réalisée", () => {
    expect(construireResultatsPublics(donnees({ sessions: [] }))).toBeNull();
  });
  it("rien sans stagiaire", () => {
    expect(construireResultatsPublics(donnees({ inscriptions: [] }))).toBeNull();
  });
  it("les premiers résultats réels : 1 session, 1 stagiaire, échantillon faible, note tue", () => {
    const r = construireResultatsPublics(donnees());
    expect(r).toMatchObject({
      nbSessions: 1,
      nbStagiaires: 1,
      satisfaction: null, // une seule réponse : ce serait la note d'une personne
      assiduite: { nbAssidus: 1, seuilPct: 80 },
      echantillonFaible: true,
    });
  });
});

describe("construireResultatsPublics — jamais embellir", () => {
  it("tronque la moyenne au dixième, vers le bas", () => {
    expect(tronquerAuDixieme(4.96)).toBe(4.9);
    expect(tronquerAuDixieme(4.3)).toBe(4.3);
    const r = construireResultatsPublics(
      donnees({ reponses: reponses(...Array<number>(19).fill(5), 4) }),
    );
    expect(r?.satisfaction?.moyenneSur5).toBe(4.9); // 4,95 réel → 4,9, jamais 5
  });
  it("pas de satisfaction affichée sans réponse notée", () => {
    expect(construireResultatsPublics(donnees({ reponses: [] }))?.satisfaction).toBeNull();
  });
  it("pas d'assiduité publiée si une présence n'est pas saisie", () => {
    const r = construireResultatsPublics(
      donnees({ inscriptions: [{ tauxPresencePct: 100 }, { tauxPresencePct: null }] }),
    );
    expect(r?.assiduite).toBeNull();
  });
  it("compte sous le seuil de présence comme non assidu", () => {
    const r = construireResultatsPublics(
      donnees({ inscriptions: [{ tauxPresencePct: 100 }, { tauxPresencePct: 50 }] }),
    );
    expect(r?.assiduite).toEqual({ nbAssidus: 1, seuilPct: 80 });
  });
  it("l'échantillon n'est plus « faible » à 5 stagiaires et 5 réponses", () => {
    const r = construireResultatsPublics(
      donnees({
        inscriptions: Array.from({ length: 5 }, () => ({ tauxPresencePct: 100 })),
        reponses: reponses(5, 4, 5, 4, 5),
      }),
    );
    expect(r?.echantillonFaible).toBe(false);
  });
  it("12 stagiaires et 3 réponses : pas de note, et l'échantillon affiché n'est pas faible", () => {
    const r = construireResultatsPublics(
      donnees({
        inscriptions: Array.from({ length: 12 }, () => ({ tauxPresencePct: 100 })),
        reponses: reponses(5, 4, 5),
      }),
    );
    expect(r?.satisfaction).toBeNull();
    expect(r?.echantillonFaible).toBe(false);
  });
  it("4 stagiaires et 5 réponses : l'échantillon reste faible", () => {
    const r = construireResultatsPublics(
      donnees({
        inscriptions: Array.from({ length: 4 }, () => ({ tauxPresencePct: 100 })),
        reponses: reponses(5, 4, 5, 4, 5),
      }),
    );
    expect(r?.echantillonFaible).toBe(true);
  });
});

describe("🔴 la note d'une personne n'est jamais publiée ni déductible (ADR 0087)", () => {
  const NOTES = [5, 4, 5, 4, 5, 1, 2, 3, 1, 2];
  const satisfaction = (n: number) =>
    construireResultatsPublics(donnees({ reponses: reponses(...NOTES.slice(0, n)) }))?.satisfaction;

  it.each([
    [0, null],
    [1, null],
    [4, null],
    [5, { moyenneSur5: 4.6, nbReponses: 5 }],
    [6, { moyenneSur5: 4.6, nbReponses: 5 }],
    [9, { moyenneSur5: 4.6, nbReponses: 5 }],
    [10, { moyenneSur5: 3.2, nbReponses: 10 }],
  ])("%i réponse(s) → %o", (n, attendu) => {
    expect(satisfaction(n)).toEqual(attendu);
  });

  it("une 6e réponse, quelle que soit sa note, ne change ni la moyenne ni le nombre", () => {
    for (const sixieme of [1, 2, 3, 4, 5]) {
      const r = construireResultatsPublics(donnees({ reponses: reponses(5, 4, 5, 4, 5, sixieme) }));
      expect(r?.satisfaction).toEqual(satisfaction(5));
    }
  });

  it("ordre stable : la date de réponse décide, pas l'ordre de lecture", () => {
    const lues = reponses(...NOTES.slice(0, 7));
    expect(notesPubliables([...lues].reverse())).toEqual([5, 4, 5, 4, 5]);
    expect(lues.map((r) => r.noteGlobale)).toEqual(NOTES.slice(0, 7)); // entrée intacte
  });

  it("à date égale, l'identifiant départage", () => {
    const memeInstant = reponses(...NOTES.slice(0, 6)).map((r) => ({
      ...r,
      reponduAt: MAINTENANT,
    }));
    expect(notesPubliables([...memeInstant].reverse())).toEqual([5, 4, 5, 4, 5]);
  });

  it("une réponse sans note, sans date ou hors échelle ne complète pas un groupe", () => {
    const quatre = reponses(5, 4, 5, 4);
    const instant = MAINTENANT;
    expect(
      notesPubliables([
        ...quatre,
        { id: "x1", reponduAt: instant, noteGlobale: null },
        { id: "x2", reponduAt: null, noteGlobale: 5 },
        { id: "x3", reponduAt: instant, noteGlobale: 6 },
      ]),
    ).toEqual([]);
  });
});

describe("libellés de l'échantillon et de la période", () => {
  it("singulier et « premiers résultats » pour l'échantillon réel", () => {
    const r = construireResultatsPublics(donnees())!;
    expect(libelleEchantillon(r)).toBe(
      "Sur 1 session réalisée et 1 stagiaire — premiers résultats.",
    );
    expect(libellePeriode(r)).toBe("Session du 5 septembre 2026.");
  });
  it("pluriel et période étendue", () => {
    const r = construireResultatsPublics(
      donnees({
        sessions: [
          SESSION_REELLE,
          {
            dateDebut: new Date("2026-11-02T08:00:00.000Z"),
            dateFin: new Date("2026-11-02T16:00:00.000Z"),
          },
        ],
        inscriptions: Array.from({ length: 6 }, () => ({ tauxPresencePct: 100 })),
        reponses: reponses(5, 5, 4, 5, 4, 5),
      }),
    )!;
    expect(libelleEchantillon(r)).toBe("Sur 2 sessions réalisées et 6 stagiaires.");
    expect(libellePeriode(r)).toBe("Sessions du 5 septembre 2026 au 2 novembre 2026.");
  });
  it("dates et notes à la française", () => {
    expect(dateLongueFr(MAINTENANT)).toBe("1er octobre 2026");
    expect(noteFr(5)).toBe("5");
    expect(noteFr(4.9)).toBe("4,9");
  });
});

describe("getResultatsPublicsFormation — lecture en base", () => {
  const urlInitiale = process.env["DATABASE_URL"];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/axion";
    db.formation.findUnique.mockResolvedValue({
      id: "f-038",
      indicateursPubliesAt: new Date("2026-10-01T09:00:00.000Z"),
    });
    db.trainingSession.findMany.mockResolvedValue([SESSION_REELLE]);
    db.enrollment.findMany.mockResolvedValue([{ tauxPresencePct: 100 }]);
    db.questionnaire.findMany.mockResolvedValue(reponses(5));
  });
  afterEach(() => {
    process.env["DATABASE_URL"] = urlInitiale;
  });

  it("rattache par le slug catalogue et ne lit que les sessions réalisées", async () => {
    const r = await getResultatsPublicsFormation("ia-pour-bien-commencer-journee", MAINTENANT);
    expect(r?.nbStagiaires).toBe(1);
    expect(db.formation.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "ia-pour-bien-commencer-journee" } }),
    );
    expect(db.trainingSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { estTestInterne: false, formationId: "f-038", statut: "realisee" },
      }),
    );
    expect(db.enrollment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          statut: { notIn: ["abandon", "exclu"] },
          estTestInterne: false,
          session: { estTestInterne: false, formationId: "f-038", statut: "realisee" },
        },
      }),
    );
  });

  // Relecture PR 1265 : sans ce test, retirer `reponduAt` ou le type du filtre
  // laissait tout vert — un questionnaire envoyé mais pas répondu, ou une
  // enquête « entreprise », serait entré dans la moyenne publique.
  it("ne lit que les questionnaires de fin de formation RÉPONDUS et notés", async () => {
    await getResultatsPublicsFormation("ia-pour-bien-commencer-journee", MAINTENANT);
    expect(db.questionnaire.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          type: "satisfaction_chaud",
          reponduAt: { not: null },
          noteGlobale: { not: null },
          enrollment: {
            estTestInterne: false,
            session: { estTestInterne: false, formationId: "f-038", statut: "realisee" },
          },
        },
      }),
    );
  });

  it("lit les réponses dans l'ordre stable, et n'en publie que des groupes de 5", async () => {
    db.questionnaire.findMany.mockResolvedValue(reponses(5, 4, 5, 4, 5, 1).reverse());
    const r = await getResultatsPublicsFormation("ia-pour-bien-commencer-journee", MAINTENANT);
    expect(r?.satisfaction).toEqual({ moyenneSur5: 4.6, nbReponses: 5 });
    expect(db.questionnaire.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: { id: true, reponduAt: true, noteGlobale: true },
        orderBy: [{ reponduAt: "asc" }, { id: "asc" }],
      }),
    );
  });

  it("absent sans publication — et ne lit même pas les sessions", async () => {
    db.formation.findUnique.mockResolvedValue({ id: "f-038", indicateursPubliesAt: null });
    expect(await getResultatsPublicsFormation("ia-pour-bien-commencer-journee")).toBeNull();
    expect(db.trainingSession.findMany).not.toHaveBeenCalled();
  });

  it("absent sans session réalisée", async () => {
    db.trainingSession.findMany.mockResolvedValue([]);
    expect(await getResultatsPublicsFormation("ia-pour-bien-commencer-journee")).toBeNull();
  });

  it("absent si la formation n'existe pas en base", async () => {
    db.formation.findUnique.mockResolvedValue(null);
    expect(await getResultatsPublicsFormation("slug-inconnu")).toBeNull();
  });

  it("absent sous stub.invalid, SANS aucune requête (build ADR 0026)", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await getResultatsPublicsFormation("ia-pour-bien-commencer-journee")).toBeNull();
    expect(db.formation.findUnique).not.toHaveBeenCalled();
  });

  it("une base en panne ne casse pas la fiche : absent", async () => {
    db.formation.findUnique.mockRejectedValue(new Error("ECONNREFUSED"));
    expect(await getResultatsPublicsFormation("ia-pour-bien-commencer-journee")).toBeNull();
  });
});

describe("diffusion RÉELLE — la règle partagée avec le Mode auditeur (ind. 2)", () => {
  const PUBLIEE = new Date("2026-08-04T10:00:00.000Z");

  it("publication + session réalisée + stagiaire + slug catalogue → diffusé", () => {
    expect(
      aDesResultatsSurSaFichePublique({
        slug: "ia-pour-bien-commencer-journee",
        indicateursPubliesAt: PUBLIEE,
        sessions: [{ _count: { enrollments: 1 } }],
      }),
    ).toBe(true);
  });
  it("publication sans session réalisée (cas « IA pour l'immobilier ») → rien", () => {
    expect(
      aDesResultatsSurSaFichePublique({
        slug: "ia-pour-l-immobilier",
        indicateursPubliesAt: PUBLIEE,
        sessions: [],
      }),
    ).toBe(false);
  });
  it("session réalisée sans stagiaire, ou sans publication → rien", () => {
    const base = { slug: "ia-pour-bien-commencer-journee" };
    expect(
      aDesResultatsSurSaFichePublique({
        ...base,
        indicateursPubliesAt: PUBLIEE,
        sessions: [{ _count: { enrollments: 0 } }],
      }),
    ).toBe(false);
    expect(
      aDesResultatsSurSaFichePublique({
        ...base,
        indicateursPubliesAt: null,
        sessions: [{ _count: { enrollments: 1 } }],
      }),
    ).toBe(false);
  });
  it("slug hors catalogue : aucune fiche ne l'affiche → rien", () => {
    expect(
      aDesResultatsSurSaFichePublique({
        slug: "formation-sur-mesure-hors-catalogue",
        indicateursPubliesAt: PUBLIEE,
        sessions: [{ _count: { enrollments: 3 } }],
      }),
    ).toBe(false);
  });

  it("listerFormationsAResultatsDiffuses lit les sessions réalisées et les inscrits actifs", async () => {
    process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/axion";
    const findMany = vi.fn().mockResolvedValue([
      { slug: "ia-pour-l-immobilier", indicateursPubliesAt: PUBLIEE, sessions: [] },
      {
        slug: "ia-pour-bien-commencer-journee",
        indicateursPubliesAt: PUBLIEE,
        sessions: [{ _count: { enrollments: 1 } }],
      },
    ]);
    (prisma as unknown as { formation: { findMany: typeof findMany } }).formation.findMany =
      findMany;
    expect(await listerFormationsAResultatsDiffuses()).toEqual(["ia-pour-bien-commencer-journee"]);
    expect(findMany).toHaveBeenCalledWith({
      where: { indicateursPubliesAt: { not: null } },
      select: {
        slug: true,
        indicateursPubliesAt: true,
        sessions: {
          where: { estTestInterne: false, statut: "realisee" },
          select: {
            _count: {
              select: {
                enrollments: {
                  where: { statut: { notIn: ["abandon", "exclu"] }, estTestInterne: false },
                },
              },
            },
          },
        },
      },
    });
  });
});
