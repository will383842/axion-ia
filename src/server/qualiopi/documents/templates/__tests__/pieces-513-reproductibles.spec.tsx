// @vitest-environment node

/**
 * REFONTE-513 — une pièce signable émise AVANT le nouveau dessin se rejoue OCTET POUR OCTET.
 * Les empreintes ont été relevées par ce même test sur les gabarits en service, avant toute
 * retouche.
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est l'exemplaire d'une pièce signée qui
 * vient de changer.
 */

import { createHash } from "node:crypto";
import React from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { composantGabarit } from "@/server/qualiopi/documents/signature/exemplaire-signe";

import { IDENTITE_513, SIGNABLES_513 } from "./cas-513.spec-util";

const SHA: Record<string, string> = {
  contrat: "d2c3ceeffb80e9bd3fb28d287f1a93bbe738b41f19aaa592e51c3f046170b210",
  contrat_sous_traitance: "f68d77e21884d4fe438b650d1d5be6b7d17aa9ba807687f7132ed6061f6655d0",
  contrat_travail: "06d5f5d246b9427e53d97dc41b73a52821775278b84b08f7e6ab6dd96b684090",
  releve_connexion: "e9269d32b9f60dd5d32d01c73429f172079a9d81d9365ee75ccdb2074ea1fa1b",
  autorisation_captation: "cc7e230f1da02d0c3134810a814c1dcace3cfa13d98822a12ad47ee972dac99c",
  mandat_opco: "35bc3212bc549ce42b49b21b7dfdcc3eb2c1e4e4ebd9f69e130c730da4e53245",
};

beforeAll(() => {
  registerPdfTestFontsFallback();
  vi.useFakeTimers({ toFake: ["Date"] });
});
beforeEach(() => {
  vi.setSystemTime(new Date("2026-11-05T10:00:00Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

describe("🔴 REFONTE-513 — les pièces déjà émises se rejouent à l'identique", () => {
  for (const cas of SIGNABLES_513) {
    it(`${cas.nom} v${cas.version} — mêmes octets qu'avant le nouveau dessin`, async () => {
      const Composant = composantGabarit(cas.type, cas.version);
      expect(Composant).not.toBeNull();
      const { buffer } = await renderPdfToBuffer(
        React.createElement(
          Composant as React.ComponentType<object>,
          {
            data: cas.data,
            identite: IDENTITE_513,
          } as object,
        ),
      );
      const sha = createHash("sha256").update(buffer).digest("hex");
      expect(sha).toBe(SHA[cas.type]);
    }, 120_000);
  }
});
