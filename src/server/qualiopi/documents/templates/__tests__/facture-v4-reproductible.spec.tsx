// @vitest-environment node

/**
 * Une facture ou un avoir émis sous la v4 du gabarit se re-rend OCTET POUR OCTET après le passage
 * en v5 (REFONTE-481, nouveau dessin charte v3). Empreintes relevées sur le gabarit v4 COURANT avant
 * toute retouche (horloge figée au 2026-11-05T10:00:00Z).
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est le rendu d'une pièce comptable déjà
 * émise qui vient de changer (archive `facture.v4.tsx`, module partagé, polices, react-pdf).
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
import type { FactureData } from "../facture";
import { CAS_FACTURE_481 } from "./pieces-cas-481.spec-util";

/** Empreintes (SHA-256 du PDF). ⛔ Ne jamais mettre à jour. */
const EMPREINTES: Readonly<Record<string, string>> = {
  "1-ligne": "a10b76349cef22682b17401276adc8e5c0c012a3b867c773cde1b7283ad282e1",
  "3-lignes": "96c31fa125586d7b8471affee961b320ad4a0cbd8cefde2ce20cda9f67e85cce",
  "12-lignes": "57aa247ebcf0e939ec9219aea5fc87702858b83337a8ed209434ad80c8b45f12",
  "40-lignes": "5b23ffde092f2d22a1031edf722c5d6a90554f5bf46848ed5208373fec2e0884",
  "noms-longs": "5a4b9d9a6b1e7d1f7fbe42c40a05a26dfbebf668893d3618bc9dbd4dc07929f0",
  "multi-tva-rib": "3666a477f3a6926ce1baaa3ac2523e666d598dfe2af4c3dfdd9b447897af8e3b",
  remise: "733593c95c1f40712f6122124fb1d8b072f92d81d3a0541fdfe84c996c146f65",
  avoir: "bda39dad841eec1bd50a297f782b7a98136dbb7ea7946a67ae197b2cc35ae88c",
  "subrogation-opco": "b61fe0ab8703cae5e40f16b7173566baa77a8b5176d8109e5f1a9e42438b5583",
  "particulier-copie": "9384e455fa86d89966098397d262200bc1dc85459588cf476ae79724d982319e",
  arrondi: "57041bbb133d25aed44f8177f77bb1bba81efd7321fb1eaf8872c757e6dc62a9",
  acompte: "351eb170741b396b3c189c80185bf7b4034444d1b2c696464e69519df515bc78",
  solde: "c1d39780edac81a9e51a354047f87b368cd278b5e8be71bc377234f03af8b833",
  "plan-recurrent": "c9794a008540a3243fc665bb727b3831984d6d2d05a5d910a9745d1c56a1efb2",
  "6-chiffres": "e204f98d1ff69928df5fb5a2fc997f80bdcc242f8caa7926523fdf8fc0d40628",
  "avoir-motif-long": "7d0cae53115b9d7b842c2ba00da0fad67828c6eca8322bb6def7f6b05bd6d5e0",
  "siret-nda-absents": "25c14036f6c29bbccc0fb7ae2741d20e741ff19a3510156ec5806c47080a2f5e",
  specimen: "d5f75d275eacfdf6d4390750befba1be4fe91b01d7e9b1a62aeb9a383f202187",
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

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

describe("🔴 une facture émise sous la v4 se re-rend à l'identique", () => {
  it("la v4 est archivée et la version courante est postérieure", () => {
    expect(gabaritArchive("facture", 4)).not.toBeNull();
    expect(versionGabaritCourante("facture")).toBeGreaterThan(4);
  });

  for (const [nom, data] of CAS_FACTURE_481) {
    it(`v4 ${nom} : mêmes octets`, async () => {
      const Composant = gabaritArchive("facture", 4) as unknown as React.ComponentType<{
        data: FactureData;
      }>;
      const buf = await renderToBuffer(
        React.createElement(Composant, { data }) as React.ReactElement<DocumentProps>,
      );
      expect(sha(buf)).toBe(EMPREINTES[nom]);
    }, 60_000);
  }
});
