// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({ teamMember: { findUnique: vi.fn() } }));
const resoudre = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: resoudre }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j
      ? `data:image/png;base64,${readFileSync(join(__dirname, "__fixtures__", "photo-fictive.png")).toString("base64")}`
      : null,
}));

import { RESEAUX, kitDe, reseauDe } from "../catalogue-reseaux";
import { lirePersonneKit } from "../personne";
import { construireArbre, rendreVisuel, viderCacheRendu } from "../rendu/rendu";
import { logoOfficiel } from "../rendu/logo";
import { ajusterTaille, couperAuMot } from "../rendu/briques";
import { CLES_RESEAUX, type Rect, type SpecVisuel } from "../types";
import { PHOTOS_PROFIL, RAYON_UTILE_PROFIL, VISUELS_PAR_RESEAU, specVisuel } from "../zones";
import { CAMILLE, JULIEN, PERSONNES } from "./__fixtures__/personnes";

// Rendu satori + sharp : lent sous couverture en CI (faux rouges à 5 s) ; délai large pour tout le fichier.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const TOUS: SpecVisuel[] = [...PHOTOS_PROFIL, ...Object.values(VISUELS_PAR_RESEAU).flat()];
const dedans = (a: Rect, b: Rect) =>
  a.x >= b.x && a.y >= b.y && a.x + a.l <= b.x + b.l && a.y + a.h <= b.y + b.h;
const chevauche = (a: Rect, b: Rect) =>
  a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;

describe("catalogue", () => {
  it("l'ordre est celui de Will, 5 réseaux, ordre 1 à 5", () => {
    expect(CLES_RESEAUX).toEqual([
      "facebook",
      "instagram",
      "linkedin",
      "tiktok",
      "google-business",
    ]);
    expect(RESEAUX.map((r) => r.cle)).toEqual([...CLES_RESEAUX]);
    expect(RESEAUX.map((r) => r.ordre)).toEqual([1, 2, 3, 4, 5]);
    expect(reseauDe("facebook")?.nom).toBe("Facebook");
    expect(reseauDe("myspace")).toBeNull();
  });

  it("kitDe : descriptif et parcours rendus pour la personne, sans exception", () => {
    for (const p of PERSONNES) {
      const k = kitDe(p);
      expect(k.reseaux).toHaveLength(5);
      expect(k.descriptif.long).toContain(p.url);
    }
  });
});

describe("zones", () => {
  it.each(TOUS.map((s) => [s.id + " " + s.gabarit, s] as const))(
    "%s : zone utile cohérente",
    (_n, s) => {
      const fichier: Rect = { x: 0, y: 0, l: s.largeur, h: s.hauteur };
      expect(dedans(s.zoneUtile, fichier)).toBe(true);
      expect(s.recadrages.length).toBeGreaterThan(0);
      for (const r of s.recadrages) {
        expect(dedans(r.visible, fichier)).toBe(true);
        expect(dedans(s.zoneUtile, r.visible)).toBe(true);
        for (const m of r.masquees)
          expect(chevauche(s.zoneUtile, m), `masque ${JSON.stringify(m)}`).toBe(false);
      }
      expect(s.nomFichier("Camille")).toMatch(/^axion-ia-com-[a-z0-9-]+\.png$/);
      expect(s.octetsMax).toBeLessThanOrEqual(8 * 1024 * 1024);
    },
  );

  it("identifiants uniques par réseau, photo de profil sous chaque réseau sauf Google", () => {
    for (const c of CLES_RESEAUX) {
      const ids = [...(c === "google-business" ? [] : PHOTOS_PROFIL), ...VISUELS_PAR_RESEAU[c]].map(
        (s) => s.id,
      );
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(specVisuel(c, id)?.id).toBe(id);
    }
    expect(specVisuel("google-business", "photo-profil-logo")).toBeNull();
    expect(specVisuel("facebook", "inconnu")).toBeNull();
  });

  it("nom de fichier sans accent", () => {
    expect(specVisuel("facebook", "banniere-telephone")!.nomFichier("Éloïse Çà")).toBe(
      "axion-ia-com-facebook-banniere-telephone-eloise-ca.png",
    );
  });

  it("nom de fichier : prénom seul, ni ville ni département", async () => {
    for (const p of PERSONNES) {
      for (const format of ["png", "svg"] as const) {
        const f = await rendreVisuel(p, "facebook", "photo-profil-logo", { format });
        expect(f).not.toBeNull();
        const nom = f!.nomFichier;
        expect(nom).toBe(`axion-ia-com-photo-profil-logo-${p.nom.toLowerCase()}.${format}`);
        for (const lieu of [p.lieuCourt, p.slug.slice(p.nom.length + 1)]) {
          if (!lieu) continue;
          expect(nom.toLowerCase()).not.toContain(lieu.toLowerCase());
        }
      }
    }
  });
});

describe("logo officiel", () => {
  it("décode en octets identiques au fichier du dépôt", async () => {
    const fichier = readFileSync(
      join(process.cwd(), "public/images/axion-ia-logo-vectoriel-couleur.svg"),
    );
    const url = await logoOfficiel();
    const octets = Buffer.from(url.replace("data:image/svg+xml;base64,", ""), "base64");
    expect(createHash("sha256").update(octets).digest("hex")).toBe(
      createHash("sha256").update(fichier).digest("hex"),
    );
  });
});

describe("ajusterTaille / couperAuMot", () => {
  it("réduit de 2 en 2 puis plafonne au minimum", () => {
    expect(ajusterTaille("Léa", 800, 100, 60, "manrope-800")).toBe(100);
    const t = ajusterTaille("Marie-Bérénice-Alexandrine", 400, 100, 60, "manrope-800");
    expect(t).toBeLessThan(100);
    expect(t % 2).toBe(0);
    expect(ajusterTaille("x".repeat(200), 100, 100, 60, "manrope-800")).toBe(60);
  });
  it("coupe au dernier mot entier avec « … »", () => {
    const c = couperAuMot(
      "Conseillère en transformation numérique des PME",
      400,
      36,
      "manrope-500",
    );
    expect(c.endsWith("…")).toBe(true);
    expect(c.startsWith("Conseillère")).toBe(true);
    expect(couperAuMot("Court", 400, 36, "manrope-500")).toBe("Court");
  });
});

describe("lirePersonneKit", () => {
  beforeEach(() => {
    prisma.teamMember.findUnique.mockReset();
    resoudre.mockReset();
  });

  it("jamais d'exception : indisponible", async () => {
    prisma.teamMember.findUnique.mockRejectedValue(new Error("base"));
    expect(await lirePersonneKit("d")).toEqual({ etat: "indisponible" });
  });
  it("aucune page liée : page-hors-ligne", async () => {
    prisma.teamMember.findUnique.mockResolvedValue(null);
    expect(await lirePersonneKit("d")).toEqual({ etat: "page-hors-ligne" });
  });
  it("page non publiée : page-hors-ligne", async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "camille-lyon" });
    resoudre.mockResolvedValue(null);
    expect(await lirePersonneKit("d")).toEqual({ etat: "page-hors-ligne" });
  });
  it("le dirigeant principal n'a pas de kit", async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "williams" });
    expect(await lirePersonneKit("d")).toEqual({ etat: "page-hors-ligne" });
    expect(resoudre).not.toHaveBeenCalled();
  });

  const JETON = "1a2b3c4d" + "5".repeat(24);
  const membre = (reponse: unknown) => ({
    slug: "camille-lyon",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: "Collaboratrice Axion-IA.com",
    headline: null,
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: reponse,
    questionnaireVersion: null,
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: 45.76,
    longitude: 4.84,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "Camille",
    photoConsentAt: new Date("2026-11-01T10:00:00Z"),
    linkedinConsentAt: null,
    publishedAt: new Date("2026-11-01T10:00:00Z"),
    updatedAt: new Date("2026-11-01T10:00:00Z"),
  });

  it("femme / homme non renseigné : sans-accord", async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "camille-lyon" });
    resoudre.mockResolvedValue({ type: "membre", membre: membre({}) });
    expect(await lirePersonneKit("d")).toEqual({ etat: "sans-accord" });
  });

  it("page en ligne : pret, prénom seul, palette, lien de SA page", async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "camille-lyon" });
    resoudre.mockResolvedValue({
      type: "membre",
      membre: membre({ commun: { presenteeComme: "collaboratrice" } }),
    });
    const r = await lirePersonneKit("d");
    expect(r.etat).toBe("pret");
    if (r.etat !== "pret") return;
    expect(r.personne.nom).toBe("Camille");
    expect(r.personne.accord).toBe("f");
    expect(r.personne.palette).toBe("collaboratrice");
    expect(r.personne.lieu).toBe("à Lyon");
    expect(r.personne.lieuCourt).toBe("Lyon");
    expect(r.personne.url).toMatch(/\/fr\/equipe\/camille-lyon$/);
    expect(r.personne.urlCourte).toBe(r.personne.url.replace(/^https?:\/\//, ""));
    expect(r.personne.jetonPhoto).toBe(JETON);
  });
});

// ── Rendu : le socle rend le gabarit « photo de profil » pour les 2 fixtures ──────────────────
describe("rendu", () => {
  beforeEach(() => viderCacheRendu());

  it.each(PERSONNES.flatMap((p) => PHOTOS_PROFIL.map((s) => [p.nom, s.id, p] as const)))(
    "%s · %s : PNG 1080 × 1080",
    async (_n, id, p) => {
      const f = await rendreVisuel(p, "facebook", id);
      expect(f).not.toBeNull();
      const meta = await sharp(f!.octets).metadata();
      expect([meta.width, meta.height, meta.format]).toEqual([1080, 1080, "png"]);
      expect(f!.nomFichier).toBe(`axion-ia-com-${id}-${p.nom.toLowerCase()}.png`);
      expect(f!.octets.length).toBeLessThanOrEqual(5 * 1024 * 1024);
    },
  );

  it("cache : même fichier au second appel", async () => {
    const a = await rendreVisuel(CAMILLE, "facebook", "photo-profil-logo");
    expect(await rendreVisuel(CAMILLE, "facebook", "photo-profil-logo")).toBe(a);
  });

  it("sortie SVG", async () => {
    const f = await rendreVisuel(CAMILLE, "linkedin", "photo-profil-texte", { format: "svg" });
    expect(f?.type).toBe("image/svg+xml");
    expect(f?.octets.toString()).toMatch(/^<svg/);
  });

  it("inconnu, gabarit non écrit ou photo absente : null", async () => {
    expect(await rendreVisuel(CAMILLE, "facebook", "inconnu")).toBeNull();
    expect(await rendreVisuel(CAMILLE, "facebook", "banniere-telephone")).toBeNull(); // gabarit à écrire (DEV 1)
    expect(
      await rendreVisuel({ ...CAMILLE, jetonPhoto: null }, "facebook", "photo-profil-logo"),
    ).toBeNull();
  });

  it("l'arbre porte UN conteneur data-zone=utile aux coordonnées exactes de la zone utile", async () => {
    for (const s of PHOTOS_PROFIL) {
      const arbre = await construireArbre(CAMILLE, s);
      const trouves: { style: Record<string, number> }[] = [];
      const parcourir = (n: unknown): void => {
        if (!n || typeof n !== "object") return;
        if (Array.isArray(n)) return n.forEach(parcourir);
        const el = n as {
          props?: { "data-zone"?: string; style?: Record<string, number>; children?: unknown };
        };
        if (el.props?.["data-zone"] === "utile") trouves.push({ style: el.props.style! });
        parcourir(el.props?.children);
      };
      parcourir(arbre);
      expect(trouves).toHaveLength(1);
      const st = trouves[0]!.style;
      expect([st.left, st.top, st.width, st.height]).toEqual([
        s.zoneUtile.x,
        s.zoneUtile.y,
        s.zoneUtile.l,
        s.zoneUtile.h,
      ]);
    }
  });

  // § 9.3 : en mode contrôle, aucun pixel non blanc hors de la zone utile (tolérance 2 px).
  it.each(PHOTOS_PROFIL.map((s) => [s.id, s] as const))(
    "mode contrôle %s : tout est dans la zone utile et le cercle de rayon 500",
    async (_n, s) => {
      for (const p of PERSONNES) {
        const f = await rendreVisuel(p, "instagram", s.id, { controle: true });
        const { data, info } = await sharp(f!.octets)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const z = s.zoneUtile;
        let marques = 0;
        for (let y = 0; y < info.height; y++) {
          for (let x = 0; x < info.width; x++) {
            const i = (y * info.width + x) * 3;
            if (data[i]! < 250 || data[i + 1]! < 250 || data[i + 2]! < 250) {
              marques++;
              expect(
                x >= z.x - 2 && x <= z.x + z.l + 2 && y >= z.y - 2 && y <= z.y + z.h + 2,
                `pixel ${x},${y}`,
              ).toBe(true);
              expect(Math.hypot(x - 540, y - 540)).toBeLessThanOrEqual(RAYON_UTILE_PROFIL + 2);
            }
          }
        }
        expect(marques).toBeGreaterThan(500); // le repère est bien là
      }
    },
  );

  it("couleurs : DOUBLE anneau aux 2 couleurs de la famille (prune + or / vert + anis), aucun bleu", async () => {
    const attendu = {
      [CAMILLE.slug]: { base: [0x8c, 0x1d, 0x5e], second: [0xe5, 0xa4, 0x19] },
      [JULIEN.slug]: { base: [0x1c, 0x5b, 0x38], second: [0xbc, 0xc9, 0x3c] },
    } as const;
    for (const p of PERSONNES) {
      for (const id of ["photo-profil-logo", "photo-profil-texte"]) {
        const f = await rendreVisuel(p, "facebook", id);
        const { data, info } = await sharp(f!.octets)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const px = (x: number, y: number) =>
          [0, 1, 2].map((k) => data[(y * info.width + x) * 3 + k]!);
        // anneau extérieur (rayon 528) puis intérieur (rayon 508), à gauche du cercle
        const e = px(540 - 528, 540);
        attendu[p.slug]!.base.forEach((v, k) => expect(Math.abs(e[k]! - v)).toBeLessThanOrEqual(3));
        const i = px(540 - 508, 540);
        attendu[p.slug]!.second.forEach((v, k) =>
          expect(Math.abs(i[k]! - v)).toBeLessThanOrEqual(3),
        );
        // aucun bleu franc dans tout le visuel
        let bleus = 0;
        for (let o = 0; o < data.length; o += 3 * 7) {
          if (data[o + 2]! > data[o]! + 60 && data[o + 2]! > data[o + 1]! + 60) bleus++;
        }
        expect(bleus, `${p.nom} ${id} : pixels bleus`).toBe(0);
      }
    }
  }, 30_000);

  it("SVG de la photo de profil : les 2 couleurs de la famille y sont (elle : prune + or, lui : vert + anis)", async () => {
    const familles = {
      [CAMILLE.slug]: ["#8c1d5e", "#e5a419"],
      [JULIEN.slug]: ["#1c5b38", "#bcc93c"],
    } as const;
    for (const p of PERSONNES) {
      for (const id of ["photo-profil-logo", "photo-profil-texte"]) {
        const f = await rendreVisuel(p, "linkedin", id, { format: "svg" });
        const svg = f!.octets.toString().toLowerCase();
        for (const couleur of familles[p.slug]!) expect(svg, `${p.nom} ${id}`).toContain(couleur);
        // l'autre famille n'y est pas : deux personnes, deux jeux de couleurs distincts
        const autre = familles[p.slug === CAMILLE.slug ? JULIEN.slug : CAMILLE.slug]!;
        for (const couleur of autre) expect(svg).not.toContain(couleur);
      }
    }
  });

  it("couleurs : pastille du logo officiel #F03000 présente", async () => {
    for (const p of PERSONNES) {
      const f = await rendreVisuel(p, "facebook", "photo-profil-logo");
      const { data, info } = await sharp(f!.octets)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const px = (x: number, y: number) =>
        [0, 1, 2].map((k) => data[(y * info.width + x) * 3 + k]!);
      // pastille du logo : #F03000 quelque part dans la zone du logo
      let pastille = false;
      for (let y = 800; y < 960 && !pastille; y++)
        for (let x = 340; x < 740; x++) {
          const [r, g, b] = px(x, y);
          if (Math.abs(r! - 0xf0) <= 3 && Math.abs(g! - 0x30) <= 3 && b! <= 3) {
            pastille = true;
            break;
          }
        }
      expect(pastille, "pastille #F03000 du logo officiel").toBe(true);
    }
  });
});
