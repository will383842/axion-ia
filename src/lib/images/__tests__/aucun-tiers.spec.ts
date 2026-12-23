// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { parcourir } from "../contraste";
import { RACINES_IMAGES_ADMISES, SCHEMAS } from "../regles";

import { arbresDeToutes } from "./aide";

const RACINE = join(process.cwd(), "src", "lib", "images");
function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : sources(chemin);
    return /\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

describe("aucun tiers : ni photo, ni logo, ni couleur hors charte", () => {
  it("les photos des fixtures viennent de la liste blanche, et sont des fichiers de public/", async () => {
    for (const r of await arbresDeToutes()) {
      const v = r.donnees.visuel as { type?: string; src?: string } | undefined;
      if (v?.type === "photo") {
        expect(
          RACINES_IMAGES_ADMISES.some((rac) => v.src!.startsWith(rac)),
          v.src,
        ).toBe(true);
        expect(statSync(join(process.cwd(), "public", v.src!)).isFile()).toBe(true);
      }
    }
  });

  it("le schéma refuse tout ce qui n'est pas de la banque de la marque", () => {
    const base = { titre: "Audit sans jargon" };
    for (const src of [
      "https://images.unsplash.com/photo-1.jpg",
      "http://exemple.fr/a.jpg",
      "//cdn.exemple.fr/a.jpg",
      "/images/logo-client.png",
      "/images/axion-ia-../../.env.png",
      "/etc/passwd",
      "/villes-hero/lyon.jpg",
    ]) {
      expect(
        SCHEMAS.service.safeParse({ ...base, visuel: { type: "photo", src, alt: "Une photo" } })
          .success,
        src,
      ).toBe(false);
    }
    expect(
      SCHEMAS.service.safeParse({
        ...base,
        visuel: {
          type: "photo",
          src: "/images/axion-ia-williams-jullin-reunion-dirigeant.webp",
          alt: "Une réunion",
        },
      }).success,
    ).toBe(true);
  });

  it("dans l'arbre rendu, toute image est une data URI (aucune requête réseau, aucun logo tiers)", async () => {
    for (const r of await arbresDeToutes()) {
      parcourir(r.arbre, (n) => {
        if (n.type === "img")
          expect(String(n.props?.src), `${r.role}/${r.nom}`).toMatch(/^data:image\//);
      });
    }
  });

  it("aucun code hexadécimal hors de charte.ts dans le module (et aucun import d'environnement)", () => {
    for (const fichier of sources(RACINE)) {
      const texte = readFileSync(fichier, "utf8");
      const rel = relative(RACINE, fichier);
      if (rel !== "charte.ts")
        expect(texte.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g), `hex dans ${rel}`).toBeNull();
      const code = texte.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(code, rel).not.toMatch(/from\s+["']@\/(env|lib\/brand|lib\/site-url)/);
      expect(code, rel).not.toMatch(/from\s+["'][./]*\/(env|brand|site-url)["']/);
      expect(code, rel).not.toMatch(/BRAND\.name/);
    }
  });

  it("charte.ts : tous les hex portent le marqueur hex-ok", () => {
    const lignes = readFileSync(join(RACINE, "charte.ts"), "utf8").split("\n");
    // Une valeur écrite sur plusieurs lignes porte son marqueur sur la ligne de sa propriété.
    const nus = lignes.filter(
      (l) =>
        /#[0-9a-fA-F]{6}\b/.test(l) &&
        !l.includes("hex-ok") &&
        !l.startsWith(" *") &&
        !l.trim().startsWith("//"),
    );
    expect(nus).toEqual([]);
  });
});
