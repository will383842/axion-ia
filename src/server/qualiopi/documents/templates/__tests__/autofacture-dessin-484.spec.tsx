// @vitest-environment node

/** REFONTE-484 : ce que le nouveau dessin de l'autofacture doit garder. */
import React from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { collectPdfTextNormalized } from "../../collect-pdf-text";
import { AutofactureHonorairesPdf, type AutofactureData } from "../autofacture-honoraires";
import { CAS_AUTOFACTURE } from "./autofacture-cas.spec-util";

const texte = (d: AutofactureData) =>
  collectPdfTextNormalized(React.createElement(AutofactureHonorairesPdf, { data: d }));
const cas = (nom: string) => CAS_AUTOFACTURE.find(([n]) => n === nom)![1];

describe("autofacture, dessin charte v3", () => {
  it.each(CAS_AUTOFACTURE)(
    "%s : mandat en premier, vendeur avant acheteur, sans slogan",
    (_, d) => {
      const t = texte(d);
      const mandat = t.indexOf("au nom et pour le compte");
      expect(mandat).toBeGreaterThan(-1);
      expect(mandat).toBeLessThan(t.indexOf("Date d'émission"));
      expect(t.indexOf("Fournisseur (vendeur)")).toBeLessThan(t.indexOf("Client (acheteur)"));
      expect(t).not.toContain(SLOGAN_AXION_COURT);
      expect(t).not.toContain("Votre facture");
    },
  );

  it("identifiants obligatoires vides : « Non renseigné » (adresse, SIRET, n° de TVA)", () => {
    expect(texte(cas("identifiant-manquant")).match(/Non renseigné/g)).toHaveLength(3);
  });

  it("avoir : ni échéance ni mentions de retard, renvoi à la facture rectifiée", () => {
    const t = texte(cas("avoir"));
    expect(t).not.toContain("Date d'échéance");
    expect(t).not.toContain("40 €");
    expect(t).toContain("Facture rectifiée : N° AXI-APP-2026-0009");
  });
});
