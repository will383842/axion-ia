// @vitest-environment node
// Décision de Will (17/12/2026) : le logo de marque est UNIQUEMENT l'un des deux logos RECTANGLES
// officiels. Le logo rond `public/logo-axion-ia.png` ne doit plus apparaître dans le JSON-LD
// (Organization.logo, @id #logo, publisher, offres d'emploi, image-bank) ni sur les cartes, e-mails
// et PDF. Seule exception connue : l'incrustation sur la variante « avec logo » des photos.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { BRAND_LOGO, LOGOS_RECTANGLES, buildBrandLogoImageObject } from "@/lib/seo";

const RACINE = process.cwd();
const ROND = /logo-axion-ia\.png/;

function dimensionsPng(chemin: string): { l: number; h: number } {
  const o = readFileSync(chemin);
  return { l: o.readUInt32BE(16), h: o.readUInt32BE(20) };
}

function sources(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const p = join(dossier, nom);
    if (nom === "__snapshots__" || nom === "__tests__" || nom === "node_modules") continue;
    if (statSync(p).isDirectory()) sources(p, sortie);
    else if (/\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\./.test(nom)) sortie.push(p);
  }
  return sortie;
}

describe("logo rectangle officiel (JSON-LD)", () => {
  it("BRAND_LOGO et #logo ne pointent jamais le logo rond", () => {
    expect(BRAND_LOGO.url).not.toMatch(ROND);
    expect(BRAND_LOGO.path).toMatch(/^\/logo-axion-ia-rectangle-clair/);
    const o = buildBrandLogoImageObject();
    expect(o["@id"]).toMatch(/\/#logo$/);
    expect(o.url).not.toMatch(ROND);
    expect(o.contentUrl).not.toMatch(ROND);
  });

  it("les fichiers publics existent, aux dimensions déclarées", () => {
    for (const v of ["clair", "sombre"] as const) {
      const d = dimensionsPng(join(RACINE, "public", LOGOS_RECTANGLES[v].path));
      expect(d).toEqual({ l: LOGOS_RECTANGLES[v].width, h: LOGOS_RECTANGLES[v].height });
      expect(d.l / d.h).toBeGreaterThan(2.2);
    }
    const marges = dimensionsPng(join(RACINE, "public", BRAND_LOGO.path));
    expect(marges).toEqual({ l: BRAND_LOGO.width, h: BRAND_LOGO.height });
    expect(marges.l).toBe(marges.h); // ratio 1:1 pour le rognage carré de Google
  });

  it("aucun source (hors photo-variantes) ne référence le logo rond", () => {
    const fautifs = sources(join(RACINE, "src"))
      .filter((p) => !p.endsWith(join("server", "equipe", "photo-variantes.ts")))
      .filter((p) => !p.endsWith("seo.ts") && !p.endsWith("image-jsonld-graph.service.ts"))
      .filter((p) => ROND.test(readFileSync(p, "utf8").replace(/\/\/.*$/gm, "")));
    expect(fautifs).toEqual([]);
  });

  it("les commentaires de seo.ts n'utilisent le logo rond que pour l'interdire", () => {
    const code = readFileSync(join(RACINE, "src/lib/seo.ts"), "utf8").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(ROND);
  });

  it("les logos rectangles sont servis en cross-origin (aperçu d'e-mail en iframe sandbox)", () => {
    const conf = readFileSync(join(RACINE, "next.config.ts"), "utf8");
    expect(conf).toMatch(
      /source: "\/logo-axion-ia-rectangle-:variante\.png",\s*headers: \[\{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" \}\]/,
    );
  });

  it("le logo d'e-mail (URL historique /email/…-logo-pill.png) est le rectangle clair officiel", () => {
    // URL gardée : déjà servie en cross-origin en production (aperçu d'e-mail, E2E) et dans les
    // e-mails déjà envoyés ; seul le contenu change.
    const email = readFileSync(join(RACINE, "public/email/axion-ia-logo-pill.png"));
    const clair = readFileSync(join(RACINE, "public", LOGOS_RECTANGLES.clair.path));
    expect(email.equals(clair)).toBe(true);
  });
});
