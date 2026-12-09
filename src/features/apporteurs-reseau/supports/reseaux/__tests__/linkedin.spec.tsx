// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: vi.fn() } } }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: vi.fn() }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j
      ? `data:image/png;base64,${readFileSync(join(__dirname, "__fixtures__", "photo-fictive.png")).toString("base64")}`
      : null,
}));

import { LINKEDIN } from "../linkedin";
import { kitDe } from "../catalogue-reseaux";
import { rendreVisuel, viderCacheRendu } from "../rendu/rendu";
import { garderVocabulaire } from "../textes/vocabulaire";
import { specVisuel } from "../zones";
import { CAMILLE, JULIEN, PERSONNES } from "./__fixtures__/personnes";

const PHOTO = { x: 0, y: 170, l: 440, h: 226 };

/** Vrai si un pixel noir (mode contrôle) se trouve dans la zone `r`. */
async function noirDans(
  octets: Buffer,
  r: { x: number; y: number; l: number; h: number },
): Promise<boolean> {
  const { data, info } = await sharp(octets)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.l; x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i]! < 90 && data[i + 1]! < 90 && data[i + 2]! < 90) return true;
    }
  }
  return false;
}

describe("LinkedIn · fiche", () => {
  it("2 bannières 1584 × 396 et la photo de profil", () => {
    const ids = LINKEDIN.visuels.map((v) => v.id);
    expect(ids).toEqual(
      expect.arrayContaining(["banniere-ordinateur", "banniere-telephone", "photo-profil-logo"]),
    );
    for (const id of ["banniere-ordinateur", "banniere-telephone"]) {
      const s = specVisuel("linkedin", id)!;
      expect([s.largeur, s.hauteur]).toEqual([1584, 396]);
    }
  });

  it("champs : Titre 220 sans lien, Infos 2 600 avec lien", () => {
    expect(LINKEDIN.champs).toEqual([
      { champ: "Titre", longueur: "titre", max: 220, lienPermis: false },
      { champ: "Infos", longueur: "long", max: 2600, lienPermis: true },
    ]);
    expect(LINKEDIN.champLien).toMatch(/Site web/);
  });

  it("parcours : 6 étapes numérotées, actions valides, lien de SA page, sans obligation", () => {
    expect(LINKEDIN.etapes.map((e) => e.numero)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const e of LINKEDIN.etapes) {
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(e.texte.length).toBeLessThanOrEqual(220);
      expect(e.texte).not.toMatch(/obligatoire|vous devez|il faut/i);
    }
    const dl = LINKEDIN.etapes[0]!.action;
    expect(dl).toMatchObject({ type: "telecharger" });
    for (const p of PERSONNES) {
      const etapes = kitDe(p).reseaux.find((r) => r.cle === "linkedin")!.etapesAdaptees;
      expect(etapes.map((e) => e.texte).join(" ")).toContain(p.url);
    }
  });

  it("vocabulaire publié respecté", () => {
    const textes = [
      LINKEDIN.pourquoi,
      LINKEDIN.dureeEstimee,
      ...LINKEDIN.avertissements,
      ...LINKEDIN.etapes.flatMap((e) => [e.titre, e.texte, e.repereEcran ?? ""]),
      ...LINKEDIN.visuels.flatMap((v) => [v.libelle, v.usage]),
    ];
    for (const t of textes) expect(garderVocabulaire(t)).toEqual([]);
  });

  it("descriptif : titre ≤ 220, Infos ≤ 2 600 et terminé par le lien de la page", () => {
    for (const p of PERSONNES) {
      const d = kitDe(p).descriptif;
      expect(d.titre.length).toBeLessThanOrEqual(220);
      expect(d.long.length).toBeLessThanOrEqual(2600);
      expect(d.long.endsWith(p.url)).toBe(true);
      expect(d.titre).not.toContain("http");
    }
  });
});

describe("LinkedIn · rendu", () => {
  beforeEach(() => viderCacheRendu());

  it.each(
    PERSONNES.flatMap((p) =>
      ["banniere-ordinateur", "banniere-telephone"].map((id) => [p.nom, id, p] as const),
    ),
  )("%s · %s : PNG 1584 × 396 sous 8 Mo", async (_n, id, p) => {
    const f = await rendreVisuel(p, "linkedin", id);
    expect(f).not.toBeNull();
    const m = await sharp(f!.octets).metadata();
    expect([m.width, m.height, m.format]).toEqual([1584, 396, "png"]);
    expect(f!.octets.length).toBeLessThanOrEqual(8 * 1024 * 1024);
    expect(f!.nomFichier).toBe(
      `axion-ia-com-linkedin-banniere-${id.split("-")[1]}-${p.nom.toLowerCase()}.png`,
    );
  });

  it.each(PERSONNES.map((p) => [p.nom, p] as const))(
    "%s : contrôle, rien d'écrit sous la photo de profil, ni hors zones utiles",
    async (_n, p) => {
      for (const id of ["banniere-ordinateur", "banniere-telephone"]) {
        const spec = specVisuel("linkedin", id)!;
        const f = await rendreVisuel(p, "linkedin", id, { controle: true });
        expect(f).not.toBeNull();
        expect(await noirDans(f!.octets, PHOTO)).toBe(false);
        // Du texte existe bien dans la zone utile.
        expect(await noirDans(f!.octets, spec.zoneUtile)).toBe(true);
        // Version téléphone : rien hors de x 460 → 1340.
        if (id === "banniere-telephone") {
          expect(await noirDans(f!.octets, { x: 0, y: 0, l: 460, h: 396 })).toBe(false);
          expect(await noirDans(f!.octets, { x: 1340, y: 0, l: 244, h: 396 })).toBe(false);
        }
      }
    },
  );

  it("palette : les 2 couleurs de la famille (prune + or / vert + anis), pas celles de l'autre", async () => {
    const attendu = {
      [CAMILLE.slug]: { famille: ["#8c1d5e", "#e5a419"], autre: ["#1c5b38", "#bcc93c"] },
      [JULIEN.slug]: { famille: ["#1c5b38", "#bcc93c"], autre: ["#8c1d5e", "#e5a419"] },
    } as const;
    const compte = async (o: Buffer, hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const { data } = await sharp(o).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let n = 0;
      for (let i = 0; i < data.length; i += 3) {
        if (
          Math.abs(data[i]! - r!) <= 4 &&
          Math.abs(data[i + 1]! - g!) <= 4 &&
          Math.abs(data[i + 2]! - b!) <= 4
        )
          n++;
      }
      return n;
    };
    for (const p of PERSONNES) {
      for (const id of ["banniere-ordinateur", "banniere-telephone"]) {
        const f = await rendreVisuel(p, "linkedin", id);
        for (const c of attendu[p.slug]!.famille)
          expect(await compte(f!.octets, c)).toBeGreaterThan(500);
        for (const c of attendu[p.slug]!.autre) expect(await compte(f!.octets, c)).toBe(0);
      }
    }
    const a = await rendreVisuel(CAMILLE, "linkedin", "banniere-ordinateur");
    const b = await rendreVisuel(JULIEN, "linkedin", "banniere-ordinateur");
    expect(a!.octets.equals(b!.octets)).toBe(false);
  });
});
