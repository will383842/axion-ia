// « Mon kit réseaux » : les textes respectent les règles fermes, et les images se fabriquent à la bonne taille,
// à la palette de la personne, avec le logo officiel recopié tel quel.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PALETTES_CARTE } from "../../carte-visite-palettes";
import { RESEAUX_KIT } from "../kit-reseaux-donnees";
import { KIT_RESEAUX, descriptifKit, titreKit } from "../kit-reseaux-textes";
import { CLES_RESEAUX, PIECES_KIT, pieceKit } from "../kit-reseaux-types";
import { TAILLES_KIT, initialesDe, rendreKitPng } from "../kit-reseaux-visuels";

const textesPublies = (): string[] => {
  const sortie: string[] = [];
  const parcourir = (v: unknown): void => {
    if (typeof v === "string") sortie.push(v);
    else if (v && typeof v === "object") Object.values(v).forEach(parcourir);
  };
  parcourir(KIT_RESEAUX);
  for (const a of ["m", "f"] as const) sortie.push(descriptifKit(a), titreKit(a));
  sortie.push(KIT_RESEAUX.etape(1));
  return sortie;
};

describe("les textes du kit réseaux", () => {
  it.each(textesPublies())("« %s » respecte le vocabulaire", (t) => {
    expect(t).not.toContain("!");
    expect(t).not.toMatch(
      /apporteur d'affaires|indépendant|Grenoble|générée? par IA|Aucun gain garanti/i,
    );
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("le descriptif s'accorde et reste le même sans nom de personne", () => {
    expect(descriptifKit("f")).toMatch(/^Collaboratrice Axion-IA\.com/);
    expect(descriptifKit("m")).toMatch(/^Collaborateur Axion-IA\.com/);
  });

  it("le prompt de photo promet de ne jamais changer le visage", () => {
    expect(KIT_RESEAUX.prompt).toMatch(/Ne modifie jamais mon visage/);
  });

  it("cinq réseaux, dans l'ordre demandé, sans étape inventée", () => {
    expect(RESEAUX_KIT.map((r) => r.cle)).toEqual([...CLES_RESEAUX]);
    expect(RESEAUX_KIT.map((r) => r.nom)).toEqual([
      "Facebook",
      "Instagram",
      "LinkedIn",
      "TikTok",
      "Google Business",
    ]);
    expect(RESEAUX_KIT.every((r) => r.etapes.length === 0)).toBe(true);
  });

  it("la liste blanche des pièces refuse le reste", () => {
    expect(PIECES_KIT.map(pieceKit)).toEqual([...PIECES_KIT]);
    expect(pieceKit("../etc")).toBeNull();
    expect(pieceKit("")).toBeNull();
  });
});

describe("les images du kit", () => {
  const id = { prenom: "Camille", nom: "Durand" };

  it.each(PIECES_KIT)("%s : PNG à la taille annoncée", async (piece) => {
    const png = await rendreKitPng(piece, id, "neutre", "f");
    const meta = await sharp(png).metadata();
    expect(meta.format).toBe("png");
    expect([meta.width, meta.height]).toEqual([TAILLES_KIT[piece].l, TAILLES_KIT[piece].h]);
  });

  it.each([
    ["collaboratrice", "#2a0d22"],
    ["collaborateur", "#0e2217"],
    ["neutre", "#2a2520"],
  ] as const)("palette %s : fond de la bannière", async (cle, nuit) => {
    expect(PALETTES_CARTE[cle].nuit).toBe(nuit);
    const { data } = await sharp(await rendreKitPng("banniere-mobile", id, cle, "m"))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const hex = `#${[data[0], data[1], data[2]].map((n) => (n ?? 0).toString(16).padStart(2, "0")).join("")}`;
    expect(hex).toBe(nuit);
  });

  it("les deux palettes de personne donnent des images différentes du neutre", async () => {
    const [a, b, c] = await Promise.all(
      (["collaboratrice", "collaborateur", "neutre"] as const).map((k) =>
        rendreKitPng("photo-profil", id, k, "m"),
      ),
    );
    expect(a!.equals(b!)).toBe(false);
    expect(a!.equals(c!)).toBe(false);
  });

  it("initiales : une lettre du prénom, une du nom, en majuscule", () => {
    expect(initialesDe({ prenom: " éloïse", nom: "de la Roche" })).toBe("ÉD");
    expect(initialesDe({ prenom: "", nom: "" })).toBe("");
  });

  it("le logo officiel n'est jamais recoloré : ses chemins sont recopiés tels quels", () => {
    const source = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/supports/kit-reseaux-visuels.ts"),
      "utf8",
    );
    expect(source).toContain("axion-ia-logo-vectoriel-blanc-fond-sombre.svg");
    // Aucun remplacement de couleur sur les chemins du logo.
    expect(source).not.toMatch(/chemins\.replace|fill=.*\$\{.*logo/);
  });
});
