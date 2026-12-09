// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j
      ? `data:image/png;base64,${readFileSync(join(__dirname, "__fixtures__", "photo-fictive.png")).toString("base64")}`
      : null,
}));

import { kitDe } from "../catalogue-reseaux";
import { GOOGLE_BUSINESS } from "../google-business";
import { rendreVisuel } from "../rendu/rendu";
import { OCTETS_MIN_GOOGLE, specVisuel } from "../zones";
import { descriptifDe } from "../textes/descriptif";
import { garderVocabulaire } from "../textes/vocabulaire";
import { PERSONNES } from "./__fixtures__/personnes";

const IDS = ["gbp-logo", "gbp-couverture", "gbp-photo"] as const;
const DIMS = { "gbp-logo": [720, 720], "gbp-couverture": [1080, 608], "gbp-photo": [1200, 900] };

describe("Google Business : visuels", () => {
  it.each(PERSONNES.flatMap((p) => IDS.map((id) => [p.slug, p, id] as const)))(
    "%s %s : dimensions, poids, aucun texte",
    async (_s, p, id) => {
      const f = await rendreVisuel(p, "google-business", id);
      expect(f).not.toBeNull();
      const [l, h] = DIMS[id];
      expect(f!.largeur).toBe(l);
      expect(f!.hauteur).toBe(h);
      expect(f!.octets.length).toBeGreaterThanOrEqual(OCTETS_MIN_GOOGLE);
      expect(f!.octets.length).toBeLessThanOrEqual(5 * 1024 * 1024);
      expect(f!.type).toBe("image/png");
      expect(f!.nomFichier).not.toMatch(/[^a-z0-9.-]/);
    },
  );

  it("mode contrôle : image entièrement blanche (aucun texte, aucun logo)", async () => {
    for (const id of IDS) {
      const f = await rendreVisuel(PERSONNES[0], "google-business", id, { controle: true });
      const { data } = await sharp(f!.octets)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(data.every((v) => v === 255)).toBe(true);
    }
  });

  it("sans photo publique : pas de visuel", async () => {
    expect(
      await rendreVisuel({ ...PERSONNES[0], jetonPhoto: null }, "google-business", "gbp-logo"),
    ).toBeNull();
  });

  it("aucun repère ni texte sur image dans les spécifications", () => {
    for (const id of IDS) {
      const s = specVisuel("google-business", id)!;
      expect(s.repere).toBe("aucun");
      expect(s.texteSurImage).toBe(false);
    }
  });
});

describe("Google Business : parcours et descriptif", () => {
  it("5 images : les 3 visuels du réseau, sans photo de profil commune", () => {
    expect(GOOGLE_BUSINESS.visuels.map((v) => v.id)).toEqual([...IDS]);
  });

  it("le descriptif sans lien tient dans 750, sans URL ni téléphone", () => {
    expect(GOOGLE_BUSINESS.champs[0]).toMatchObject({
      longueur: "long-sans-lien",
      max: 750,
      lienPermis: false,
    });
    for (const p of PERSONNES) {
      const d = descriptifDe(p).longSansLien;
      expect(d.length).toBeLessThanOrEqual(750);
      expect(d).not.toMatch(/https?:|www\.|\.com\//);
      expect(d).not.toMatch(/(\d[ .]?){10}/);
    }
  });

  it("le lien de LA personne figure dans l'étape « lien »", () => {
    for (const p of PERSONNES) {
      const k = kitDe(p).reseaux.find((r) => r.cle === "google-business")!;
      const lien = k.etapesAdaptees.find(
        (e) => e.action?.type === "copier" && e.action.longueur === "lien",
      )!;
      expect(lien.texte).toContain(p.urlCourte);
      expect(GOOGLE_BUSINESS.champLien).toBe("Site Web");
    }
  });

  it("n'autorise la fiche que si la personne exerce vraiment, et la variante Google n'est pas promotionnelle", () => {
    expect(GOOGLE_BUSINESS.avertissements.join(" ")).toMatch(/exercez cette activité vous-même/);
    expect(GOOGLE_BUSINESS.etapes[1]!.texte).toMatch(/seulement si c'est vrai/);
    for (const p of PERSONNES) {
      const d = descriptifDe(p).longSansLien;
      expect(d).not.toMatch(/gratuit|sans engagement|devis/i);
    }
  });

  it("dit de ne pas ajouter « Axion-IA.com » au nom de la fiche", () => {
    expect(GOOGLE_BUSINESS.avertissements.join(" ")).toMatch(/n'y ajoutez pas « Axion-IA\.com »/);
  });

  it("étapes numérotées, sans obligation, vocabulaire publié", () => {
    expect(GOOGLE_BUSINESS.etapes.map((e) => e.numero)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(GOOGLE_BUSINESS.avertissements[0]).toMatch(/^Facultatif/);
    for (const e of GOOGLE_BUSINESS.etapes) {
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(e.texte.length).toBeLessThanOrEqual(220);
    }
    const tout = [
      GOOGLE_BUSINESS.pourquoi,
      ...GOOGLE_BUSINESS.avertissements,
      ...GOOGLE_BUSINESS.etapes.flatMap((e) => [e.titre, e.texte]),
    ].join(" ");
    expect(garderVocabulaire(tout)).toEqual([]);
    expect(tout).not.toMatch(/obligatoire|vous devez/i);
  });
});

describe("Google Business · couleurs de la famille", () => {
  const familles = {
    "camille-lyon": { famille: ["#8c1d5e", "#e5a419"], autre: "#1c5b38" },
    "julien-rhone": { famille: ["#1c5b38", "#bcc93c"], autre: "#8c1d5e" },
  } as const;

  it.each(["gbp-logo", "gbp-couverture", "gbp-photo"])(
    "%s : les 2 couleurs de la famille, sans celles de l'autre",
    async (id) => {
      for (const p of PERSONNES) {
        const f = await rendreVisuel(p, "google-business", id);
        const { data } = await sharp(f!.octets)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const compte = (hex: string) => {
          const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
          let n = 0;
          for (let i = 0; i < data.length; i += 3)
            if (
              Math.abs(data[i]! - r!) <= 4 &&
              Math.abs(data[i + 1]! - g!) <= 4 &&
              Math.abs(data[i + 2]! - b!) <= 4
            )
              n++;
          return n;
        };
        const e = familles[p.slug as keyof typeof familles];
        for (const c of e.famille) expect(compte(c), `${p.nom} ${id} ${c}`).toBeGreaterThan(500);
        expect(compte(e.autre)).toBe(0);
      }
    },
  );
});
