// Statistiques de l'espace apporteur : calculs PURS, dates fixes, aucune base.
import { describe, expect, it } from "vitest";

import { PALIER_CONFERENCE, PALIER_JOURNEE_IA } from "../regles";
import {
  assemblerStats,
  debutDeRequete,
  libelleMois,
  libelleType,
  moisDeLaPeriode,
  moisParis,
  periodeDepuis,
  type CommissionStat,
  type PeriodeMois,
  type PresentationStat,
  type ReservationStat,
  type StatsEspaceVue,
} from "../stats-espace";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
// Novembre 2026 : période de 3 mois = septembre, octobre, novembre 2026.
const NOW = new Date("2026-11-15T12:00:00Z");

const pres = (
  id: string,
  recueAt: Date,
  statut = "reservee",
  confirmeeAt: Date | null = null,
): PresentationStat => ({ id, recueAt, statut, confirmeeAt });

const comm = (o: Partial<CommissionStat> = {}): CommissionStat => ({
  presentationId: "p1",
  presentationApporteurId: A,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 10_000,
  statut: "versee",
  verseeAt: new Date("2026-11-05T10:00:00Z"),
  ...o,
});

const stats = (
  presentations: PresentationStat[] = [],
  commissions: CommissionStat[] = [],
  reservations: ReservationStat[] = [],
  periode: PeriodeMois = 3,
  tronque = false,
  maintenant: Date = NOW,
): StatsEspaceVue =>
  assemblerStats(A, maintenant, periode, presentations, reservations, commissions, tronque);

describe("moisParis", () => {
  it("passe au mois suivant à l'heure d'hiver (Paris = UTC+1)", () => {
    expect(moisParis(new Date("2026-10-31T23:30:00Z"))).toBe("2026-11");
  });

  it("passe au mois suivant à l'heure d'été (Paris = UTC+2)", () => {
    expect(moisParis(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07");
  });
});

describe("moisDeLaPeriode", () => {
  it("rend 3 clés ordonnées et couvre le passage d'année", () => {
    expect(moisDeLaPeriode(new Date("2026-01-15T12:00:00Z"), 3)).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
    ]);
  });
});

describe("periodeDepuis", () => {
  it("ne retient que « 3 » et « 12 », sinon 6", () => {
    expect(periodeDepuis("12")).toBe(12);
    expect(periodeDepuis("3")).toBe(3);
    expect(periodeDepuis("99")).toBe(6);
    expect(periodeDepuis(["3"])).toBe(6);
  });
});

describe("libelleMois et début de lecture", () => {
  it("libellé court au 15 du mois", () => {
    expect(libelleMois("2026-11")).toBe("nov.");
  });

  it("début de lecture : premier jour du plus ancien mois, moins deux jours de marge", () => {
    expect(debutDeRequete(NOW, 3).toISOString()).toBe("2026-08-30T00:00:00.000Z");
  });
});

describe("assemblerStats — montants versés", () => {
  it("ignore la commission versée d'une présentation d'un AUTRE apporteur", () => {
    const v = stats(
      [],
      [
        comm({
          presentationId: "p-autre",
          presentationApporteurId: B,
          montantCents: 50_000,
          verseeAt: new Date("2026-11-03T10:00:00Z"),
        }),
      ],
    );
    expect(v.verseCentsPeriode).toBe(0);
    expect(v.parType).toEqual([]);
    expect(v.mois.every((m) => m.verseCents === 0)).toBe(true);
  });

  it("laisse hors des sommes un montant nul, une reprise et une ligne due", () => {
    const v = stats(
      [],
      [
        comm({ montantCents: null }),
        comm({ montantCents: 20_000, statut: "reprise", verseeAt: null }),
        comm({ montantCents: 30_000, statut: "due", verseeAt: null }),
        comm({ montantCents: 7_000 }),
      ],
    );
    expect(v.verseCentsPeriode).toBe(7_000);
    expect(v.parType).toEqual([{ libelle: "Formation", cents: 7_000, nombre: 1 }]);
  });

  it("une commission versée hors période ne compte pas, mais reste dans l'entonnoir", () => {
    const presentations = [pres("p1", new Date("2026-10-10T10:00:00Z"))];
    const v = stats(presentations, [
      comm({ montantCents: 5_000, verseeAt: new Date("2026-08-10T10:00:00Z") }),
    ]);
    expect(v.verseCentsPeriode).toBe(0);
    expect(v.parType).toEqual([]);
    expect(v.entonnoir).toEqual({ declarees: 1, validees: 0, reglees: 1, versees: 1 });
  });

  it("parrainage et prime alimentent les sommes et parType, jamais l'entonnoir", () => {
    const presentations = [pres("p1", new Date("2026-10-10T10:00:00Z"))];
    const v = stats(presentations, [
      comm({
        presentationId: null,
        presentationApporteurId: null,
        parrainage: true,
        montantCents: 1_000,
        verseeAt: new Date("2026-11-01T10:00:00Z"),
      }),
      comm({
        presentationId: null,
        presentationApporteurId: null,
        activite: "prime_challenge",
        montantCents: 2_000,
        verseeAt: new Date("2026-11-02T10:00:00Z"),
      }),
    ]);
    expect(v.verseCentsPeriode).toBe(3_000);
    expect(v.parType).toEqual([
      { libelle: "Prime", cents: 2_000, nombre: 1 },
      { libelle: "Parrainage", cents: 1_000, nombre: 1 },
    ]);
    expect(v.entonnoir).toEqual({ declarees: 1, validees: 0, reglees: 0, versees: 0 });
  });
});

describe("assemblerStats — entonnoir en cohorte", () => {
  it("4 déclarées, 3 validées, aucune réglée ni versée", () => {
    const presentations = [
      pres("p1", new Date("2026-10-01T10:00:00Z")),
      pres("p2", new Date("2026-10-02T10:00:00Z")),
      pres("p3", new Date("2026-10-03T10:00:00Z"), "confirmee", new Date("2026-10-20T10:00:00Z")),
      pres("p4", new Date("2026-10-04T10:00:00Z")),
    ];
    const reservations: ReservationStat[] = [
      { presentationId: "p1", valideeAt: new Date("2026-10-11T10:00:00Z") },
      { presentationId: "p2", valideeAt: new Date("2026-10-12T10:00:00Z") },
    ];
    const v = stats(
      presentations,
      [comm({ presentationId: "p4", statut: "annulee" })],
      reservations,
    );
    expect(v.entonnoir).toEqual({ declarees: 4, validees: 3, reglees: 0, versees: 0 });
  });

  it("ne compte que les présentations de la période, et garde l'entonnoir monotone", () => {
    const presentations = [
      pres("p1", new Date("2026-10-01T10:00:00Z"), "confirmee", new Date("2026-10-02T10:00:00Z")),
      // Hors période (juillet) : ni déclarée ni dans la cohorte.
      pres(
        "p-juillet",
        new Date("2026-07-01T10:00:00Z"),
        "confirmee",
        new Date("2026-07-02T10:00:00Z"),
      ),
    ];
    const v = stats(presentations);
    expect(v.entonnoir).toEqual({ declarees: 1, validees: 1, reglees: 0, versees: 0 });
    expect(v.maxDeclarees).toBe(1);
  });
});

describe("assemblerStats — vue vide et bornes", () => {
  it("rend une période vide cohérente et transmet la troncature", () => {
    const v = stats([], [], [], 3, true);
    expect(v.vide).toBe(true);
    expect(v.tronque).toBe(true);
    expect(v.mois).toHaveLength(3);
    expect(v.mois.map((m) => m.cle)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(v.maxVerseCents).toBe(0);
    expect(v.maxDeclarees).toBe(0);
  });

  it("n'est pas vide si 0 déclarée mais des versements", () => {
    const v = stats([], [comm({ montantCents: 1_500 })]);
    expect(v.entonnoir.declarees).toBe(0);
    expect(v.verseCentsPeriode).toBe(1_500);
    expect(v.vide).toBe(false);
  });

  it("n'est pas vide si des déclarations sans aucun versement", () => {
    const v = stats([pres("p1", new Date("2026-10-01T10:00:00Z"))]);
    expect(v.entonnoir.declarees).toBe(1);
    expect(v.verseCentsPeriode).toBe(0);
    expect(v.vide).toBe(false);
  });

  it("maxVerseCents suit le mois le plus versé (non nul)", () => {
    const v = stats(
      [],
      [
        comm({ montantCents: 7_000, verseeAt: new Date("2026-11-05T10:00:00Z") }),
        comm({ montantCents: 3_000, verseeAt: new Date("2026-10-05T10:00:00Z") }),
      ],
    );
    expect(v.maxVerseCents).toBe(7_000);
  });
});

describe("assemblerStats — périodes de 6 et 12 mois", () => {
  const JANVIER = new Date("2026-01-15T12:00:00Z");

  it("période 12 : clés ordonnées et passage d'année", () => {
    expect(moisDeLaPeriode(JANVIER, 12)).toEqual([
      "2025-02",
      "2025-03",
      "2025-04",
      "2025-05",
      "2025-06",
      "2025-07",
      "2025-08",
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
    ]);
    expect(debutDeRequete(JANVIER, 12).toISOString()).toBe("2025-01-30T00:00:00.000Z");
  });

  it("période 6 : clés ordonnées et passage d'année", () => {
    expect(moisDeLaPeriode(JANVIER, 6)).toEqual([
      "2025-08",
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
    ]);
    expect(debutDeRequete(JANVIER, 6).toISOString()).toBe("2025-07-30T00:00:00.000Z");
  });
});

describe("assemblerStats — commissions hors sommes et entonnoir", () => {
  it("ignore une commission versée de 0 ou négative", () => {
    const v = stats([], [comm({ montantCents: 0 }), comm({ montantCents: -1_000 })]);
    expect(v.verseCentsPeriode).toBe(0);
    expect(v.parType).toEqual([]);
  });

  it("une commission annulée avec verseeAt ne compte ni dans les sommes ni dans parType", () => {
    const v = stats([], [comm({ statut: "annulee", montantCents: 5_000 })]);
    expect(v.verseCentsPeriode).toBe(0);
    expect(v.parType).toEqual([]);
    expect(v.mois.every((m) => m.verseCents === 0)).toBe(true);
  });

  it("réglées : seule « annulee » est exclue ; due, reprise et versee comptent", () => {
    const presentations = [
      pres("p-due", new Date("2026-10-01T10:00:00Z")),
      pres("p-reprise", new Date("2026-10-02T10:00:00Z")),
      pres("p-versee", new Date("2026-10-03T10:00:00Z")),
      pres("p-annulee", new Date("2026-10-04T10:00:00Z")),
    ];
    const v = stats(presentations, [
      comm({ presentationId: "p-due", statut: "due" }),
      comm({ presentationId: "p-reprise", statut: "reprise" }),
      comm({ presentationId: "p-versee", statut: "versee" }),
      comm({ presentationId: "p-annulee", statut: "annulee" }),
    ]);
    expect(v.entonnoir).toEqual({ declarees: 4, validees: 0, reglees: 3, versees: 1 });
  });

  it("un parrainage ou une prime avec presentationId ne rend pas la présentation versée", () => {
    const presentations = [pres("p1", new Date("2026-10-01T10:00:00Z"))];
    const v = stats(presentations, [
      comm({ presentationId: "p1", parrainage: true, statut: "versee" }),
      comm({ presentationId: "p1", activite: "prime_challenge", statut: "versee" }),
    ]);
    expect(v.entonnoir).toEqual({ declarees: 1, validees: 0, reglees: 0, versees: 0 });
    // Elles alimentent bien les sommes, hors parcours de la présentation.
    expect(v.verseCentsPeriode).toBe(20_000);
  });
});

describe("assemblerStats — présentations terminées", () => {
  it("« terminee » compte validée seulement avec confirmeeAt", () => {
    const v = stats([
      pres(
        "p-avec",
        new Date("2026-10-01T10:00:00Z"),
        "terminee",
        new Date("2026-10-05T10:00:00Z"),
      ),
      pres("p-sans", new Date("2026-10-02T10:00:00Z"), "terminee", null),
    ]);
    expect(v.entonnoir).toEqual({ declarees: 2, validees: 1, reglees: 0, versees: 0 });
  });
});

describe("libelleType", () => {
  it("couvre tous les libellés métier", () => {
    expect(libelleType({ parrainage: true, activite: "formation", palier: null })).toBe(
      "Parrainage",
    );
    expect(libelleType({ parrainage: false, activite: "prime_challenge", palier: null })).toBe(
      "Prime",
    );
    expect(
      libelleType({ parrainage: false, activite: "formation", palier: PALIER_JOURNEE_IA }),
    ).toBe("Journée IA");
    expect(
      libelleType({ parrainage: false, activite: "formation", palier: PALIER_CONFERENCE }),
    ).toBe("Conférence");
    expect(libelleType({ parrainage: false, activite: "conference", palier: null })).toBe(
      "Conférence",
    );
    expect(
      libelleType({ parrainage: false, activite: "formation", palier: "formation-generale-1j" }),
    ).toBe("Formation");
    expect(libelleType({ parrainage: false, activite: "formation", palier: null })).toBe(
      "Formation",
    );
    expect(libelleType({ parrainage: false, activite: "audit", palier: null })).toBe("Audit");
    expect(libelleType({ parrainage: false, activite: "implementation", palier: null })).toBe(
      "Mise en service",
    );
    expect(libelleType({ parrainage: false, activite: "un_a_un", palier: null })).toBe(
      "Accompagnement individuel",
    );
    expect(libelleType({ parrainage: false, activite: "site_web", palier: null })).toBe("Site web");
    expect(libelleType({ parrainage: false, activite: "inconnue", palier: null })).toBe("Autre");
  });
});

describe("assemblerStats — rien qui vienne d'autres apporteurs", () => {
  it("ne contient ni moyenne, ni rang, ni classement (clés et valeurs)", () => {
    const v = stats(
      [pres("p1", new Date("2026-10-10T10:00:00Z"), "terminee", new Date("2026-10-12T10:00:00Z"))],
      [comm({ montantCents: 4_500 }), comm({ presentationId: null, parrainage: true })],
    );
    expect(JSON.stringify(v)).not.toMatch(
      /moyenne|rang|classement|pourcentage|évolution|taux|variation|%/i,
    );
  });
});
