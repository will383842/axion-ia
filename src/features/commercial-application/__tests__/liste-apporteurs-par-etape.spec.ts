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
const appelsLus = vi.fn();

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

vi.mock("../appels-relance-lecture", () => ({
  lireAppelsListe: (...a: unknown[]) => appelsLus(...a),
}));
vi.mock("../retenus-sans-fiche", () => ({
  lireRetenusSansFiche: (...a: unknown[]) => retenusSansFiche(...a),
}));

import { listerCandidatsParOnglet } from "../liste-apporteurs-par-etape";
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
  appelsLus.mockResolvedValue(new Map());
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

  it("« À faire » réunit les retenus et les nouveaux, les plus urgents d'abord, sans les « Sans nouvelles »", async () => {
    lectures([personne("a", 1), personne("b", 2), personne("c", 3), personne("d", 4)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "a-faire" }, MAINTENANT);
    // a, b : contrat à envoyer (b plus ancien) ; d : nouveau ; c : lien depuis le 03/11 (> 14 j) :
    // « Sans nouvelles », compté dans son onglet mais plus dans « À faire ».
    expect(r.items.map((i) => i.id)).toEqual(["b", "a", "d"]);
    expect(r.compteurs["a-faire"]).toBe(3);
    expect(r.compteurs["contrat-a-envoyer"]).toBe(2);
    expect(r.compteurs["sans-nouvelles"]).toBe(1);
    expect(r.compteurs["nouveaux"]).toBe(1);
  });

  it("« À faire » exclut aussi un « À noter » de 30 jours ou plus ; son onglet le compte", async () => {
    const fait = (jourEchange: string): SuiviInvitation => ({
      invitation: new Date("2026-09-01T10:00:00Z"),
      relances: [],
      echange: "reserve",
      echangeLe: new Date(`${jourEchange}T10:00:00Z`),
    });
    suivis.mockResolvedValue(
      new Map<string, SuiviInvitation>([
        ["a", fait("2026-11-20")], // 17 j : dedans
        ["b", fait("2026-11-07")], // 30 j : dehors
      ]),
    );
    lectures([personne("a", 1), personne("b", 2)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "a-faire" }, MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["a"]);
    expect(r.compteurs["a-faire"]).toBe(1);
    expect(r.compteurs["a-noter"]).toBe(2);
    const onglet = await listerCandidatsParOnglet({}, { onglet: "a-noter" }, MAINTENANT);
    expect(onglet.items.map((i) => i.id).sort()).toEqual(["a", "b"]);
  });

  it("un onglet étape ne montre que son étape, les compteurs restent ceux des actifs", async () => {
    lectures([personne("a", 1), personne("b", 2), personne("c", 3), personne("d", 4)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "nouveaux" }, MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["d"]);
    expect(r.compteurs["contrat-a-envoyer"]).toBe(2);
  });

  it("« Contrat demandé » : onglet « Contrat à envoyer », compté, dans « À faire » au rang 1 (le plus ancien d'abord)", async () => {
    // e : le candidat a cliqué le bouton de l'e-mail « après l'échange » (aucune décision notée) ;
    // f : même clic, mais la fiche est classée « sans suite » — la demande l'emporte ;
    // b : retenu depuis le 05/11 (plus ancien) ; a : retenu depuis le 20/11.
    lectures([
      { ...personne("e", 5), contratDemandeLe: "2026-12-05T13:00:00.000Z" },
      {
        ...personne("f", 6),
        contratDemandeLe: "2026-12-06T13:00:00.000Z",
        sansSuiteAt: "2026-12-01T10:00:00.000Z",
      },
      personne("a", 1),
      personne("b", 2),
    ]);
    const r = await listerCandidatsParOnglet({}, { onglet: "a-faire" }, MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["b", "a", "e", "f"]);
    expect(r.compteurs["contrat-a-envoyer"]).toBe(4);
    expect(r.compteurs["a-faire"]).toBe(4);
    expect(r.compteurs["clos"]).toBe(0);
    expect(r.etapeDe.get("e")).toEqual({
      type: "contrat-demande",
      le: new Date("2026-12-05T13:00:00.000Z"),
    });
    expect(r.etapeDe.get("f")?.type).toBe("contrat-demande");
    expect(r.ongletDe.get("e")).toBe("contrat-a-envoyer");
    const onglet = await listerCandidatsParOnglet({}, { onglet: "contrat-a-envoyer" }, MAINTENANT);
    expect(onglet.items.map((i) => i.id).sort()).toEqual(["a", "b", "e", "f"]);
  });

  it("« Contrat demandé » ne l'emporte pas sur un dossier ouvert : le contrat est déjà parti", async () => {
    lectures([{ ...personne("e", 5), contratDemandeLe: "2026-12-05T13:00:00.000Z" }]);
    dossiers.mockResolvedValue(
      new Map([
        [
          "e",
          {
            id: "dossier-e",
            statut: "dossier_en_cours" as const,
            signeParSocieteAt: null,
            contratEnvoyeLe: new Date("2026-12-06T10:00:00Z"),
          },
        ],
      ]),
    );
    const r = await listerCandidatsParOnglet({}, { onglet: "contrat-envoye" }, MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["e"]);
    expect(r.etapeDe.get("e")?.type).toBe("contrat-envoye");
    expect(r.compteurs["contrat-a-envoyer"]).toBe(0);
  });

  it("une ligne sans le champ (anciennes données) se lit comme avant : aucune demande", async () => {
    lectures([personne("d", 4)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "nouveaux" }, MAINTENANT);
    expect(r.etapeDe.get("d")?.type).toBe("candidat");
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

describe("« À appeler » dans la liste", () => {
  const dossier = (id: string, extra: Record<string, unknown> = {}) => ({
    id: `d-${id}`,
    statut: "dossier_en_cours",
    signeParSocieteAt: null,
    contratEnvoyeLe: new Date("2026-11-20T10:00:00Z"), // 17 jours avant MAINTENANT
    ...extra,
  });
  function lecturesActifs(actifs: unknown[]) {
    personnes.mockImplementation(async (p: { deleted: boolean; includeArchived: boolean }) =>
      p.deleted || p.includeArchived ? [] : actifs,
    );
    comptes.mockResolvedValue(0);
  }

  it("compte « À appeler » une fois, sans double compte dans « À faire »", async () => {
    suivis.mockResolvedValue(new Map());
    dossiers.mockResolvedValue(new Map([["a", dossier("a")]]));
    lecturesActifs([personne("a", 1)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "a-appeler" }, MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["a"]);
    expect(r.compteurs["a-appeler"]).toBe(1);
    expect(r.compteurs["a-faire"]).toBe(1); // une personne = une ligne, jamais deux
    const faire = await listerCandidatsParOnglet({}, { onglet: "a-faire" }, MAINTENANT);
    expect(faire.items.map((i) => i.id)).toEqual(["a"]);
    expect(faire.compteurs["a-faire"]).toBe(1);
  });

  it("un dossier signé sort de la liste « À appeler »", async () => {
    suivis.mockResolvedValue(new Map());
    dossiers.mockResolvedValue(
      new Map([["a", dossier("a", { signeParApporteurAt: new Date("2026-12-01T10:00:00Z") })]]),
    );
    lecturesActifs([personne("a", 1)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "a-appeler" }, MAINTENANT);
    expect(r.items).toEqual([]);
    expect(r.compteurs["a-appeler"]).toBe(0);
  });

  it("un dossier classé, ou un contrat parti depuis moins de 10 jours, n'est pas à appeler", async () => {
    suivis.mockResolvedValue(new Map());
    dossiers.mockResolvedValue(
      new Map([
        ["a", dossier("a", { classe: true })],
        ["b", dossier("b", { contratEnvoyeLe: new Date("2026-12-01T10:00:00Z") })],
      ]),
    );
    lecturesActifs([personne("a", 1), personne("b", 2)]);
    const r = await listerCandidatsParOnglet({}, { onglet: "a-appeler" }, MAINTENANT);
    expect(r.compteurs["a-appeler"]).toBe(0);
  });

  it("un rappel noté repousse l'échéance ; après le jour prévu il revient", async () => {
    suivis.mockResolvedValue(new Map());
    dossiers.mockResolvedValue(new Map([["a", dossier("a")]]));
    lecturesActifs([personne("a", 1)]);
    const resume = (revoirLe: string) =>
      new Map([
        [
          "d-a",
          {
            nombre: 1,
            dernier: {
              id: "x",
              appeleAt: new Date("2026-12-05T10:00:00Z"),
              decision: "rappeler",
              revoirLe,
            },
          },
        ],
      ]);
    appelsLus.mockResolvedValue(resume("2026-12-10"));
    expect(
      (await listerCandidatsParOnglet({}, { onglet: "a-appeler" }, MAINTENANT)).compteurs[
        "a-appeler"
      ],
    ).toBe(0);
    appelsLus.mockResolvedValue(resume("2026-12-07"));
    expect(
      (await listerCandidatsParOnglet({}, { onglet: "a-appeler" }, MAINTENANT)).compteurs[
        "a-appeler"
      ],
    ).toBe(1);
  });
});
