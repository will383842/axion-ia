import { beforeEach, describe, expect, it, vi } from "vitest";

import { indexable, TYPE_APPORTEUR } from "../__fixtures__/hub-type";

const m = vi.hoisted(() => ({
  allume: vi.fn(async (_c: string) => false),
  types: vi.fn(async () => [] as unknown[]),
  membres: vi.fn(async () => [] as unknown[]),
  points: vi.fn(async () => [] as unknown[]),
  setting: vi.fn(async (_a: unknown) => null as unknown),
  membre: vi.fn(async (_a: unknown) => null as unknown),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { hubsParType: "equipe.hubs_par_type" },
  interrupteurEquipeActif: m.allume,
}));
vi.mock("../types-collaborateur", () => ({ lireTypesCollaborateur: m.types }));
vi.mock("../collaborateurs", () => ({ listPublishedMembers: m.membres, listMapPoints: m.points }));
vi.mock("@/lib/prisma", () => ({
  prisma: { siteSetting: { findUnique: m.setting }, teamMember: { findFirst: m.membre } },
}));
vi.mock("@/server/equipe/textes/similarites", () => ({ lireSimilarites: async () => new Map() }));

import {
  anciennesAdressesDepuisValeur,
  cheminsFichesDeCategorie,
  cheminsFichesDuMemeType,
  cheminsHubDeCategorie,
  cheminsHubDuMembre,
  hubDuMembre,
  lireHubsIndexables,
  resoudreHubType,
} from "../hubs-type-lecture";

const DEUX = [indexable({ slug: "camille-lyon" }), indexable({ slug: "thomas-nantes" })];

beforeEach(() => {
  vi.clearAllMocks();
  m.allume.mockResolvedValue(false);
  m.types.mockResolvedValue([TYPE_APPORTEUR]);
  m.membres.mockResolvedValue(DEUX);
  m.points.mockResolvedValue([]);
  m.setting.mockResolvedValue(null);
  delete process.env["DATABASE_URL"];
});

describe("interrupteur éteint (défaut) : rien ne change", () => {
  it("aucun hub, aucune lecture de fiches", async () => {
    expect(await resoudreHubType("mise-en-relation")).toBeNull();
    expect(await lireHubsIndexables()).toEqual([]);
    expect(m.membres).not.toHaveBeenCalled();
  });

  it("aucune redirection d'ancienne adresse", async () => {
    m.setting.mockResolvedValue({ value: { adresses: { "mise-en-relation-old": "apporteur" } } });
    expect(await resoudreHubType("mise-en-relation-old")).toBeNull();
  });
});

describe("interrupteur allumé", () => {
  beforeEach(() => m.allume.mockResolvedValue(true));

  it("adresse d'un hub à 2 fiches → hub indexable", async () => {
    const r = await resoudreHubType("mise-en-relation");
    expect(r?.type).toBe("hub");
    expect(r && r.type === "hub" ? r.hub.etat : null).toBe("indexable");
  });

  it("hub à 1 fiche → noindex ; à 0 → null (404)", async () => {
    m.membres.mockResolvedValue([DEUX[0]]);
    const r = await resoudreHubType("mise-en-relation");
    expect(r && r.type === "hub" ? r.hub.etat : null).toBe("noindex");
    m.membres.mockResolvedValue([]);
    expect(await resoudreHubType("mise-en-relation")).toBeNull();
  });

  it("slug d'une personne → null (la route continue)", async () => {
    expect(await resoudreHubType("camille-lyon")).toBeNull();
  });

  it("ancienne adresse → adresse actuelle du type", async () => {
    m.setting.mockResolvedValue({ value: { adresses: { "apport-affaires": "apporteur" } } });
    expect(await resoudreHubType("apport-affaires")).toEqual({
      type: "ancien",
      vers: "mise-en-relation",
    });
  });

  it("lireHubsIndexables : seulement N ≥ 2", async () => {
    expect((await lireHubsIndexables()).map((h) => h.hubSlug)).toEqual(["mise-en-relation"]);
    m.membres.mockResolvedValue([DEUX[0]]);
    expect(await lireHubsIndexables()).toEqual([]);
  });

  it("base en erreur → null / []", async () => {
    m.types.mockRejectedValue(new Error("base"));
    expect(await resoudreHubType("mise-en-relation")).toBeNull();
    expect(await lireHubsIndexables()).toEqual([]);
  });
});

describe("chemins de purge", () => {
  it("hub actuel + anciennes adresses du type", async () => {
    m.setting.mockResolvedValue({
      value: { adresses: { "apport-affaires": "apporteur", x: "autre" } },
    });
    expect(await cheminsHubDeCategorie("apporteur")).toEqual([
      "/fr/equipe/mise-en-relation",
      "/fr/equipe/apport-affaires",
    ]);
  });

  it("par le slug d'une fiche ; stub → []", async () => {
    m.membre.mockResolvedValue({ category: "apporteur" });
    expect(await cheminsHubDuMembre("camille-lyon")).toEqual(["/fr/equipe/mise-en-relation"]);
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await cheminsHubDuMembre("camille-lyon")).toEqual([]);
  });

  it("anciennesAdressesDepuisValeur ignore ce qui n'est pas lisible", () => {
    expect(anciennesAdressesDepuisValeur(null)).toEqual({});
    expect(anciennesAdressesDepuisValeur({ adresses: [] })).toEqual({});
    expect(anciennesAdressesDepuisValeur({ adresses: { a: "x", b: 3 } })).toEqual({ a: "x" });
  });
});

describe("hubDuMembre (composerHubType réel)", () => {
  it("interrupteur éteint → null", async () => {
    expect(await hubDuMembre("apporteur")).toBeNull();
  });

  it("allumé : 1 membre → null ; 2 membres → hub ; erreur → null", async () => {
    m.allume.mockResolvedValue(true);
    m.membres.mockResolvedValue([DEUX[0]]);
    expect(await hubDuMembre("apporteur")).toBeNull();
    m.membres.mockResolvedValue(DEUX);
    expect((await hubDuMembre("apporteur"))?.hubSlug).toBe("mise-en-relation");
    m.types.mockRejectedValue(new Error("base"));
    expect(await hubDuMembre("apporteur")).toBeNull();
  });
});

describe("fiches à revalider", () => {
  it("cheminsFichesDeCategorie : toutes les fiches du type, hors `sauf` ; stub → []", async () => {
    expect(await cheminsFichesDeCategorie("apporteur")).toEqual([
      "/fr/equipe/camille-lyon",
      "/fr/equipe/thomas-nantes",
    ]);
    expect(await cheminsFichesDeCategorie("apporteur", "camille-lyon")).toEqual([
      "/fr/equipe/thomas-nantes",
    ]);
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await cheminsFichesDeCategorie("apporteur")).toEqual([]);
  });

  it("cheminsFichesDuMemeType : seulement interrupteur allumé ET seuil franchi (1 ou 2 fiches)", async () => {
    m.membre.mockResolvedValue({ category: "apporteur" });
    expect(await cheminsFichesDuMemeType("camille-lyon")).toEqual([]); // éteint
    m.allume.mockResolvedValue(true);
    expect(await cheminsFichesDuMemeType("camille-lyon")).toEqual(["/fr/equipe/thomas-nantes"]);
    m.membres.mockResolvedValue([
      ...DEUX,
      indexable({ slug: "lea-paris" }),
      indexable({ slug: "jean-lille" }),
    ]);
    expect(await cheminsFichesDuMemeType("camille-lyon")).toEqual([]); // 4 fiches : pas au seuil
  });
});
