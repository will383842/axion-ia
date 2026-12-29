import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { formulesInterdites } from "../../challenge-textes-interdits";
import { outilsUnifiesActifs } from "../interrupteur-outils-communication";
import { textesGuide } from "../outils-guide";
import { avecCouleurs, lireCouleurs } from "../reseaux/couleurs";
import { CLES_VISUELS_OUTILS, rendreVisuelOutil } from "../reseaux/outils-visuels";

afterEach(() => vi.unstubAllEnvs());

describe("interrupteur du seul moteur", () => {
  it("éteint par défaut ; « true » exact ; sans le kit réseaux, éteint", () => {
    expect(outilsUnifiesActifs()).toBe(false);
    vi.stubEnv("APPORTEUR_OUTILS_COMMUNICATION_ENABLED", "true");
    vi.stubEnv("APPORTEUR_KIT_RESEAUX_ENABLED", "");
    expect(outilsUnifiesActifs()).toBe(false);
    vi.stubEnv("APPORTEUR_KIT_RESEAUX_ENABLED", "true");
    expect(outilsUnifiesActifs()).toBe(true);
  });
});

describe("couleurs au choix", () => {
  it("une valeur inconnue ne change rien ; le choix ne touche que les couleurs", () => {
    expect(lireCouleurs("noir")).toBeNull();
    const p = { nom: "Camille", palette: "collaboratrice" } as never;
    expect(avecCouleurs(p, null)).toBe(p);
    expect(avecCouleurs(p, "vert")).toMatchObject({
      palette: "collaboratrice",
      couleurs: "collaborateur",
    });
  });
});

describe("textes du guide", () => {
  it("aucun mot interdit, aucun prix, aucun chiffre de gain", () => {
    for (const t of textesGuide()) {
      expect(formulesInterdites(t), t).toEqual([]);
      expect(t).not.toMatch(
        /Diagnostic IA|patron|temps perdu|heures perdues|interlocuteur unique|abonnement|3 à 5|€|\d+ ?%|Axion-IA(?!\.com)|garanti/i,
      );
    }
  });
});

describe("visuels dessinés par le moteur du kit", () => {
  it("chaque identifiant rend un PNG à sa taille ; l'inconnu rend null", async () => {
    expect(await rendreVisuelOutil("inconnu", null)).toBeNull();
    const tailles: Record<string, number[]> = { story: [1080, 1920], logo: [1024, 434] };
    for (const cle of CLES_VISUELS_OUTILS) {
      const image = (await rendreVisuelOutil(cle, null))!;
      const m = await sharp(image.octets).metadata();
      expect([m.width, m.height], cle).toEqual(tailles[cle] ?? [1080, 1080]);
      if (process.env["DOSSIER_IMAGES"])
        writeFileSync(`${process.env["DOSSIER_IMAGES"]}/${cle}.png`, image.octets);
    }
    const apercu = (await rendreVisuelOutil("general", "vert", true))!;
    expect(apercu.type).toBe("image/webp");
  }, 60_000);
});
