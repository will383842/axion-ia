// @vitest-environment node
// « Bien démarrer » (DS-16) : la lecture (photo, page et première entreprise LUES, jamais écrites) et l'Accueil.
// SENTINELLE (pas d'instantané HTML) : interrupteur éteint = l'Accueil appelle `lirePourDemarrer` comme sur main
// et la table n'est pas lue.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
  lireVuePageEquipe: vi.fn(),
  lireAccordPage: vi.fn(),
  lirePourDemarrer: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurDemarrageEtape: {
      findMany: h.findMany,
      create: h.create,
      upsert: h.upsert,
      update: h.update,
      deleteMany: h.deleteMany,
    },
    presentationEntreprise: { findFirst: h.findFirst },
  },
}));
vi.mock("../../page-equipe-lecture", () => ({
  lireVuePageEquipe: h.lireVuePageEquipe,
  lireAccordPage: h.lireAccordPage,
}));
vi.mock("../../page-equipe-photo-espace", () => ({
  ficheAUnePhotoUtilisable: (v: { aUnePhoto: boolean; etat: string }) =>
    v.aUnePhoto && v.etat !== "retiree" && v.etat !== "photo_a_refaire",
}));
vi.mock("../../pour-demarrer/etat", async (orig) => ({
  ...(await orig<typeof import("../../pour-demarrer/etat")>()),
  lirePourDemarrer: h.lirePourDemarrer,
}));

import { toutEstFait, type EtapeEtat } from "../../pour-demarrer/etat";
import { lireAccueilDemarrage } from "../accueil";
import { lireDemarrage } from "../lecture";

const DOSSIER = {
  id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  statut: "signe",
  restreint: false,
} as never;
const BASE = "/apporteur/dossier/x/y";
const bloc = (page: boolean, carte: boolean, reseaux: boolean): EtapeEtat[] => [
  { cle: "page", fait: page, href: "a" },
  { cle: "carte", fait: carte, href: "b" },
  { cle: "reseaux", fait: reseaux, href: "c" },
];

beforeEach(() => {
  vi.clearAllMocks();
  h.findMany.mockResolvedValue([]);
  h.findFirst.mockResolvedValue(null);
  h.lireVuePageEquipe.mockResolvedValue({ aUnePhoto: false, etat: "aucune", slug: null });
  h.lireAccordPage.mockResolvedValue("m");
  h.lirePourDemarrer.mockResolvedValue(bloc(false, false, false));
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED;
});

describe("lireDemarrage", () => {
  it("la photo, la page et la première entreprise sont LUES ailleurs, jamais écrites dans la table", async () => {
    h.lireVuePageEquipe.mockResolvedValue({ aUnePhoto: true, etat: "en_ligne", slug: "camille" });
    h.findFirst.mockResolvedValue({ id: "p1" });
    h.findMany.mockResolvedValue([{ etape: "carte", etat: "fait" }]);
    const l = await lireDemarrage(DOSSIER);
    const etat = (c: string) => l.parcours.lignes.find((x) => x.def.cle === c)?.etat;
    expect(etat("photo")).toBe("fait");
    expect(etat("page")).toBe("fait");
    expect(etat("carte")).toBe("fait");
    expect(l.premiereEntrepriseFaite).toBe(true);
    for (const f of [h.create, h.upsert, h.update, h.deleteMany]) expect(f).not.toHaveBeenCalled();
  });

  it("toute lecture filtre par le dossier lu", async () => {
    await lireDemarrage(DOSSIER);
    expect(h.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b" },
    });
    expect(h.findFirst.mock.calls[0]?.[0]).toMatchObject({
      where: { apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b" },
    });
  });

  it("une photo à refaire ou une page non publiée ne comptent pas ; lignes inconnues ignorées ; rangé lu", async () => {
    h.lireVuePageEquipe.mockResolvedValue({ aUnePhoto: true, etat: "photo_a_refaire", slug: null });
    h.findMany.mockResolvedValue([
      { etape: "parcours_range", etat: "fait" },
      { etape: "inconnue", etat: "fait" },
      { etape: "linkedin", etat: "valeur-inconnue" },
    ]);
    const l = await lireDemarrage(DOSSIER);
    expect(l.parcours.faites).toBe(0);
    expect(l.parcours.range).toBe(true);
  });

  it("l'accord de la mention suit la fiche, et retombe sur « m » si la lecture échoue", async () => {
    h.lireAccordPage.mockRejectedValue(new Error("x"));
    expect((await lireDemarrage(DOSSIER)).accord).toBe("m");
    h.lireAccordPage.mockResolvedValue("f");
    expect((await lireDemarrage(DOSSIER)).accord).toBe("f");
  });
});

describe("l'Accueil : interrupteur ÉTEINT = main inchangé (sentinelle)", () => {
  it("appelle lirePourDemarrer exactement comme main (deux arguments) et ne lit pas la table", async () => {
    const r = await lireAccueilDemarrage(DOSSIER, BASE);
    expect(h.lirePourDemarrer).toHaveBeenCalledTimes(1);
    expect(h.lirePourDemarrer.mock.calls[0]).toEqual([DOSSIER, BASE]);
    expect(h.findMany).not.toHaveBeenCalled();
    expect(h.findFirst).not.toHaveBeenCalled();
    expect(r.carte).toBeNull();
    expect(r.pourDemarrer).toEqual(bloc(false, false, false));
  });
});

describe("l'Accueil : interrupteur ALLUMÉ", () => {
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED = "true";
  });

  it("le bloc « Pour démarrer » reste LE bloc : ses étapes 2 et 3 se lisent dans les cases, aucune carte en double", async () => {
    h.findMany.mockResolvedValue([
      { etape: "carte", etat: "fait" },
      { etape: "linkedin", etat: "fait" },
      { etape: "facebook", etat: "pas_pour_moi" },
      { etape: "google_business", etat: "pas_pour_moi" },
      { etape: "instagram", etat: "pas_pour_moi" },
      { etape: "tiktok", etat: "pas_pour_moi" },
    ]);
    await lireAccueilDemarrage(DOSSIER, BASE);
    expect(h.lirePourDemarrer.mock.calls[0]?.[2]).toEqual({ carteFaite: true, reseauxFaits: true });
    // Tant que le bloc est affiché (la page n'est pas en ligne), la carte n'apparaît pas.
    h.lirePourDemarrer.mockResolvedValue(bloc(false, true, true));
    expect((await lireAccueilDemarrage(DOSSIER, BASE)).carte).toBeNull();
  });

  it("quand « Pour démarrer » n'est plus affiché, la carte à anneau prend le relais", async () => {
    h.lirePourDemarrer.mockResolvedValue(bloc(true, true, true));
    expect(toutEstFait(bloc(true, true, true))).toBe(true);
    const r = await lireAccueilDemarrage(DOSSIER, BASE);
    expect(r.carte).not.toBeNull();
    expect(r.carte?.total).toBe(9);
  });

  it("parcours rangé : aucune carte", async () => {
    h.lirePourDemarrer.mockResolvedValue(bloc(true, true, true));
    h.findMany.mockResolvedValue([{ etape: "parcours_range", etat: "fait" }]);
    expect((await lireAccueilDemarrage(DOSSIER, BASE)).carte).toBeNull();
  });

  it("une lecture qui échoue ne casse jamais l'Accueil : on retombe sur le bloc de main", async () => {
    h.findMany.mockRejectedValue(new Error("table absente"));
    const r = await lireAccueilDemarrage(DOSSIER, BASE);
    expect(r.carte).toBeNull();
    expect(h.lirePourDemarrer.mock.calls[0]).toEqual([DOSSIER, BASE, undefined]);
  });

  it("« Pas pour moi » partout sur les réseaux ne vaut pas « réseaux faits »", async () => {
    h.findMany.mockResolvedValue(
      ["linkedin", "facebook", "google_business", "instagram", "tiktok"].map((etape) => ({
        etape,
        etat: "pas_pour_moi",
      })),
    );
    await lireAccueilDemarrage(DOSSIER, BASE);
    expect(h.lirePourDemarrer.mock.calls[0]?.[2]).toEqual({
      carteFaite: false,
      reseauxFaits: false,
    });
  });
});
