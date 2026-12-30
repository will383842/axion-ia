// @vitest-environment node

/**
 * Une facture ou un avoir émis sous la v3 du gabarit se re-rend OCTET POUR OCTET après le passage
 * en v4 (nouveau dessin, charte v2). Les sept cas de `facture-cas.spec-util.ts`, plus un avoir sur
 * une facture d'essai. Empreintes relevées sur le gabarit v3 COURANT, avant toute retouche
 * (horloge figée au 2026-11-05T10:00:00Z : le PDF embarque sa date de création).
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est le rendu d'une pièce comptable
 * déjà émise qui vient de changer (archive `facture.v3.tsx`, module partagé, polices, react-pdf).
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
import type { FactureData } from "../facture";

/** Empreintes (SHA-256 du PDF) des factures rendues sous la v3. ⛔ Ne jamais mettre à jour. */
const EMPREINTES_V3: readonly string[] = [
  "299b6f35a9826ad8e99139ff9adce587ae86f2e397f205bb7b841fd4f411bbd4",
  "35a3c45fb7eb0c0b5b268e1897aebbe45421ddf5518076ee3669bb0475617a87",
  "4eb5ccea92f601c6fba16847861cd590895268be382824490868685c7cd9a63c",
  "88a1ba71985f2929aab744b1216042c77b863f7a6fb2ec8029e53e9365887adf",
  "d6eefd77a7a50fb547e85c315c739afdb9b1d948f607cc77edc9c42692bac527",
  "be5fd5c69483580a9170f0eeacc9e6f39bb4f785eb0b9af6c91626e980cbd8cb",
  "8f3ebd0e5089b1737440a594531b6608c83a969d7171eb9cca209f9bd7841e94",
  "04442b2ec40e3658ed7b2a653bc7ec624d6c74e3bc99bbfc8c181f8c0ee1f790",
];

const AVOIR_ESSAI: FactureData = {
  ...CAS_FACTURE[3]![1],
  numero: "AXI-AVOIR-ESSAI-2026-001",
  avoirSurNumero: "AXI-FACT-ESSAI-2026-001",
};
const CAS: ReadonlyArray<readonly [string, FactureData]> = [
  ...CAS_FACTURE,
  ["avoir sur une facture d'essai", AVOIR_ESSAI],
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

describe("🔴 une facture émise sous la v3 se re-rend à l'identique", () => {
  it("la v3 est archivée et la version courante est postérieure", () => {
    expect(gabaritArchive("facture", 3)).not.toBeNull();
    expect(versionGabaritCourante("facture")).toBe(4);
  });

  CAS.forEach(([nom, data], i) => {
    it(`${nom} : l'archive v3 rend le PDF d'origine`, async () => {
      const Composant = gabaritArchive("facture", 3) as unknown as React.ComponentType<{
        data: FactureData;
      }>;
      const buf = await renderToBuffer(
        React.createElement(Composant, { data }) as React.ReactElement<DocumentProps>,
      );
      expect(sha(buf)).toBe(EMPREINTES_V3[i]);
    }, 60_000);
  });
});
