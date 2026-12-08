// La liste des candidats apporteurs PAR ÉTAPE : on compte par groupe, on filtre
// AVANT de découper en pages, « À envoyer » se lit du plus ancien au plus récent,
// et une lecture accessoire qui échoue est DITE, pas masquée.

import { beforeEach, describe, expect, it, vi } from "vitest";

const personnes = vi.fn();
const comptes = vi.fn();
const cles = vi.fn();
const suivis = vi.fn();
const dossiers = vi.fn();
const motifs = vi.fn();
const retenusSansFiche = vi.fn();

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/partners-sync/config", () => ({ canalPartnersOuvert: () => false }));
vi.mock("@/features/admin-submissions/reads", () => ({
  listerPersonnesApporteurs: (...a: unknown[]) => personnes(...a),
  compterPersonnesApporteurs: (...a: unknown[]) => comptes(...a),
  clesPersonnesApporteurs: (...a: unknown[]) => cles(...a),
}));
vi.mock("../invitation-apporteur", () => ({
  lireSuiviInvitationListe: (...a: unknown[]) => suivis(...a),
}));
vi.mock("../etape-apporteur-liste", () => ({
  lireDossiersApporteurListe: (...a: unknown[]) => dossiers(...a),
  lireMotifsSansLien: (...a: unknown[]) => motifs(...a),
}));

vi.mock("../retenus-sans-fiche", () => ({
  lireRetenusSansFiche: (...a: unknown[]) => retenusSansFiche(...a),
}));

import { listerApporteursParEtape, listerCandidatsParOnglet } from "../liste-apporteurs-par-etape";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";
import type { SuiviInvitation } from "@/lib/commercial-application/relance-invitation";

function personne(id: string, jour: number) {
  return {
    id,
    unifiedType: "recrutement",
    subType: CANDIDATURE_COMMERCIALE_SUBTYPE,
    sansSuiteAt: null,
    archivedAt: null,
    contactName: `Nom ${id}`,
    contactEmail: `${id}@exemple.fr`,
    submittedAt: new Date(`2026-11-${String(jour).padStart(2, "0")}T10:00:00Z`),
  };
}

const retenu = (le: string): SuiviInvitation => ({
  invitation: new Date("2026-10-01T10:00:00Z"),
  relances: [],
  echange: "reserve",
  echangeLe: new Date("2026-10-02T10:00:00Z"),
  decision: { type: "retenu", le: new Date(le) },
  echangeRetenuId: "evt",
});

const MAINTENANT = new Date("2026-12-07T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  comptes.mockResolvedValue(0);
  cles.mockResolvedValue(new Set<string>());
  personnes.mockResolvedValue([
    personne("a", 1),
    personne("b", 2),
    personne("c", 3),
    personne("d", 4),
  ]);
  suivis.mockResolvedValue(
    new Map<string, SuiviInvitation>([
      ["a", retenu("2026-11-20T10:00:00Z")],
      ["b", retenu("2026-11-05T10:00:00Z")],
      [
        "c",
        {
          invitation: new Date("2026-11-03T10:00:00Z"),
          relances: [],
          echange: null,
        },
      ],
    ]),
  );
  dossiers.mockResolvedValue(new Map());
  motifs.mockResolvedValue(new Map());
  retenusSansFiche.mockResolvedValue([]);
});

describe("listerApporteursParEtape", () => {
  it("compte chaque personne dans un groupe, tous les groupes présents", async () => {
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.compteurs["a-envoyer"]).toBe(2);
    expect(r.compteurs["avant-echange"]).toBe(2);
    expect(r.compteurs["clos"]).toBe(0);
    expect(Object.values(r.compteurs).reduce((x, y) => x + y, 0)).toBe(4);
    expect(r.total).toBe(4);
    expect(r.compteursIncomplets).toBe(false);
  });

  it("filtre AVANT de découper : l'onglet montre tous ses retenus, pas la tranche de la page 1", async () => {
    const r = await listerApporteursParEtape({ pageSize: 10 }, "a-envoyer", MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["b", "a"]);
    expect(r.total).toBe(2);
    // Les compteurs restent ceux de TOUTE la vue, pas du filtre.
    expect(r.compteurs["avant-echange"]).toBe(2);
  });

  it("« À envoyer » : le plus ancien d'abord (date de la décision)", async () => {
    const r = await listerApporteursParEtape({}, "a-envoyer", MAINTENANT);
    expect(r.items[0]!.id).toBe("b");
  });

  it("pagine après le filtre", async () => {
    const r = await listerApporteursParEtape(
      { pageSize: 10, page: 2 },
      "avant-echange",
      MAINTENANT,
    );
    expect(r.items).toEqual([]);
    expect(r.totalPages).toBe(1);
  });

  it("une valeur d'étape inconnue côté page donne « tous » (lireGroupeEtape) : ici, null = tout", async () => {
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.items).toHaveLength(4);
  });

  it("une lecture accessoire en échec ne fait pas tomber la liste : « compteurs incomplets »", async () => {
    dossiers.mockRejectedValue(new Error("base lente"));
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.compteursIncomplets).toBe(true);
    expect(r.items).toHaveLength(4);
  });

  it("les « Retenus sans fiche » sont rendus à part et comptés dans « À envoyer »", async () => {
    retenusSansFiche.mockResolvedValue([
      {
        eventId: "e1",
        nomAffiche: "ANDELE",
        debut: null,
        retenuLe: new Date(),
        source: "api_poll",
      },
    ]);
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.retenusSansFiche).toHaveLength(1);
    expect(r.compteurs["a-envoyer"]).toBe(3); // 2 fiches + 1 retenu sans fiche
    expect(r.total).toBe(4); // la pagination ne compte que les fiches
    expect(r.compteursIncomplets).toBe(false);
  });

  it("lecture des retenus sans fiche en échec : « compteurs incomplets », la liste tient", async () => {
    retenusSansFiche.mockRejectedValue(new Error("base lente"));
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.compteursIncomplets).toBe(true);
    expect(r.retenusSansFiche).toEqual([]);
    expect(r.items).toHaveLength(4);
  });
});

describe("listerCandidatsParOnglet", () => {
  /** Les trois lectures (actifs, archivés, corbeille) rendent chacune leur population. */
  function lectures(actifs: unknown[], archives: unknown[] = [], corbeille: unknown[] = []) {
    personnes.mockImplementation(
      async (
        p: { deleted: boolean; includeArchived: boolean },
        o?: { seulementRangees?: boolean },
      ) =>
        p.deleted
          ? corbeille
          : p.includeArchived
            ? o?.seulementRangees
              ? archives.filter((x) => (x as { archivedAt: unknown }).archivedAt)
              : archives
            : actifs,
    );
    // Le compte léger rend ce que la lecture complète rendrait (archivés : seulement les rangés).
    comptes.mockImplementation(async (p: { deleted: boolean }) =>
      p.deleted
        ? corbeille.length
        : archives.filter((x) => (x as { archivedAt: unknown }).archivedAt).length,
    );
  }

  it("« À faire » réunit les retenus, les nouveaux et les sans nouvelles, les plus urgents d'abord", async () => {
    lectures([personne("a", 1), personne("b", 2), personne("c", 3), personne("d", 4)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "a-faire" }, MAINTENANT);
    // a, b : contrat à envoyer (b plus ancien) ; d : nouveau ; c : lien depuis le 03/11 (> 14 j).
    expect(r.items.map((i) => i.id)).toEqual(["b", "a", "d", "c"]);
    expect(r.compteurs["a-faire"]).toBe(4);
    expect(r.compteurs["contrat-a-envoyer"]).toBe(2);
    expect(r.compteurs["sans-nouvelles"]).toBe(1);
    expect(r.compteurs["nouveaux"]).toBe(1);
  });

  it("un onglet étape ne montre que son étape, les compteurs restent ceux des actifs", async () => {
    lectures([personne("a", 1), personne("b", 2), personne("c", 3), personne("d", 4)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "nouveaux" }, MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["d"]);
    expect(r.compteurs["contrat-a-envoyer"]).toBe(2);
  });

  it("repère les tests et les doublons sans rien retirer des compteurs", async () => {
    lectures([
      { ...personne("a", 1), contactName: "test-will", contactEmail: "w@exemple.fr" },
      { ...personne("d", 4), lignesDeLaPersonne: 2 },
    ]);
    const tests = await listerCandidatsParOnglet(
      {},
      { onglet: "a-faire", seulementTests: true },
      MAINTENANT,
    );
    expect(tests.items.map((i) => i.id)).toEqual(["a"]);
    expect(tests.nombreTests).toBe(1);
    expect(tests.nombreDoublons).toBe(1);
    expect(tests.compteurs["a-faire"]).toBe(2);
    const doublons = await listerCandidatsParOnglet(
      {},
      { onglet: "a-faire", seulementDoublons: true },
      MAINTENANT,
    );
    expect(doublons.items.map((i) => i.id)).toEqual(["d"]);
  });

  it("archivés et corbeille : lus à part, comptés à droite, l'onglet d'étape ne les filtre pas", async () => {
    const rangee = (id: string, jour: number) => ({
      ...personne(id, jour),
      archivedAt: new Date("2026-11-30T10:00:00Z"),
    });
    // La lecture « avec archives » rend aussi les actifs : seul ce qui est rangé compte.
    lectures(
      [personne("a", 1)],
      [personne("a", 1), rangee("x", 5), rangee("y", 6)],
      [personne("z", 7)],
    );
    const r = await listerCandidatsParOnglet(
      {},
      { onglet: "nouveaux", vue: "archives" },
      MAINTENANT,
    );
    expect(r.items.map((i) => i.id).sort()).toEqual(["x", "y"]);
    expect(r.nombreArchives).toBe(2);
    expect(r.nombreCorbeille).toBe(1);
    expect(r.compteurs["a-faire"]).toBe(1);
    const c = await listerCandidatsParOnglet(
      {},
      { onglet: "a-faire", vue: "corbeille" },
      MAINTENANT,
    );
    expect(c.items.map((i) => i.id)).toEqual(["z"]);
  });

  it("ne charge en entier QUE la vue affichée ; l'autre se compte sans lecture complète", async () => {
    lectures([personne("a", 1)], [], [personne("z", 7)]);
    await listerCandidatsParOnglet({}, { onglet: "a-faire" }, MAINTENANT);
    // Une seule lecture complète (les actifs) ; archivés et corbeille passent par le compte.
    expect(personnes).toHaveBeenCalledTimes(1);
    expect(comptes).toHaveBeenCalledTimes(2);
    personnes.mockClear();
    comptes.mockClear();
    await listerCandidatsParOnglet({}, { onglet: "a-faire", vue: "corbeille" }, MAINTENANT);
    expect(personnes).toHaveBeenCalledTimes(2); // actifs + corbeille
    expect(comptes).toHaveBeenCalledTimes(1); // archivés seulement
  });

  it("« Archivés » exclut les personnes déjà présentes dans les actifs", async () => {
    lectures([personne("a", 1)]);
    cles.mockResolvedValue(new Set(["h-a"]));
    await listerCandidatsParOnglet({}, { onglet: "a-faire", vue: "archives" }, MAINTENANT);
    const opts = personnes.mock.calls.find(
      (c) => (c[0] as { includeArchived: boolean }).includeArchived,
    )![1];
    expect(opts).toEqual({ exclureCles: new Set(["h-a"]), seulementRangees: true });
    expect(comptes.mock.calls.every((c) => c[0].deleted || c[1]?.exclureCles?.has("h-a"))).toBe(
      true,
    );
  });

  it("« Corbeille » exclut aussi les personnes actives, en liste comme au compteur", async () => {
    lectures([personne("a", 1)], [], [personne("z", 7)]);
    cles.mockResolvedValue(new Set(["h-a"]));
    await listerCandidatsParOnglet({}, { onglet: "a-faire", vue: "corbeille" }, MAINTENANT);
    const lue = personnes.mock.calls.find((c) => (c[0] as { deleted: boolean }).deleted)![1];
    expect(lue).toEqual({ exclureCles: new Set(["h-a"]) });
    personnes.mockClear();
    comptes.mockClear();
    await listerCandidatsParOnglet({}, { onglet: "a-faire" }, MAINTENANT);
    const compte = comptes.mock.calls.find((c) => c[0].deleted)!;
    expect(compte[1]?.exclureCles?.has("h-a")).toBe(true);
  });
});
