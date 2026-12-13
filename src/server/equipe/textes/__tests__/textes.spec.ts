import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  updateMany: vi.fn(),
  findMany: vi.fn(),
  findUnique: vi.fn(),
  membreUpdate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberTexte: {
      create: h.create,
      updateMany: h.updateMany,
      findMany: h.findMany,
      findUnique: h.findUnique,
    },
    teamMember: { update: h.membreUpdate },
  },
}));

import { changerStatutTexte, ecrireTexte, ecrireTextesOrigine } from "../ecrire";
import { lireTextesEnVigueur, lireToutesVersions, texteAffiche } from "../lecture";

const M = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.unstubAllEnvs();
  for (const f of Object.values(h)) f.mockReset();
  h.create.mockResolvedValue({ id: "t1" });
  h.updateMany.mockResolvedValue({ count: 1 });
  h.findUnique.mockResolvedValue({ memberId: M });
  h.membreUpdate.mockResolvedValue({});
});

describe("ecrire : création seulement", () => {
  it("(1) une réponse vide ne crée aucune ligne", async () => {
    await expect(
      ecrireTexte({
        memberId: M,
        section: "presentation",
        version: "origine",
        texte: "  ",
        auteur: "personne",
      }),
    ).rejects.toThrow();
    const n = await ecrireTextesOrigine(
      { teamMemberTexte: { create: h.create }, teamMember: { update: h.membreUpdate } } as never,
      M,
      { presentation: "", chemin_ia: "   " },
    );
    expect(n).toBe(0);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("(2) périodes, noms de secteur et langues sont refusés", async () => {
    for (const section of ["etape_1_periode", "secteur_1_nom", "langues", "reseaux", "inconnue"]) {
      await expect(
        ecrireTexte({ memberId: M, section, version: "origine", texte: "x", auteur: "personne" }),
      ).rejects.toThrow();
    }
    expect(h.create).not.toHaveBeenCalled();
  });

  it("ecrireTextesOrigine : une ligne par question texte non vide, rien pour les exclues", async () => {
    const n = await ecrireTextesOrigine(
      { teamMemberTexte: { create: h.create }, teamMember: { update: h.membreUpdate } } as never,
      M,
      {
        presentation: "Je suis Camille, à Lyon.",
        etape_1_texte: "Conseillère en agence",
        etape_1_periode: "2015-2019",
        secteur_1_nom: "Artisans",
        langues: "français",
        reseaux: "x",
        chemin_ia: "",
      },
    );
    expect(n).toBe(2);
    const sections = h.create.mock.calls.map((c) => c[0].data.section).sort();
    expect(sections).toEqual(["etape_1_texte", "presentation"]);
    expect(h.create.mock.calls[0]![0].data).toMatchObject({
      version: "origine",
      statut: "en_vigueur",
    });
  });

  it("empreinte SHA-256 et statut par défaut", async () => {
    await ecrireTexte({
      memberId: M,
      section: "presentation",
      version: "origine",
      texte: "abc",
      auteur: "personne",
    });
    const d = h.create.mock.calls[0]![0].data;
    expect(d.empreinte).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(d.statut).toBe("en_vigueur");
    expect(d.changeLeFond).toBe(false);
  });

  it("(6) changeLeFond refusé hors version will", async () => {
    await expect(
      ecrireTexte({
        memberId: M,
        section: "presentation",
        version: "personne",
        texte: "x",
        auteur: "personne",
        changeLeFond: true,
      }),
    ).rejects.toThrow();
    await ecrireTexte({
      memberId: M,
      section: "presentation",
      version: "will",
      texte: "x",
      auteur: "admin-1",
      changeLeFond: true,
    });
    expect(h.create.mock.calls[0]![0].data.changeLeFond).toBe(true);
  });
});

describe("changerStatutTexte", () => {
  it("(5) refuse ecartee → en_vigueur", async () => {
    await expect(changerStatutTexte("t1", "ecartee", "en_vigueur")).rejects.toThrow();
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("proposition → ecartee : updateMany sur le statut, sans toucher la fiche", async () => {
    await changerStatutTexte("t1", "proposition", "ecartee");
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: "t1", statut: "proposition" },
      data: { statut: "ecartee" },
    });
    expect(h.membreUpdate).not.toHaveBeenCalled();
  });
});

describe("(10) date de la fiche", () => {
  it("un texte will en vigueur avance updatedAt dans le même tx", async () => {
    await ecrireTexte({
      memberId: M,
      section: "presentation",
      version: "will",
      texte: "x",
      auteur: "admin-1",
    });
    expect(h.membreUpdate).toHaveBeenCalledTimes(1);
    const a = h.membreUpdate.mock.calls[0]![0];
    expect(a.where).toEqual({ id: M });
    expect(Object.keys(a.data)).toEqual(["updatedAt"]);
  });
  it("une proposition n'avance rien", async () => {
    await ecrireTexte({
      memberId: M,
      section: "presentation",
      version: "amelioree",
      texte: "x",
      auteur: "systeme",
      statut: "proposition",
    });
    expect(h.membreUpdate).not.toHaveBeenCalled();
  });
  it("proposition → en_vigueur avance updatedAt", async () => {
    await changerStatutTexte("t1", "proposition", "en_vigueur");
    expect(h.findUnique).toHaveBeenCalledWith({ where: { id: "t1" }, select: { memberId: true } });
    expect(h.membreUpdate).toHaveBeenCalledTimes(1);
  });
  it("pas d'avance si aucune ligne n'a changé", async () => {
    h.updateMany.mockResolvedValue({ count: 0 });
    await changerStatutTexte("t1", "proposition", "en_vigueur");
    expect(h.membreUpdate).not.toHaveBeenCalled();
  });
});

describe("lecture", () => {
  const ligne = (
    id: string,
    section: string,
    version: string,
    statut: string,
    j: number,
    texte = id,
  ) => ({
    id,
    section,
    version,
    statut,
    texte,
    auteur: "a",
    changeLeFond: false,
    creeLe: new Date(2026, 11, j),
  });

  it("(3) origine puis personne puis will ⇒ en vigueur = will", async () => {
    h.findMany.mockResolvedValue([
      ligne("o", "presentation", "origine", "en_vigueur", 1),
      ligne("p", "presentation", "personne", "en_vigueur", 2),
      ligne("w", "presentation", "will", "en_vigueur", 3),
    ]);
    const r = await lireTextesEnVigueur(M);
    expect(r["presentation"]?.version).toBe("will");
    expect(r["presentation"]?.texte).toBe("w");
  });

  it("(4) une proposition plus récente n'est pas en vigueur", async () => {
    const base = [
      ligne("o", "presentation", "origine", "en_vigueur", 1),
      ligne("a", "presentation", "amelioree", "proposition", 5),
    ];
    // La base applique le filtre `where` : on le rejoue.
    h.findMany.mockImplementation(async (a: { where: { statut?: string } }) =>
      base.filter((l) => a.where.statut === undefined || l.statut === a.where.statut),
    );
    const r = await lireTextesEnVigueur(M);
    expect(r["presentation"]?.version).toBe("origine");
    expect(h.findMany.mock.calls[0]![0].where).toMatchObject({ memberId: M, statut: "en_vigueur" });
  });

  it("(7) stub ⇒ {} sans requête", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await lireTextesEnVigueur(M)).toEqual({});
    expect(await lireToutesVersions(M)).toEqual({});
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("table absente (P2021) ⇒ {}", async () => {
    h.findMany.mockRejectedValue({ code: "P2021" });
    expect(await lireTextesEnVigueur(M)).toEqual({});
    expect(await lireToutesVersions(M)).toEqual({});
  });

  it("lireToutesVersions : du plus récent au plus ancien, par question", async () => {
    h.findMany.mockResolvedValue([
      ligne("w", "presentation", "will", "en_vigueur", 3),
      ligne("o", "presentation", "origine", "en_vigueur", 1),
    ]);
    const r = await lireToutesVersions(M);
    expect(r["presentation"]!.map((x) => x.id)).toEqual(["w", "o"]);
    expect(h.findMany.mock.calls[0]![0].orderBy).toEqual({ creeLe: "desc" });
  });

  it("(8) texteAffiche retombe sur la réponse brute, puis null", () => {
    const ev = {
      presentation: {
        texte: "T",
        version: "will" as const,
        changeLeFond: false,
        creeLe: new Date(),
      },
    };
    expect(texteAffiche(ev, { presentation: "brut" }, "presentation")).toBe("T");
    expect(texteAffiche({}, { presentation: "brut" }, "presentation")).toBe("brut");
    expect(texteAffiche({}, {}, "presentation")).toBeNull();
    expect(texteAffiche({}, { presentation: "  " }, "presentation")).toBeNull();
  });
});

describe("(9) lecture de la source", () => {
  const dir = join(process.cwd(), "src/server/equipe/textes");
  const lire = (f: string) => readFileSync(join(dir, f), "utf8");
  it("aucun delete ni update sur teamMemberTexte hors changerStatutTexte", () => {
    for (const f of ["ecrire.ts", "lecture.ts", "types.ts"]) {
      const src = lire(f);
      expect(src).not.toMatch(/teamMemberTexte\.(delete|deleteMany|update|upsert)\(/);
      expect(src).not.toMatch(/\.delete\(|\.deleteMany\(/);
      expect(src).not.toMatch(/server-only/);
      // Motif assemblé : ce fichier de test ne doit pas porter lui-même la chaîne interdite hors zone (§2 règle 6).
      expect(src).not.toMatch(new RegExp("from\\s+[\"'][^\"']*content" + "-gen"));
    }
    const ecrire = lire("ecrire.ts");
    expect(ecrire.match(/teamMemberTexte\.updateMany\(/g)?.length).toBe(1);
    const apres = ecrire.slice(ecrire.indexOf("export async function changerStatutTexte"));
    expect(apres).toMatch(/teamMemberTexte\.updateMany\(/);
    expect(ecrire).not.toMatch(/bioMd|categoryAnswers/);
  });
});

describe("la marque « Axion-IA » n'est jamais publiée nue (écriture et lecture)", () => {
  it("ecrireTexte écrit « Axion-IA.com » et l'empreinte du texte corrigé", async () => {
    await ecrireTexte({
      memberId: M,
      section: "presentation",
      version: "origine",
      texte: "Je présente axion-ia.\nAxion-IA aussi.",
      auteur: "personne",
    } as never);
    const data = h.create.mock.calls[0]![0].data;
    expect(data.texte).toBe("Je présente Axion-IA.com.\nAxion-IA.com aussi.");
  });
  it("lecture : ligne en vigueur ou réponse brute, jamais nue", () => {
    expect(texteAffiche({ presentation: { texte: "chez Axion-IA" } }, {}, "presentation")).toBe(
      "chez Axion-IA.com",
    );
    expect(texteAffiche({}, { presentation: "chez AXION-IA" }, "presentation")).toBe(
      "chez Axion-IA.com",
    );
  });
  it("de bout en bout : réponse brute → publication corrigée, garde statique encore rouge sur le brut", async () => {
    const brut = "Avec axion-ia, j'accompagne les dirigeants.";
    const { motsInterdits } = await import("@/lib/equipe/garde-independance");
    expect(motsInterdits(brut, "public", { marqueCorrigee: true })).toEqual([]);
    const publie = texteAffiche({}, { presentation: brut }, "presentation")!;
    expect(publie).toBe("Avec Axion-IA.com, j'accompagne les dirigeants.");
    expect(motsInterdits(publie, "public")).toEqual([]);
  });
});
