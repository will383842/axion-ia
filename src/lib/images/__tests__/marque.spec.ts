// @vitest-environment node
import { describe, expect, it } from "vitest";

import { altImage } from "..";
import { altsDeArbre, textesDeArbre } from "../contraste";
import { TOUTES_LES_FIXTURES } from "../fixtures";
import { REGEX_MARQUE_SEULE, ROLES } from "../regles";
import { NOM_MARQUE } from "../charte";

import { arbresDeToutes } from "./aide";

describe("« Axion-IA.com », jamais « Axion-IA » seul (charte § 0)", () => {
  it("le nom écrit en dur porte .com", () => {
    expect(NOM_MARQUE).toBe("Axion-IA.com");
  });

  it("aucun texte, aucun alt de aucune fixture ne contient « Axion-IA » seul", async () => {
    for (const r of await arbresDeToutes()) {
      for (const t of [...textesDeArbre(r.arbre), ...altsDeArbre(r.arbre), r.alt]) {
        expect(REGEX_MARQUE_SEULE.test(t), `${r.role}/${r.nom} : « ${t} »`).toBe(false);
      }
    }
  });

  it("altImage() écrit la marque en entier, y compris pour des données invalides", () => {
    for (const f of TOUTES_LES_FIXTURES) {
      const alt = altImage(f.role, f.donnees as never);
      expect(alt, `${f.role}/${f.nom}`).toMatch(/Axion-IA\.com/);
      expect(REGEX_MARQUE_SEULE.test(alt)).toBe(false);
    }
    for (const role of ROLES)
      expect(altImage(role, { titre: 123 } as never)).toMatch(/Axion-IA\.com/);
  });

  it("la regex attrape les variantes fautives", () => {
    for (const mauvais of [
      "Axion-IA",
      "Axion IA",
      "AxionIA",
      "axion-ia",
      "Axion‑IA",
      "Axion-IA, start-up",
    ]) {
      expect(REGEX_MARQUE_SEULE.test(mauvais), mauvais).toBe(true);
    }
    expect(REGEX_MARQUE_SEULE.test("Axion-IA.com")).toBe(false);
  });
});

describe("aucune photo de collaborateur dans le dépôt public", () => {
  it("le schéma collaborateur n'a pas de champ photo (silhouette seule)", async () => {
    const { SCHEMAS } = await import("../regles");
    const lu = SCHEMAS.collaborateur.parse({
      prenom: "Camille",
      photo: { type: "photo", src: "/images/x.jpg" },
    });
    expect(lu).not.toHaveProperty("photo");
  });
});
