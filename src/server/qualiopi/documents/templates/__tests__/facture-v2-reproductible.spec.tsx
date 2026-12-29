// @vitest-environment node

/**
 * Une facture ou un avoir émis sous la v2 du gabarit se re-rend OCTET POUR OCTET après le
 * passage en v3 (formule de tête du bandeau). Sept cas (voir `facture-cas.spec-util.ts`). Les
 * empreintes ont été relevées sur le gabarit v2 COURANT, avant toute retouche de `facture.tsx`
 * (horloge figée au 2026-11-05T10:00:00Z : le PDF embarque sa date de création).
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est le rendu d'une pièce comptable
 * déjà émise qui vient de changer (archive `facture.v2.tsx`, module partagé, polices, react-pdf).
 */

import { createHash } from "node:crypto";
import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { gabaritArchive } from "../archives";
import { versionGabaritCourante } from "../gabarit-versions";
import { CAS_FACTURE } from "./facture-cas.spec-util";

/** Empreintes (SHA-256 du PDF) des sept factures rendues sous la v2. ⛔ Ne jamais mettre à jour. */
const EMPREINTES_V2: readonly string[] = [
  "03976a6dc7fc0d94b1c3bc9d950d488cf6fd183807e619b098a1545a44b1762b",
  "5351fca1cc04bc55fbed328b8f7310f36ff9daeebd1ea181abf9a910a63903ac",
  "637359c273cc9959a6e2f9e7d6a9d853400ebf23c407c93853c2f255653f6805",
  "08798eb3176f9e6c260f19f7b7aa936e29153fd225c75d9b1c90068c05b205b5",
  "1b2bc5afcb7cf8d109a3b64ab3c7fd396226321c68a8c390d8c3a84ec0ac4080",
  "0881661d2c2a766fe9d3248e0d8dc11a6b6f03551039b0d4d0624a4fcf80bc10",
  "1d61de65d064189bf2fc7cfcc0528ac75fb7ca3e146c3d9272995f679c8bbf1d",
];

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

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

describe("🔴 une facture émise sous la v2 se re-rend à l'identique", () => {
  it("la v2 est archivée et la version courante est postérieure", () => {
    expect(gabaritArchive("facture", 2)).not.toBeNull();
    expect(versionGabaritCourante("facture")).toBe(3);
  });

  CAS_FACTURE.forEach(([nom, data], i) => {
    it(`${nom} : l'archive v2 rend le PDF d'origine`, async () => {
      const Composant = gabaritArchive("facture", 2) as unknown as React.ComponentType<{
        data: typeof data;
      }>;
      const buf = await renderToBuffer(
        React.createElement(Composant, { data }) as React.ReactElement<DocumentProps>,
      );
      expect(sha(buf)).toBe(EMPREINTES_V2[i]);
    });
  });
});
