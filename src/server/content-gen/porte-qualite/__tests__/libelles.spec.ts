import { describe, expect, it } from "vitest";
import { CRITERES } from "../registre";
import {
  LIBELLES_CRITERES,
  libelleRetenuePorte,
  lireCodePorte,
  motifRetenuePorte,
} from "../libelles";

describe("libellés de la porte", () => {
  it("couvrent tous les critères du registre", () => {
    for (const c of CRITERES) expect(LIBELLES_CRITERES[c.id], c.id).toBeTruthy();
  });

  it("lit le code du worker", () => {
    expect(lireCodePorte("porte_a_corriger:B07,B11,B11c")).toEqual({
      ids: ["B07", "B11", "B11c"],
      origine: "publication",
      code: "porte_a_corriger:B07,B11,B11c",
    });
    expect(lireCodePorte("porte_bloque:B01")?.origine).toBe("publication");
  });

  it("lit le code de la génération", () => {
    expect(lireCodePorte("porte_controle_generation:B07")).toEqual({
      ids: ["B07"],
      origine: "generation",
      code: "porte_controle_generation:B07",
    });
  });

  it("traite les autres codes porte_ comme « autre »", () => {
    expect(lireCodePorte("porte_faits_non_verifies")).toEqual({
      ids: [],
      origine: "autre",
      code: "porte_faits_non_verifies",
    });
  });

  it("ignore ce qui n'est pas un code de porte", () => {
    expect(lireCodePorte("plan365_auto_x")).toBeNull();
    expect(lireCodePorte(null)).toBeNull();
    expect(lireCodePorte(undefined)).toBeNull();
    expect(libelleRetenuePorte(null)).toBeNull();
    expect(libelleRetenuePorte("plan365_auto_x")).toBeNull();
  });

  it("libelle retenue", () => {
    expect(libelleRetenuePorte("porte_a_corriger:B07,B11,B11c")).toBe(
      "Retenu par la porte qualité : B07 (apport original), B11 (complétude de la page), B11c (réponse sous le H1)",
    );
    expect(libelleRetenuePorte("porte_a_corriger:B99")).toBe("Retenu par la porte qualité : B99");
    expect(libelleRetenuePorte("porte_faits_non_verifies")).toBe(
      "Retenu par la porte qualité (motif : faits non verifies)",
    );
  });
});

describe("motifRetenuePorte (C49)", () => {
  it("rend le motif de la porte, lisible, sans consigne « publier quand même »", () => {
    const m = motifRetenuePorte(
      "[note]\nRetenu par la porte qualité : B11 : Le titre de la page (metaTitle) fait 53 caractères",
    );
    expect(m).toBe(
      "Retenue par la porte qualité : B11 : Le titre de la page (metaTitle) fait 53 caractères",
    );
    expect(m).not.toMatch(/quand même/i);
  });
  it("null si la porte n'a rien retenu", () => {
    expect(motifRetenuePorte(null)).toBeNull();
    expect(motifRetenuePorte("Rejet rapide via liste")).toBeNull();
  });
});
