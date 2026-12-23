// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));

import { couleursAffiche } from "../../affiche-journee-ia";
import { KIT_RESEAUX } from "../../kit-reseaux-textes";
import { SOCLE, FAMILLES_KIT } from "../rendu/briques";
import { construireArbre, rendreVisuel } from "../rendu/rendu";
import { MENTION_SANS_PAGE } from "../textes/descriptif";
import type { CleReseau, PersonneKit, Rect, SpecVisuel } from "../types";
import { specVisuel } from "../zones";
import { boitesDe, type Boite } from "./__fixtures__/boites";
import { delaiRendu, textesDe } from "./__fixtures__/controles-v41";
import { CAMILLE, JULIEN } from "./__fixtures__/personnes";

delaiRendu();

/** Gaëlle : la personne du constat (Nantes, 16 ans de métier), plus un cas sans page et un cas masculin. */
const GAELLE: PersonneKit = {
  ...CAMILLE,
  nom: "Gaëlle",
  lieu: "à Nantes",
  lieuCourt: "Nantes",
  metier: 16,
  secteurs: ["BTP"],
};
const SANS_PAGE: PersonneKit = { ...GAELLE, sansPage: true, palette: "defaut" };
/** Lieux longs : un département à article (« dans les Alpes-de-Haute-Provence »), une ville à rallonge. Un modèle pour tous : f, m, neutre. */
const LONG_DEP_F: PersonneKit = {
  ...GAELLE,
  nom: "Gaëlle",
  lieu: "dans les Alpes-de-Haute-Provence",
  lieuCourt: "Alpes-de-Haute-Provence",
};
const LONG_VILLE_M: PersonneKit = {
  ...JULIEN,
  lieu: "à Saint-Germain-en-Laye",
  lieuCourt: "Saint-Germain-en-Laye",
};
const LONG_DEP_NEUTRE: PersonneKit = { ...LONG_DEP_F, sansPage: true, palette: "defaut" };
const PERSONNES = [
  GAELLE,
  JULIEN,
  SANS_PAGE,
  LONG_DEP_F,
  LONG_VILLE_M,
  LONG_DEP_NEUTRE,
] as PersonneKit[];

/** Tous les visuels image du kit (hors Google, qui n'a pas de texte de marque personnel). */
const VISUELS: readonly (readonly [CleReseau, string, number, number])[] = [
  ["facebook", "couverture", 1640, 924],
  ["linkedin", "banniere", 1584, 396],
  ["instagram", "publication-epinglee", 1080, 1440],
  ["tiktok", "publication-epinglee", 1080, 1920],
  ["facebook", "photo-profil", 1080, 1080],
  ["facebook", "photo-profil-cachet", 1080, 1080],
  ["instagram", "a-la-une-secteurs", 1080, 1920],
  ["instagram", "a-la-une-contact", 1080, 1920],
  ["google-business", "gbp-couverture", 1024, 576],
];

const INTERDIT = /r[ée]seau(?!x? sociau?x?)|apporteu|ind[ée]pendan|commercial|freelance/i;

describe("kit épuré · vocabulaire", () => {
  it.each(PERSONNES.map((p) => [p.palette + "/" + p.nom, p] as const))(
    "aucun texte généré ne contient réseau / apporteur / indépendant / commercial · %s",
    async (_n, p) => {
      for (const [reseau, id] of VISUELS) {
        const arbre = await construireArbre(p, specVisuel(reseau, id) as SpecVisuel);
        const texte = textesDe(arbre).join(" ");
        expect(texte, `${reseau}/${id}`).not.toMatch(INTERDIT);
        // « Axion-IA.com » toujours entier.
        expect(texte, `${reseau}/${id}`).not.toMatch(/Axion-IA(?!\.com)/);
      }
    },
  );

  it("la mention du kit sans page ne dit pas « réseau »", () => {
    expect(MENTION_SANS_PAGE).not.toMatch(INTERDIT);
    expect(FAMILLES_KIT.defaut.accord).toBe("");
  });

  it("les textes du kit (KIT_RESEAUX) ne disent « réseau » que dans « réseau social »", () => {
    const textes: string[] = [];
    const lire = (v: unknown): void => {
      if (typeof v === "string") textes.push(v);
      else if (typeof v === "function")
        textes.push((v as (...a: never[]) => string)(...([1, 2] as never[])));
      else if (v && typeof v === "object") Object.values(v).forEach(lire);
    };
    const { ...copie } = KIT_RESEAUX;
    lire(copie);
    for (const t of textes) expect(t).not.toMatch(INTERDIT);
  });

  it("sans page : « avec Axion-IA.com », jamais « Gaëlle, Axion-IA.com »", async () => {
    const arbre = await construireArbre(
      SANS_PAGE,
      specVisuel("linkedin", "banniere") as SpecVisuel,
    );
    const texte = textesDe(arbre!).join(" ");
    expect(texte).toMatch(/avec Axion-IA\.com/);
    expect(MENTION_SANS_PAGE).toBe("Avec Axion-IA.com");
  });

  it("les libellés et usages des visuels ne disent pas « réseau »", () => {
    for (const [reseau, id] of VISUELS) {
      const s = specVisuel(reseau, id)!;
      expect(`${s.libelle} ${s.usage}`).not.toMatch(INTERDIT);
    }
  });
});

describe("kit épuré · dimensions inchangées", () => {
  it.each(VISUELS.map((v) => [`${v[0]}/${v[1]}`, ...v] as const))(
    "%s",
    async (_n, reseau, id, l, h) => {
      const spec = specVisuel(reseau, id)!;
      expect([spec.largeur, spec.hauteur]).toEqual([l, h]);
      const f = await rendreVisuel(GAELLE, reseau, id);
      const m = await sharp(f!.octets).metadata();
      expect([m.width, m.height]).toEqual([l, h]);
    },
    60_000,
  );
});

// ── Zones sûres ───────────────────────────────────────────────────────────────────────────────
type Bornes = { x0: number; x1: number; y0: number; y1: number };
const bornes = (b: Bornes) => b;
/** Une boîte tournée de −2° (l'étiquette) déborde de `l/2 · sin 2°` en haut et en bas. */
const marge = (b: Boite, tournee: boolean) =>
  tournee ? (b.l / 2) * Math.sin((2 * Math.PI) / 180) : 0;
const dans = (b: Boite | undefined, z: Bornes, nom: string, tournee = false) => {
  expect(b, `${nom} : présent`).toBeDefined();
  const m = marge(b!, tournee);
  expect(b!.x, `${nom} : bord gauche`).toBeGreaterThanOrEqual(z.x0);
  expect(b!.x + b!.l, `${nom} : bord droit`).toBeLessThanOrEqual(z.x1);
  expect(b!.y - m, `${nom} : haut`).toBeGreaterThanOrEqual(z.y0);
  expect(b!.y + b!.h + m, `${nom} : bas`).toBeLessThanOrEqual(z.y1);
};
const touche = (b: Boite, r: Rect) =>
  b.x < r.x + r.l && b.x + b.l > r.x && b.y < r.y + r.h && b.y + b.h > r.y;

const contenu = (b: Awaited<ReturnType<typeof boitesDe>>) =>
  (["prenom", "etiquette", "logo", "photo"] as const).map((k) => [k, b[k]] as const);

const BORNES: Record<string, Bornes> = {
  // Bande 16–84 % de la hauteur (924) et 70 % centraux de la largeur (1640).
  facebook: bornes({ x0: 0.15 * 1640, x1: 0.85 * 1640, y0: 0.16 * 924, y1: 0.84 * 924 }),
  // Rien dans les 28 % de gauche, marge 8 % en haut et en bas.
  linkedin: bornes({ x0: 0.28 * 1584, x1: 1584, y0: 0.08 * 396, y1: 0.92 * 396 }),
  // Cadre 4:5 central (y 45–1395) avec 80 px de marge.
  instagram: bornes({ x0: 80, x1: 1000, y0: 45 + 80, y1: 1395 - 80 }),
  // 13–78 % de la hauteur, 12 % de marge de chaque côté.
  tiktok: bornes({ x0: 0.12 * 1080, x1: 0.88 * 1080, y0: 0.13 * 1920, y1: 0.78 * 1920 }),
};

describe.each(PERSONNES.map((p) => [p.palette + "/" + p.nom, p] as const))(
  "kit épuré · zones sûres · %s",
  (_n, p) => {
    it.each([
      ["facebook", "couverture"],
      ["linkedin", "banniere"],
      ["instagram", "publication-epinglee"],
      ["tiktok", "publication-epinglee"],
    ] as const)("%s : prénom, étiquette, logo, photo dans la zone sûre", async (reseau, id) => {
      const arbre = (await construireArbre(p, specVisuel(reseau, id) as SpecVisuel))!;
      const b = await boitesDe(arbre);
      for (const [k, boite] of contenu(b))
        dans(boite, BORNES[reseau]!, `${reseau}/${k}`, k === "etiquette");
      // Plus de carte de département, de pastille « ans de métier » ni de cachet sur ces visuels.
      expect(b.cachet).toBeUndefined();
    });

    it("Facebook : rien ne touche la photo de profil (ordinateur ET téléphone)", async () => {
      const spec = specVisuel("facebook", "couverture") as SpecVisuel;
      const b = await boitesDe((await construireArbre(p, spec))!);
      for (const r of spec.recadrages)
        for (const m of r.masquees)
          for (const [k, boite] of contenu(b))
            expect(touche(boite!, m), `${k} / ${r.appareil} ${JSON.stringify(m)}`).toBe(false);
    });

    it("LinkedIn : rien dans la photo de profil du téléphone ni de l'ordinateur", async () => {
      const spec = specVisuel("linkedin", "banniere") as SpecVisuel;
      const b = await boitesDe((await construireArbre(p, spec))!);
      for (const r of spec.recadrages)
        for (const m of r.masquees)
          for (const [k, boite] of contenu(b))
            expect(touche(boite!, m), `${k} / ${r.appareil}`).toBe(false);
      // Le téléphone ne garde que x 228–1356 ; on garde 40 px de marge (1316).
      for (const [k, boite] of contenu(b)) {
        expect(boite!.x, k).toBeGreaterThanOrEqual(228);
        expect(boite!.x + boite!.l, k).toBeLessThanOrEqual(1316);
      }
    });

    it("TikTok : rien sous 78 %, rien dans la colonne de droite", async () => {
      const spec = specVisuel("tiktok", "publication-epinglee") as SpecVisuel;
      const b = await boitesDe((await construireArbre(p, spec))!);
      for (const m of spec.recadrages[0]!.masquees)
        for (const [k, boite] of contenu(b)) expect(touche(boite!, m), k).toBe(false);
    });

    // Le lieu d'une personne sans ville est son département (« dans le Rhône ») : l'étiquette passe sur plusieurs lignes ;
    // un lieu qui ne tient pas devient le lieu court (« Rhône », ville seule). Le plancher de 56 px vaut pour tous.
    it("texte principal ≥ 56 px à pleine échelle (prénom et étiquette), lieu = ville ou département", async () => {
      {
        for (const [reseau, id] of [
          ["facebook", "couverture"],
          ["linkedin", "banniere"],
          ["instagram", "publication-epinglee"],
          ["tiktok", "publication-epinglee"],
        ] as const) {
          const b = await boitesDe(
            (await construireArbre(p, specVisuel(reseau, id) as SpecVisuel))!,
          );
          expect(b.prenom!.taille!, `${reseau} prénom`).toBeGreaterThanOrEqual(56);
          expect(b.etiquette!.taille!, `${reseau} étiquette`).toBeGreaterThanOrEqual(56);
        }
      }
    });

    it("photo de profil : le logo ne recouvre pas le visage (tiers bas) et reste dans le carré", async () => {
      for (const id of ["photo-profil", "photo-profil-cachet"]) {
        const b = await boitesDe(
          (await construireArbre(p, specVisuel("facebook", id) as SpecVisuel))!,
        );
        // Le visage est centré dans la photo (y ≈ 150–720 d'un disque de 1080) : le logo commence sous 74 %.
        expect(b.logo!.y, id).toBeGreaterThanOrEqual(0.74 * 1080);
        expect(b.logo!.y + b.logo!.h, id).toBeLessThanOrEqual(1080);
        // Lisible en rond de 110 px : le logo y mesure au moins 50 px de large.
        expect((b.logo!.l * 110) / 1080, id).toBeGreaterThanOrEqual(50);
      }
    });
  },
);

// ── Contraste ≥ 4,5:1 ─────────────────────────────────────────────────────────────────────────
const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const l = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * l[0]! + 0.7152 * l[1]! + 0.0722 * l[2]!;
};
const contraste = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((u, v) => v - u);
  return (x! + 0.05) / (y! + 0.05);
};

describe("kit épuré · couleurs = famille de la personne (charte § 5.1)", () => {
  const ATTENDU = [
    ["f", "collaboratrice", "#8c1d5e", "#e5a419"],
    ["m", "collaborateur", "#1c5b38", "#bcc93c"],
    ["neutre", "defaut", "#b23f16", "#ffb000"],
  ] as const;
  it.each(ATTENDU)("profil %s : %s = %s + %s", (_n, palette, vif, solaire) => {
    expect(FAMILLES_KIT[palette].vif).toBe(vif);
    expect(FAMILLES_KIT[palette].solaire).toBe(solaire);
  });
  it("les bannières lisent la même fonction que l'image de partage et l'affiche", () => {
    for (const [, palette] of ATTENDU) {
      const c = couleursAffiche(palette === "defaut" ? null : palette);
      expect(FAMILLES_KIT[palette].vif).toBe(c.perso);
      expect(FAMILLES_KIT[palette].solaire).toBe(c.clair);
    }
  });
});

describe("kit épuré · contraste", () => {
  it("étiquette : texte sombre sur or / anis ≥ 4,5:1", () => {
    for (const F of Object.values(FAMILLES_KIT))
      expect(contraste(SOCLE.texte, F.solaire)).toBeGreaterThanOrEqual(4.5);
  });
  it("prénom : ivoire sur le fond mocha et sur les lueurs (brique, prune, vert) ≥ 4,5:1", () => {
    for (const fond of [SOCLE.mocha, SOCLE.brique, "#8c1d5e", "#1c5b38"])
      expect(contraste(SOCLE.ivoire, fond), fond).toBeGreaterThanOrEqual(4.5);
  });
});
