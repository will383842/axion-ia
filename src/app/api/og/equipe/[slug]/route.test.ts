/**
 * @vitest-environment node
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findFirst: m.findFirst }, siteSetting: { findMany: async () => [] } },
}));

const racine = mkdtempSync(join(tmpdir(), "equipe-og-route-"));
process.env["TEAM_PHOTO_PUBLIC_PATH"] = racine;
const J = "1a2b3c4d" + "e".repeat(24);

import { GET } from "./route";
import { familleDePersonne } from "@/lib/equipe/familles";
import {
  largeurEstimee,
  largeurMax,
  LARGEUR_PASTILLE_MAX,
  LARGEUR_PRENOM_MAX,
  miseEnPagePastille,
  miseEnPagePrenom,
  rolePastille,
} from "./mise-en-page";
import { CADRAGE_FICHE, portraitEnVoute } from "./portrait-voute";
import { readFileSync } from "node:fs";

const lireSource = (f: string) =>
  readFileSync(join(process.cwd(), "src/app/api/og/equipe/[slug]", f), "utf8");
const MOTS_INTERDITS =
  /réseau|apporteur|indépendant|commercial|freelance|salarié|employé|depuis \d{4}/i;

const appel = (slug: string) => GET(new Request("http://x"), { params: Promise.resolve({ slug }) });

const ok = {
  slug: "camille-lyon",
  category: "apporteur",
  firstName: "Camille",
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: null,
  bioMd: "",
  skills: [],
  languages: [],
  categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
  questionnaireVersion: "v2",
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: "lyon",
  afficherVille: true,
  departmentCode: "69",
  locationLabel: "Lyon",
  latitude: null,
  longitude: null,
  showOnMap: true,
  photoKind: "reelle",
  photoUrl256: `/api/equipe/photo/${J}/256`,
  photoUrl1024: `/api/equipe/photo/${J}/1024`,
  photoAlt: null,
  photoConsentAt: new Date(),
  linkedinConsentAt: null,
  publishedAt: new Date(),
  updatedAt: new Date(),
  apporteurReseauId: "app-1",
  photoValideeAt: new Date(),
};

beforeAll(async () => {
  const webp = await sharp({
    create: { width: 640, height: 800, channels: 3, background: { r: 136, g: 153, b: 119 } },
  })
    .webp()
    .toBuffer();
  writeFileSync(join(racine, `${J}-p640.webp`), webp);
});
beforeEach(() => {
  m.findFirst.mockReset();
  delete process.env["DATABASE_URL"];
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

// Rendus PNG réels (next/og + sharp) : 3 à 5 s par cas sur un runner CI chargé, au-delà des 5 s par défaut.
describe("GET /api/og/equipe/[slug]", { timeout: 30_000 }, () => {
  it("fiche publiée : 200, image/png de 1200 × 630, cache court", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    const meta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(1200);
    expect(meta.height).toBe(630);
  });

  it("accord neutre : 200, libellé de pastille de la plaquette", async () => {
    expect(lireSource("route.tsx")).toContain("rolePastille(");
    m.findFirst.mockResolvedValue({
      ...ok,
      categoryAnswers: { commun: { presenteeComme: "neutre" } },
    });
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
  });

  it("logo rectangle officiel (version sombre), jamais le rond ni l'ancien SVG ; aucun mot interdit", () => {
    const source = lireSource("route.tsx");
    expect(source).toContain('chargerLogo("sombre")');
    expect(source).not.toContain("axion-ia-logo-vectoriel");
    expect(source).not.toContain("logo-axion-ia.png");
    expect(source).not.toContain("lireVariantePublique");
    expect(source).not.toMatch(/icone-carre|logo-icon/);
    for (const f of ["route.tsx", "mise-en-page.ts", "portrait-voute.ts"]) {
      expect(lireSource(f).replace(/\/\/.*$/gm, "")).not.toMatch(MOTS_INTERDITS);
    }
  });

  it.each([
    ["court, ville courte, 4:5", "Li", "Lyon", "collaboratrice", 640, 800],
    ["prénom long", "Alexandrine", "Lyon", "collaborateur", 640, 800],
    [
      "prénom composé, ville longue, neutre",
      "Jean-Baptiste",
      "Saint-Germain-en-Laye",
      "neutre",
      640,
      800,
    ],
    ["photo carrée", "Gaëlle", "Nantes", "collaboratrice", 640, 640],
    ["sans ville : département seul", "Camille", null, "collaboratrice", 640, 800],
  ])("cas limite (%s) : 200, PNG 1200 × 630", async (_n, prenom, ville, accord, w, h) => {
    const webp = await sharp({
      create: { width: w, height: h, channels: 3, background: { r: 120, g: 90, b: 70 } },
    })
      .webp()
      .toBuffer();
    writeFileSync(join(racine, `${J}-p640.webp`), webp);
    m.findFirst.mockResolvedValue({
      ...ok,
      firstName: prenom,
      locationLabel: ville,
      afficherVille: ville !== null,
      categoryAnswers: { commun: { presenteeComme: accord } },
    });
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
    const meta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", 1200, 630]);
  });

  it("familles : elle prune/or, lui vert/anis, neutre brique/safran (charte § 5.1)", () => {
    const f = familleDePersonne("f");
    expect([f.g1, f.g2, f.or, f.sou]).toEqual(["#8c1d5e", "#ff5a1f", "#e5a419", "#ff8f6b"]); // hex-ok: image rendue hors Tailwind (OG)
    expect(f.fond).toBe("linear-gradient(135deg,#2a0d22,#8c1d5e 62%,#a3306f)"); // hex-ok: image rendue hors Tailwind (OG)
    expect(f.sol).toBe("radial-gradient(#f2c867,#e5a419 72%)"); // hex-ok: image rendue hors Tailwind (OG)
    expect(f.ar).toEqual(["#ffcfb0", "#fbeccb", "#d97bb0"]); // hex-ok: image rendue hors Tailwind (OG)
    const m = familleDePersonne("m");
    expect([m.g1, m.g2, m.or, m.sou]).toEqual(["#1c5b38", "#bcc93c", "#bcc93c", "#d6df7a"]); // hex-ok: image rendue hors Tailwind (OG)
    expect(m.fond).toBe("linear-gradient(135deg,#0e2217,#1c5b38 62%,#256e46)"); // hex-ok: image rendue hors Tailwind (OG)
    expect(m.sol).toBe("radial-gradient(#d6df7a,#bcc93c 72%)"); // hex-ok: image rendue hors Tailwind (OG)
    expect(m.ar).toEqual(["#d4efb4", "#eef2c4", "#6fbf8c"]); // hex-ok: image rendue hors Tailwind (OG)
    const n = familleDePersonne("n");
    expect([n.g1, n.g2, n.or, n.sou]).toEqual(["#b23f16", "#ffb000", "#ffb000", "#ff5a1f"]); // hex-ok: image rendue hors Tailwind (OG)
    expect(n.fond).toBe("linear-gradient(135deg,#8c3010,#b23f16 60%,#c24a1b)"); // hex-ok: image rendue hors Tailwind (OG)
    expect(n.sol).toBe("radial-gradient(#ffd27a,#ffb000 72%)"); // hex-ok: image rendue hors Tailwind (OG)
    expect(n.ar).toEqual(["#ffcfb0", "#d4efb4", "#b0174a"]); // hex-ok: image rendue hors Tailwind (OG)
  });

  it("une seule table de familles : la route n'écrit aucune couleur de famille", () => {
    const source = lireSource("route.tsx");
    expect(source).toContain("familleDePersonne(");
    expect(source).not.toMatch(/#8c1d5e|#1c5b38|#b23f16|#e5a419|#bcc93c|#ffb000/i); // hex-ok: image rendue hors Tailwind (OG)
  });

  it.each([
    ["f", "Collaboratrice IA"],
    ["m", "Collaborateur IA"],
    ["n", "Collaborateur·rice IA"],
  ] as const)("pastille (%s) : %s, comme la plaquette, sur une seule ligne", (accord, role) => {
    expect(rolePastille(accord)).toBe(role);
    const p = miseEnPagePastille(rolePastille(accord), "à Lyon");
    expect(p.lignes).toEqual([`${role} à Lyon`]);
  });

  it("mots interdits : aucun dans les textes de l'image (rôle, accroche, cachet)", () => {
    const textes = [
      ...(["f", "m", "n"] as const).map((a) => rolePastille(a)),
      "Votre contact IA pour les entreprises",
      "Une équipe partout en France",
    ].join(" ");
    expect(textes).not.toMatch(MOTS_INTERDITS);
    expect(textes).not.toMatch(/Axion-IA(?!\.com)/);
    expect(textes).not.toMatch(/\d/);
    const source = lireSource("route.tsx");
    expect(source).toContain("Votre contact IA pour les entreprises");
    expect(source).toContain("Une équipe partout en France");
  });

  it.each([
    "Li",
    "Camille",
    "Alexandrine",
    "Maximilienne",
    "Jean-Baptiste",
    "Anne-Charlotte-Marie",
  ])("prénom « %s » : tient dans 620 px, virgule comprise, jamais sous 40 px", (nom) => {
    const { lignes, corps } = miseEnPagePrenom(nom);
    expect(corps).toBeGreaterThanOrEqual(40);
    expect(corps).toBeLessThanOrEqual(128);
    const derniere = lignes.length - 1;
    const larg = Math.max(
      ...lignes.map((l, i) => largeurEstimee(i === derniere ? `${l},` : l, corps)),
    );
    expect(larg).toBeLessThanOrEqual(LARGEUR_PRENOM_MAX);
  });

  it("prénom court : 128 px ; 12 lettres : réduit, sur une seule ligne", () => {
    expect(miseEnPagePrenom("Li").corps).toBe(128);
    const long = miseEnPagePrenom("Maximilienne");
    expect(long.lignes).toEqual(["Maximilienne"]);
    expect(long.corps).toBeLessThan(128);
    expect(miseEnPagePrenom("Jean-Baptiste").lignes).toEqual(["Jean-", "Baptiste"]);
  });

  it.each([
    ["Lyon", "f"],
    ["Saint-Jean-de-Luz", "f"],
    ["Saint-Jean-de-Luz", "n"],
    ["Villefranche-sur-Saône", "n"],
    ["Saint-Germain-en-Laye", "m"],
  ] as const)(
    "pastille, ville « %s » (%s) : aucune ligne ne dépasse la pastille",
    (ville, accord) => {
      const p = miseEnPagePastille(rolePastille(accord), `à ${ville}`);
      expect(p.corps).toBeGreaterThanOrEqual(20);
      expect(largeurMax(p.lignes, p.corps)).toBeLessThanOrEqual(LARGEUR_PASTILLE_MAX - 48);
      expect(p.lignes.join(" ")).toBe(`${rolePastille(accord)} à ${ville}`);
    },
  );

  it("cadrage par défaut : celui de la fiche, visage centré en largeur", () => {
    expect(CADRAGE_FICHE).toEqual({ x: 50, y: 20 });
    expect(lireSource("portrait-voute.ts")).toContain("object-position: 50% 20%");
  });

  it("portrait : voûte 680 × 1080 (2×), coins du haut transparents, bas plein ; recadrage au point demandé", async () => {
    // Photo 2 bandes : gauche rouge, droite verte ; le point x=0 montre le rouge, x=100 le vert.
    const bande = (r: number, g: number) =>
      sharp({ create: { width: 400, height: 800, channels: 3, background: { r, g, b: 0 } } })
        .png()
        .toBuffer();
    const photo = await sharp({
      create: { width: 800, height: 800, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .composite([{ input: await bande(0, 255), left: 400, top: 0 }])
      .webp()
      .toBuffer();
    const lire = async (x: number) => {
      const png = await portraitEnVoute(photo, { x, y: 20 });
      const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([680, 1080]);
      const px = (cx: number, cy: number) =>
        Array.from(data.subarray((cy * info.width + cx) * info.channels));
      return { coin: px(2, 2), bas: px(340, 1070), milieu: px(340, 540) };
    };
    const gauche = await lire(0);
    const droite = await lire(100);
    expect(gauche.coin[3]).toBe(0);
    expect(gauche.bas[3]).toBe(255);
    expect(gauche.milieu[0]).toBeGreaterThan(200);
    expect(droite.milieu[1]).toBeGreaterThan(200);
  });

  it("sans photo : silhouette grise neutre dans la voûte, image servie", async () => {
    const png = await portraitEnVoute(null);
    const meta = await sharp(png).metadata();
    expect([meta.width, meta.height]).toEqual([680, 1080]);
    m.findFirst.mockResolvedValue({ ...ok, photoUrl256: null, photoValideeAt: null });
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
  });

  it("poids : photo bruitée ou sans photo, au plus 300 Ko, type annoncé = format réel", async () => {
    const bruit = Buffer.alloc(640 * 800 * 3);
    for (let i = 0; i < bruit.length; i++) bruit[i] = (i * 2654435761) >>> 24;
    const webp = await sharp(bruit, { raw: { width: 640, height: 800, channels: 3 } })
      .webp({ quality: 90 })
      .toBuffer();
    writeFileSync(join(racine, `${J}-p640.webp`), webp);
    m.findFirst.mockResolvedValue(ok);
    const avecPhoto = await appel("camille-lyon");
    m.findFirst.mockResolvedValue({ ...ok, photoUrl256: null, photoValideeAt: null });
    const sansPhoto = await appel("camille-lyon");
    for (const r of [avecPhoto, sansPhoto]) {
      const buf = Buffer.from(await r.arrayBuffer());
      expect(buf.length).toBeLessThanOrEqual(300 * 1024);
      const meta = await sharp(buf).metadata();
      expect([meta.width, meta.height]).toEqual([1200, 630]);
      expect(r.headers.get("content-type")).toBe(`image/${meta.format}`);
      expect(r.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    }
    // Deux rendus PNG 1200 × 630 + un encodage sharp : le cas le plus lent du fichier.
  }, 60_000);

  it("gabarit : logo 112 px, cachet 156 px, aucune arche, aucun nombre", () => {
    const source = lireSource("route.tsx");
    expect(source).toContain("HAUTEUR_LOGO = 112");
    expect(source).toContain("width: 156");
    expect(source).not.toMatch(/l: (100|90|80), h: (300|150|110)/);
    expect(source).not.toContain("SEUIL_NOMBRE_AFFICHE");
  });

  it("la base est relue à chaque appel (pas de force-static)", async () => {
    m.findFirst.mockResolvedValue(ok);
    await appel("camille-lyon");
    await appel("camille-lyon");
    expect(m.findFirst).toHaveBeenCalledTimes(2);
    const source = (await import("node:fs")).readFileSync(
      join(process.cwd(), "src/app/api/og/equipe/[slug]/route.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/dynamic\s*=\s*"force-static"/);
    expect(source).toMatch(/dynamic\s*=\s*"force-dynamic"/);
  }, 20_000); // deux rendus d’image : dépasse 5 s quand la CI est chargée

  it("fiche retirée ou inconnue : 404 no-store", async () => {
    m.findFirst.mockResolvedValue(null);
    const r = await appel("camille-lyon");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("base du build (stub) : 404 sans appeler la base", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await appel("camille-lyon");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(m.findFirst).not.toHaveBeenCalled();
  });

  it("photo non validée : l'image reste servie, sans la photo", async () => {
    m.findFirst.mockResolvedValue({ ...ok, photoValideeAt: null });
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
  });

  it("le slug de Williams n'est jamais servi par cette route", async () => {
    m.findFirst.mockResolvedValue({ ...ok, slug: "williams" });
    const r = await appel("williams");
    expect(r.status).toBe(404);
  });
});
