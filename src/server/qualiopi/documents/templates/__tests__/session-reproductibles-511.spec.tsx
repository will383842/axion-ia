// @vitest-environment node

/**
 * REFONTE-511 — la feuille d'émargement (v1), le programme de formation (v3) et la convocation (v4)
 * d'AVANT REFONTE-511 se re-rendent OCTET POUR OCTET depuis leur archive. Les empreintes ont été relevées par
 * ce même test sur les gabarits en service, avant toute retouche, horloge figée.
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est le rendu d'une pièce déjà émise qui
 * vient de changer (archive, module partagé, polices, react-pdf).
 */

import { createHash } from "node:crypto";
import { renderToBuffer } from "@react-pdf/renderer";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { gabaritArchiveFormation } from "../archives";
import { CAS_493, element493 } from "./formation-cas-493.spec-util";
import { CAS_511, element511 } from "./session-cas-511.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
  vi.useFakeTimers({ toFake: ["Date"] });
});
beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-31T10:00:00Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

const sha = async (element: unknown): Promise<string> =>
  createHash("sha256")
    .update(await renderToBuffer(element as never))
    .digest("hex");

const EMARGEMENT: Readonly<Record<string, string>> = {
  "1 stagiaire 1 jour": "c712c304a289ff9b3156ca82ccf1fc8830896dee7de5b8276141bdc67aaf74b5",
  "15 stagiaires 5 jours": "0b05a1eb441e8291020e7b11a660010a131f2ef9d5e34ee811b27ee29cbe4d98",
  "tirage copie noms longs": "8ffcaf7717e1dc9a1e213293dd6673e46be16930f1c67c02e3b562faf5b9cb8d",
};

const PROGRAMME: Readonly<Record<string, string>> = {
  complet: "9adaa74fd7fcbeb98133585b7d2e992e50852183caba3601e08b60c070a3d7c9",
  "sans-module": "61c4e2191b962b25b8e702d447adde5ae23384e1bc857414f1ba4cfe00c922d8",
  "long-specimen": "5f4fb74281c2e06c642e68812911d669d50b0afeba6c653ec764e936327d64ec",
};

const CONVOCATION: Readonly<Record<string, string>> = {
  presentiel: "b31ff9c8f856bf867cbbe0aceff2e128d3004e57f43904f1b80d2c42900ade6e",
  distanciel: "d3c3c8853be65d6c73a518ce11db200af96eb8aa91c265b7ab7c930bdad08f45",
  "long-specimen": "7e59f676a6c39e70ab8199e1fdee20ac6d67ae4a797237f70528d81a577de41c",
  essai: "07e434669fb902d82a94a0ea340e8142fe71cd29fea46a6f2e9ea7dc5ed6a00d",
};

describe("REFONTE-511 : les versions archivées se rejouent à l'octet près", () => {
  for (const [nom, empreinte] of Object.entries(EMARGEMENT)) {
    it(`feuille d'émargement v1 — ${nom}`, async () => {
      const cas = CAS_511.find((c) => c.piece === "emargement" && c.nom === nom)!;
      const C = gabaritArchiveFormation("emargement", 1);
      expect(await sha(element511(C, cas))).toBe(empreinte);
    }, 60_000);
  }
  for (const cas of CAS_493.filter((c) => c.piece === "convocation")) {
    it(`convocation v4 — ${cas.nom}`, async () => {
      const C = gabaritArchiveFormation("convocation", 4);
      expect(await sha(element493(C, cas))).toBe(CONVOCATION[cas.nom]);
    }, 60_000);
  }
  for (const cas of CAS_493.filter((c) => c.piece === "programme")) {
    it(`programme v3 — ${cas.nom}`, async () => {
      const C = gabaritArchiveFormation("programme", 3);
      expect(await sha(element493(C, cas))).toBe(PROGRAMME[cas.nom]);
    }, 60_000);
  }
});
