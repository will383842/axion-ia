/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  interrupteur: vi.fn(),
  tmFind: vi.fn(),
  tmMany: vi.fn(),
  app: vi.fn(),
  appMany: vi.fn(),
  accord: vi.fn(),
  accordMany: vi.fn(),
  resMany: vi.fn(),
  refusMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findFirst: h.tmFind, findMany: h.tmMany },
    apporteurReseau: { findUnique: h.app, findMany: h.appMany },
    apporteurPageProvisoireAccord: { findUnique: h.accord, findMany: h.accordMany },
    teamPageRefus: { findMany: h.refusMany },
    apporteurResiliation: { findMany: h.resMany },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    pageProvisoire: "equipe.page_provisoire",
    pagesGeneriquesRetirees: "equipe.pages_generiques_retirees",
    provisoireSurCarte: "equipe.provisoire_sur_carte",
  },
  interrupteurEquipeActif: h.interrupteur,
}));

import {
  generiquesIndexables,
  lireFicheProvisoire,
  listFichesProvisoires,
  listPointsProvisoires,
} from "../provisoire-lecture";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");
const EN_LIGNE = new Date("2026-12-16T09:00:00Z");
const LIGNE = {
  slug: "marie-isere",
  firstName: "Marie",
  status: "provisoire",
  departmentCode: "38",
  afficherVille: false,
  locationLabel: "Isère",
  provisoireEnLigneAt: EN_LIGNE,
  erasureRequestedAt: null,
  apporteurReseauId: "a1",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
  h.interrupteur.mockResolvedValue(true);
  h.accord.mockResolvedValue({ retireAt: null, departementCode: "38", afficherVille: false });
  h.accordMany.mockResolvedValue([
    { apporteurId: "a1", retireAt: null, departementCode: "38", afficherVille: false },
  ]);
  h.resMany.mockResolvedValue([]);
  h.appMany.mockResolvedValue([]);
  h.refusMany.mockResolvedValue([]);
  h.tmFind.mockResolvedValue(LIGNE);
  h.app.mockResolvedValue({
    statut: "signe",
    signeParSocieteAt: new Date("2026-12-16T08:00:00Z"),
    contratSigneCle: "contrats/x.pdf",
    siren: "000000000",
    resilieAt: null,
    effaceLe: null,
  });
});

describe("lireFicheProvisoire : accord retiré, préavis (D9)", () => {
  it("accord retiré : la page n'est plus en ligne", async () => {
    h.accord.mockResolvedValue({ retireAt: new Date("2026-12-18T10:00:00Z") });
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
  });
  it("aucun accord enregistré : la page est en ligne (pas d'accord n'est pas un retrait)", async () => {
    h.accord.mockResolvedValue(null);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toMatchObject({
      slug: "marie-isere",
      departementCode: "38",
      ville: null,
    });
  });
  it.each([
    ["siren", { siren: null }],
    ["contratSigneCle", { contratSigneCle: null }],
  ])(
    "dossier « signé » sans %s (essai) : ni page, même avec une fiche showOnMap",
    async (_n, manque) => {
      h.app.mockResolvedValue({
        statut: "signe",
        signeParSocieteAt: new Date("2026-12-16T08:00:00Z"),
        contratSigneCle: "c",
        siren: "000000000",
        resilieAt: null,
        effaceLe: null,
        ...manque,
      });
      expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
    },
  );
  it("préavis ouvert : la page n'est plus en ligne", async () => {
    h.app.mockResolvedValue({
      statut: "signe",
      signeParSocieteAt: new Date("2026-12-16T08:00:00Z"),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      resilieAt: new Date("2026-12-19T08:00:00Z"),
      effaceLe: null,
    });
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
  });
});

describe("démission notifiée (D9) : la page est masquée même si le retrait immédiat a échoué", () => {
  const DEMISSION = [{ apporteurId: "a1", initiative: "apporteur", executeeAt: null }];
  it("lireFicheProvisoire : démission notifiée, dossier encore signé (resilieAt nul) → null", async () => {
    h.resMany.mockResolvedValue(DEMISSION);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
  });
  it("listPointsProvisoires : démission notifiée → aucun point", async () => {
    h.resMany.mockResolvedValue(DEMISSION);
    h.tmMany.mockResolvedValue([
      { ...LIGNE, category: "apporteur", citySlug: null, latitude: null, longitude: null },
    ]);
    h.appMany.mockResolvedValue([{ id: "a1", resilieAt: null }]);
    expect(await listPointsProvisoires(MAINTENANT)).toEqual([]);
  });
  it("résiliation par la SOCIÉTÉ avec préavis : la page reste jusqu'à l'effet", async () => {
    // La requête ne ramène que les démissions (initiative apporteur) : la société n'y figure pas.
    h.resMany.mockResolvedValue([]);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).not.toBeNull();
    expect(h.resMany.mock.calls[0]![0].where).toMatchObject({
      initiative: "apporteur",
      executeeAt: null,
    });
  });
});

describe("lireFicheProvisoire", () => {
  it("rend le prénom, le département et la date d'arrivée — rien d'autre", async () => {
    const f = await lireFicheProvisoire("marie-isere", MAINTENANT);
    expect(f).toEqual({
      slug: "marie-isere",
      prenom: "Marie",
      departementCode: "38",
      ville: null,
      accord: "n",
      signeAt: new Date("2026-12-16T08:00:00Z"),
      provisoireEnLigneAt: EN_LIGNE,
    });
  });
  it("la ville n'apparaît que si la personne l'a choisie", async () => {
    h.accord.mockResolvedValue({ retireAt: null, departementCode: "38", afficherVille: true });
    h.tmFind.mockResolvedValue({ ...LIGNE, afficherVille: true, locationLabel: "Grenoble (38)" });
    expect((await lireFicheProvisoire("marie-grenoble", MAINTENANT))?.ville).toBe("Grenoble");
  });
  it("« Ma page » ne va pas au-delà de l'accord : ville cochée ensuite, accord au département seul → pas de ville", async () => {
    h.tmFind.mockResolvedValue({
      ...LIGNE,
      afficherVille: true,
      departmentCode: "73",
      locationLabel: "Chambéry (73)",
    });
    const f = await lireFicheProvisoire("marie-isere", MAINTENANT);
    expect(f?.ville).toBeNull();
    expect(f?.departementCode).toBe("38");
  });
  it("interrupteur éteint : null, sans lire la base", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
    expect(h.tmFind).not.toHaveBeenCalled();
  });
  it("base factice du build (stub.invalid) : null, sans appeler Prisma", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
    expect(h.interrupteur).not.toHaveBeenCalled();
  });
  it.each([
    [
      "dossier non signé",
      () =>
        h.app.mockResolvedValue({
          statut: "resilie",
          signeParSocieteAt: EN_LIGNE,
          contratSigneCle: "contrats/x.pdf",
          siren: "000000000",
          resilieAt: null,
          effaceLe: null,
        }),
    ],
    [
      "dossier effacé",
      () =>
        h.app.mockResolvedValue({
          statut: "signe",
          signeParSocieteAt: EN_LIGNE,
          contratSigneCle: "contrats/x.pdf",
          siren: "000000000",
          resilieAt: null,
          effaceLe: new Date(),
        }),
    ],
    [
      "jamais contresigné",
      () =>
        h.app.mockResolvedValue({
          statut: "signe",
          signeParSocieteAt: null,
          resilieAt: null,
          effaceLe: null,
        }),
    ],
    [
      "effacement demandé",
      () => h.tmFind.mockResolvedValue({ ...LIGNE, erasureRequestedAt: new Date() }),
    ],
    ["statut retiré", () => h.tmFind.mockResolvedValue({ ...LIGNE, status: "retire" })],
    ["aucune fiche", () => h.tmFind.mockResolvedValue(null)],
  ])("%s : invisible", async (_n, regler) => {
    regler();
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
  });
  it("plus de limite de 90 jours : une page en ligne depuis août reste visible", async () => {
    h.tmFind.mockResolvedValue({ ...LIGNE, provisoireEnLigneAt: new Date("2026-08-01T00:00:00Z") });
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).not.toBeNull();
  });
  it("la page reste visible pendant que « Ma page » se remplit (en_apercu, a_valider)", async () => {
    for (const status of ["en_apercu", "en_preparation", "a_valider"]) {
      h.tmFind.mockResolvedValue({ ...LIGNE, status });
      expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).not.toBeNull();
    }
  });
});

describe("listPointsProvisoires (carte)", () => {
  beforeEach(() => {
    h.tmMany.mockResolvedValue([
      {
        ...LIGNE,
        category: "apporteur",
        citySlug: null,
        locationLabel: "Isère",
        latitude: 45.19,
        longitude: 5.72,
      },
    ]);
    h.appMany.mockResolvedValue([{ id: "a1" }]);
  });
  it("les deux interrupteurs allumés : un point au département", async () => {
    const p = await listPointsProvisoires(MAINTENANT);
    expect(p).toEqual([
      {
        slug: "marie-isere",
        firstName: "Marie",
        category: "apporteur",
        citySlug: null,
        afficherVille: false,
        locationLabel: "Isère",
        departmentCode: "38",
        latitude: 45.19,
        longitude: 5.72,
      },
    ]);
  });
  it("« Ma page » ne va pas au-delà de l'accord : ni ville, ni libellé, ni coordonnées de la ville", async () => {
    h.tmMany.mockResolvedValue([
      {
        ...LIGNE,
        category: "apporteur",
        citySlug: "chambery",
        afficherVille: true,
        departmentCode: "73",
        locationLabel: "Chambéry (73)",
        latitude: 45.56,
        longitude: 5.92,
      },
    ]);
    const [p] = await listPointsProvisoires(MAINTENANT);
    expect(p).toMatchObject({
      citySlug: null,
      afficherVille: false,
      locationLabel: null,
      departmentCode: "38",
      latitude: null,
      longitude: null,
    });
    expect(JSON.stringify(p)).not.toContain("Chamb");
  });
  it("l'un ou l'autre éteint : aucun point", async () => {
    h.interrupteur.mockImplementation(async (c: string) => c !== "equipe.provisoire_sur_carte");
    expect(await listPointsProvisoires(MAINTENANT)).toEqual([]);
    h.interrupteur.mockImplementation(async (c: string) => c !== "equipe.page_provisoire");
    expect(await listPointsProvisoires(MAINTENANT)).toEqual([]);
  });
  it("dossier non signé : le point disparaît", async () => {
    h.appMany.mockResolvedValue([]);
    expect(await listPointsProvisoires(MAINTENANT)).toEqual([]);
  });
});

describe("listPointsProvisoires : accord retiré, préavis (D9)", () => {
  beforeEach(() => {
    h.tmMany.mockResolvedValue([
      { ...LIGNE, category: "apporteur", citySlug: null, latitude: 45, longitude: 5 },
    ]);
    h.appMany.mockResolvedValue([{ id: "a1", resilieAt: null }]);
  });
  it("cas nominal : un point", async () => {
    expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(1);
  });
  it("accord retiré : aucun point", async () => {
    h.accordMany.mockResolvedValue([
      { apporteurId: "a1", retireAt: new Date("2026-12-18T10:00:00Z") },
    ]);
    expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(0);
  });
  it("préavis ouvert : aucun point", async () => {
    h.appMany.mockResolvedValue([{ id: "a1", resilieAt: new Date("2026-12-19T08:00:00Z") }]);
    expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(0);
  });
});

describe("refus actif et dossier d'essai (CARTE-2B, 2 et C)", () => {
  it("refus actif : la page est en 404 (null)", async () => {
    h.refusMany.mockResolvedValue([{ apporteurId: "a1" }]);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
  });
  it("refus annulé par la personne : la page revient", async () => {
    h.refusMany.mockResolvedValue([]);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toMatchObject({
      slug: "marie-isere",
    });
  });
  it("refus actif : aucun point sur la carte", async () => {
    h.tmMany.mockResolvedValue([
      { ...LIGNE, category: "apporteur", citySlug: null, latitude: 45, longitude: 5 },
    ]);
    h.appMany.mockResolvedValue([{ id: "a1", resilieAt: null }]);
    expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(1);
    h.refusMany.mockResolvedValue([{ apporteurId: "a1" }]);
    expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(0);
  });
  it("dossier d'essai (SIREN de la Société ou note « ESSAI recette ») : ni page ni point", async () => {
    h.tmMany.mockResolvedValue([
      { ...LIGNE, category: "apporteur", citySlug: null, latitude: 45, longitude: 5 },
    ]);
    h.appMany.mockResolvedValue([{ id: "a1", resilieAt: null, siren: "108018631" }]);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
    expect(await listPointsProvisoires(MAINTENANT)).toHaveLength(0);
    h.appMany.mockResolvedValue([
      {
        id: "a1",
        resilieAt: null,
        siren: "000000000",
        noteInterne: "ESSAI recette 10/12/2026 : x",
      },
    ]);
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toBeNull();
  });
  it("majuscule au prénom saisi tout en minuscules, à l'affichage", async () => {
    h.tmFind.mockResolvedValue({ ...LIGNE, firstName: "jean-marc" });
    expect(await lireFicheProvisoire("marie-isere", MAINTENANT)).toMatchObject({
      prenom: "Jean-Marc",
    });
  });
});

describe("coupe-circuit « Retirer les pages génériques de Google »", () => {
  it("indexées par défaut ; seul le coupe-circuit allumé les retire ; lecture en panne : indexées", async () => {
    h.interrupteur.mockImplementation(async () => false);
    expect(await generiquesIndexables()).toBe(true);
    h.interrupteur.mockImplementation(
      async (c: string) => c === "equipe.pages_generiques_retirees",
    );
    expect(await generiquesIndexables()).toBe(false);
    h.interrupteur.mockRejectedValue(new Error("base"));
    expect(await generiquesIndexables()).toBe(true);
  });
  it("profil sans SIREN ou sans contrat : jamais dans les pages génériques (plan du site, ItemList), coupe-circuit éteint", async () => {
    h.interrupteur.mockImplementation(
      async (c: string) => c !== "equipe.pages_generiques_retirees",
    );
    h.tmMany.mockResolvedValue([{ ...LIGNE, category: "apporteur", citySlug: null }]);
    // La base ne rend que les dossiers signés AVEC SIREN et contrat : ce profil n'y est pas.
    h.appMany.mockResolvedValue([]);
    expect(await generiquesIndexables()).toBe(true);
    expect(await listFichesProvisoires(MAINTENANT)).toHaveLength(0);
    const requete = JSON.stringify(h.appMany.mock.calls[0]?.[0]?.where);
    expect(requete).toContain("siren");
    expect(requete).toContain("contratSigneCle");
    expect(requete).toContain("signeParSocieteAt");
    // Dossier d'essai (SIREN de la Société) : exclu aussi.
    h.appMany.mockResolvedValue([{ id: "a1", resilieAt: null, siren: "108018631" }]);
    expect(await listFichesProvisoires(MAINTENANT)).toHaveLength(0);
  });
  it("la liste Équipe ne dépend pas de cet interrupteur (seulement de page_provisoire)", async () => {
    h.interrupteur.mockImplementation(async (c: string) => c === "equipe.page_provisoire");
    h.tmMany.mockResolvedValue([]);
    await listFichesProvisoires(MAINTENANT);
    const cles = h.interrupteur.mock.calls.map((a: unknown[]) => a[0]);
    expect(cles).toContain("equipe.page_provisoire");
    expect(cles).not.toContain("equipe.pages_generiques_retirees");
  });
});

describe("accord choisi en console : les deux lectures", () => {
  const reponses = (presenteeComme: unknown) => ({
    commun: { presenteeComme, metier: "METIER-SECRET" },
    categorie: { citation: "CITATION-SECRETE" },
  });
  const CLES = [
    "accord",
    "departementCode",
    "prenom",
    "provisoireEnLigneAt",
    "signeAt",
    "slug",
    "ville",
  ];

  beforeEach(() => {
    h.appMany.mockResolvedValue([
      { id: "a1", resilieAt: null, signeParSocieteAt: new Date("2026-12-16T08:00:00Z") },
    ]);
  });

  it.each([
    ["collaboratrice", "f"],
    ["collaborateur", "m"],
    ["autre", "n"],
    [undefined, "n"],
  ])("presenteeComme %j → %s, et aucune autre réponse ne sort", async (choix, accord) => {
    const ligne = { ...LIGNE, category: "apporteur", categoryAnswers: reponses(choix) };
    h.tmFind.mockResolvedValue(ligne);
    h.tmMany.mockResolvedValue([ligne]);
    const une = await lireFicheProvisoire("marie-isere", MAINTENANT);
    const liste = await listFichesProvisoires(MAINTENANT);
    expect(liste).toHaveLength(1);
    for (const f of [une!, liste[0]!]) {
      expect(f.accord).toBe(accord);
      expect(Object.keys(f).sort()).toEqual(CLES);
      expect(JSON.stringify(f)).not.toMatch(/SECRET|presenteeComme|categoryAnswers/);
    }
    // La base doit être interrogée sur la colonne, sinon l'accord resterait « n » en production.
    expect(h.tmFind.mock.calls[0]![0].select.categoryAnswers).toBe(true);
    expect(h.tmMany.mock.calls[0]![0].select.categoryAnswers).toBe(true);
    const points = await listPointsProvisoires(MAINTENANT);
    expect(JSON.stringify(points)).not.toMatch(/SECRET|presenteeComme|categoryAnswers/);
  });
});
