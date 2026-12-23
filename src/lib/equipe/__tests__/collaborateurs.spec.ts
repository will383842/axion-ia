import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { teamMember, authorProfile, teamMemberRedirection, teamMemberType, siteSetting } =
  vi.hoisted(() => ({
    teamMember: { findFirst: vi.fn(), findMany: vi.fn() },
    authorProfile: { findUnique: vi.fn() },
    teamMemberRedirection: { findUnique: vi.fn(), createMany: vi.fn() },
    teamMemberType: { findFirst: vi.fn() },
    siteSetting: { findUnique: vi.fn() },
  }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember,
    authorProfile,
    teamMemberRedirection,
    teamMemberType,
    siteSetting,
    $queryRaw: vi.fn(),
  },
}));
const lireFicheProvisoire = vi.hoisted(() => vi.fn(async (_slug: string) => null as unknown));
vi.mock("../provisoire-lecture", () => ({ lireFicheProvisoire }));

import {
  getPublishedMember,
  listMapPoints,
  listPublishedMembers,
  resoudreFicheEquipe,
} from "../collaborateurs";

const URL_AVANT = process.env["DATABASE_URL"];
beforeEach(() => {
  vi.clearAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db.example:5432/x";
  process.env["PII_EMPREINTE_SECRET"] = "secret-de-test-redirections";
  teamMemberRedirection.findUnique.mockResolvedValue(null);
  teamMemberType.findFirst.mockResolvedValue(null);
  siteSetting.findUnique.mockResolvedValue(null);
  lireFicheProvisoire.mockResolvedValue(null);
});
afterEach(() => {
  process.env["DATABASE_URL"] = URL_AVANT;
  delete process.env["PII_EMPREINTE_SECRET"];
});

const membre = { slug: "camille", firstName: "Camille", status: "publie" };

describe("lecteurs stub-aware", () => {
  it("base stub : null / [] sans appeler Prisma", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await getPublishedMember("camille")).toBeNull();
    expect(await listPublishedMembers()).toEqual([]);
    expect(await listMapPoints()).toEqual([]);
    expect(teamMember.findFirst).not.toHaveBeenCalled();
    expect(teamMember.findMany).not.toHaveBeenCalled();
  });

  it("P2021 (table absente) : vide, sans lever", async () => {
    const p2021 = Object.assign(new Error("table absente"), { code: "P2021" });
    teamMember.findFirst.mockRejectedValue(p2021);
    teamMember.findMany.mockRejectedValue(p2021);
    expect(await getPublishedMember("camille")).toBeNull();
    expect(await listPublishedMembers()).toEqual([]);
    expect(await listMapPoints()).toEqual([]);
  });

  it("une autre erreur remonte", async () => {
    teamMember.findFirst.mockRejectedValue(new Error("panne"));
    await expect(getPublishedMember("camille")).rejects.toThrow("panne");
  });

  it("ne lit que le statut « publie », hors demande d'effacement, et jamais un champ privé", async () => {
    teamMember.findFirst.mockResolvedValue(membre);
    await getPublishedMember("camille");
    const arg = teamMember.findFirst.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      select: Record<string, boolean>;
    };
    expect(arg.where).toMatchObject({
      slug: "camille",
      status: "publie",
      erasureRequestedAt: null,
    });
    for (const prive of [
      "contactEmailEnc",
      "contactEmailHash",
      "withdrawTokenHash",
      "consentNote",
      "photoStoragePath",
      "organizationName_",
    ]) {
      expect(arg.select[prive]).toBeUndefined();
    }
    expect(arg.select["firstName"]).toBe(true);
  });

  it("la liste et la carte filtrent « publie » ; la carte exige showOnMap", async () => {
    teamMember.findMany.mockResolvedValue([]);
    await listPublishedMembers();
    await listMapPoints();
    expect(teamMember.findMany.mock.calls[0]?.[0].where).toMatchObject({ status: "publie" });
    expect(teamMember.findMany.mock.calls[1]?.[0].where).toMatchObject({
      status: "publie",
      showOnMap: true,
    });
  });

  it("la carte ne demande pas de coordonnées et lit le choix d'afficher la ville", async () => {
    teamMember.findMany.mockResolvedValue([]);
    await listMapPoints();
    const arg = teamMember.findMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      select: Record<string, boolean>;
    };
    expect(arg.where).not.toHaveProperty("latitude");
    expect(arg.where).not.toHaveProperty("longitude");
    expect(arg.select["afficherVille"]).toBe(true);
  });

  it("une fiche sans coordonnées reste sur la carte", async () => {
    teamMember.findMany.mockResolvedValue([
      {
        slug: "camille",
        firstName: "Camille",
        category: "apporteur",
        citySlug: null,
        afficherVille: false,
        locationLabel: "Lyon (69)",
        departmentCode: "69",
        latitude: null,
        longitude: null,
      },
    ]);
    expect(await listMapPoints()).toHaveLength(1);
  });
});

describe("ordre de résolution de /equipe/[slug]", () => {
  it("(1) williams : statique, la base n'est jamais lue", async () => {
    expect(await resoudreFicheEquipe("williams")).toEqual({ type: "williams" });
    expect(teamMember.findFirst).not.toHaveBeenCalled();
    expect(authorProfile.findUnique).not.toHaveBeenCalled();
  });

  it("(1 bis) williams est rendu même base stub", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await resoudreFicheEquipe("williams")).toEqual({ type: "williams" });
  });

  it("(2) un TeamMember publié passe avant un AuthorProfile", async () => {
    teamMember.findFirst.mockResolvedValue(membre);
    authorProfile.findUnique.mockResolvedValue({ slug: "camille", isActive: true });
    const r = await resoudreFicheEquipe("camille");
    expect(r?.type).toBe("membre");
    expect(authorProfile.findUnique).not.toHaveBeenCalled();
  });

  it("(3) sinon l'AuthorProfile actif (Manon)", async () => {
    teamMember.findFirst.mockResolvedValue(null);
    authorProfile.findUnique.mockResolvedValue({ slug: "manon", isActive: true });
    expect((await resoudreFicheEquipe("manon"))?.type).toBe("auteur");
  });

  it("sinon null : aucun AuthorProfile", async () => {
    teamMember.findFirst.mockResolvedValue(null);
    authorProfile.findUnique.mockResolvedValue(null);
    expect(await resoudreFicheEquipe("y")).toBeNull();
  });

  it("ancien slug d'un membre publié → deplace, avec le slug courant", async () => {
    teamMember.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ slug: "marie-lyon" });
    expect(await resoudreFicheEquipe("marie-paris")).toEqual({
      type: "deplace",
      slug: "marie-lyon",
    });
    const arg = teamMember.findFirst.mock.calls[1]?.[0] as { where: Record<string, unknown> };
    expect(arg.where).toMatchObject({
      previousSlugs: { has: "marie-paris" },
      status: "publie",
      erasureRequestedAt: null,
    });
    expect(authorProfile.findUnique).not.toHaveBeenCalled();
  });

  it("ancienne adresse d'une page provisoire visible → deplace vers l'adresse courante", async () => {
    teamMember.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ slug: "marie-isere" });
    lireFicheProvisoire.mockImplementation(async (s: string) =>
      s === "marie-isere" ? { slug: "marie-isere" } : null,
    );
    expect(await resoudreFicheEquipe("marie-grenoble")).toEqual({
      type: "deplace",
      slug: "marie-isere",
    });
  });

  it("ancienne adresse d'une page provisoire éteinte ou invisible : `retire`, la nouvelle adresse n'est pas dévoilée", async () => {
    teamMember.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ slug: "marie-isere" })
      .mockResolvedValueOnce({ id: "m1" });
    authorProfile.findUnique.mockResolvedValue(null);
    expect(await resoudreFicheEquipe("marie-grenoble")).toEqual({ type: "retire" });
  });

  describe("adresse déjà en ligne, sans empreinte (fiche encore en base)", () => {
    // Base simulée : une seule fiche, filtrée par le `where` réellement envoyé (dernière lecture seulement).
    const ligneEnBase = (ligne: Record<string, unknown>) => {
      authorProfile.findUnique.mockResolvedValue(null);
      teamMember.findFirst.mockImplementation(
        async (q: { where: { AND?: Array<{ OR: Array<Record<string, unknown>> }> } }) => {
          if (!q.where.AND) return null;
          const [adresse, enLigne] = q.where.AND;
          const parAdresse = adresse!.OR.some((c) =>
            "slug" in c
              ? c["slug"] === ligne["slug"]
              : ((ligne["previousSlugs"] as string[]) ?? []).includes(
                  (c["previousSlugs"] as { has: string }).has,
                ),
          );
          const dejaVue = enLigne!.OR.some((c) => ligne[Object.keys(c)[0]!] != null);
          return parAdresse && dejaVue ? { id: "m1" } : null;
        },
      );
    };

    it.each([
      ["page provisoire éteinte sans retrait", { provisoireEnLigneAt: new Date() }],
      ["page provisoire retirée (date remise à zéro)", { provisoireGabarit: "provisoire-v1" }],
      ["fiche publiée puis retirée", { publishedAt: new Date() }],
    ])("%s → retire", async (_cas, ligne) => {
      ligneEnBase({ slug: "marie-isere", ...ligne });
      expect(await resoudreFicheEquipe("marie-isere")).toEqual({ type: "retire" });
    });

    it("ancienne adresse d'une fiche retirée → retire", async () => {
      ligneEnBase({ slug: "marie-isere", previousSlugs: ["marie-lyon"], publishedAt: new Date() });
      expect(await resoudreFicheEquipe("marie-lyon")).toEqual({ type: "retire" });
    });

    it("brouillon jamais mis en ligne, ou autre adresse → null (404)", async () => {
      ligneEnBase({ slug: "marie-isere", status: "a_valider" });
      expect(await resoudreFicheEquipe("marie-isere")).toBeNull();
      ligneEnBase({ slug: "marie-isere", publishedAt: new Date() });
      expect(await resoudreFicheEquipe("marie-inconnue")).toBeNull();
    });
  });

  it("empreinte présente (page retirée ou effacée) → retire, après l'AuthorProfile", async () => {
    teamMember.findFirst.mockResolvedValue(null);
    authorProfile.findUnique.mockResolvedValue(null);
    teamMemberRedirection.findUnique.mockResolvedValue({ id: "r1" });
    expect(await resoudreFicheEquipe("marie-lyon")).toEqual({ type: "retire" });
  });

  it("un membre republié est servi avant la redirection", async () => {
    teamMember.findFirst.mockResolvedValue(membre);
    teamMemberRedirection.findUnique.mockResolvedValue({ id: "r1" });
    expect((await resoudreFicheEquipe("camille"))?.type).toBe("membre");
    expect(teamMemberRedirection.findUnique).not.toHaveBeenCalled();
  });

  it("page d'auteur désactivée → retire (307 gardé)", async () => {
    teamMember.findFirst.mockResolvedValue(null);
    authorProfile.findUnique.mockResolvedValue({ slug: "manon", isActive: false });
    expect(await resoudreFicheEquipe("manon")).toEqual({ type: "retire" });
  });

  describe("adresse d'un hub par type qui n'est plus servi", () => {
    beforeEach(() => {
      teamMember.findFirst.mockResolvedValue(null);
      authorProfile.findUnique.mockResolvedValue(null);
    });

    it("adresse actuelle, type désactivé compris (aucun filtre sur `actif`) → retire", async () => {
      teamMemberType.findFirst.mockResolvedValue({ slug: "apporteur" });
      expect(await resoudreFicheEquipe("mise-en-relation")).toEqual({ type: "retire" });
      expect(teamMemberType.findFirst.mock.calls[0]![0].where).toEqual({
        hubSlug: "mise-en-relation",
      });
    });

    it("ancienne adresse d'un hub → retire ; adresse inconnue → null (404)", async () => {
      siteSetting.findUnique.mockResolvedValue({ value: { adresses: { ancien: "apporteur" } } });
      expect(await resoudreFicheEquipe("ancien")).toEqual({ type: "retire" });
      expect(await resoudreFicheEquipe("inconnu")).toBeNull();
      expect(await resoudreFicheEquipe("constructor")).toBeNull();
    });

    it("lecture en panne : l'erreur remonte, jamais un 404", async () => {
      teamMemberType.findFirst.mockRejectedValue(new Error("panne"));
      await expect(resoudreFicheEquipe("mise-en-relation")).rejects.toThrow("panne");
    });
  });

  it("un AuthorProfile actif n'est jamais redirigé", async () => {
    teamMember.findFirst.mockResolvedValue(null);
    authorProfile.findUnique.mockResolvedValue({ slug: "manon", isActive: true });
    teamMemberRedirection.findUnique.mockResolvedValue({ id: "r1" });
    expect((await resoudreFicheEquipe("manon"))?.type).toBe("auteur");
  });

  it("williams n'est jamais redirigé", async () => {
    teamMemberRedirection.findUnique.mockResolvedValue({ id: "r1" });
    expect(await resoudreFicheEquipe("williams")).toEqual({ type: "williams" });
  });
});
