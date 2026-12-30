// @vitest-environment node

/**
 * Attestations et certificat au nouveau dessin (v3, REFONTE-483) : aucun mot de la v2 ne se perd,
 * le certificat tient sur une page, l'attestation sur deux.
 */

import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { collectPdfText } from "../../collect-pdf-text";
import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { gabaritArchiveFormation } from "../archives";
import { AttestationPdf } from "../attestation";
import { AttestationPartiellePdf } from "../attestation-partielle";
import { CertificatRealisationPdf } from "../certificat-realisation";
import { CAS_PRESTIGE, type CasPrestige } from "./prestige-cas.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const COURANTS = {
  attestation: AttestationPdf,
  partielle: AttestationPartiellePdf,
  certificat: CertificatRealisationPdf,
};
const TYPES = {
  attestation: "attestation",
  partielle: "attestation_partielle",
  certificat: "certificat",
} as const;

const element = (C: unknown, cas: CasPrestige) =>
  React.createElement(C as React.ComponentType<{ data: unknown }>, { data: cas.data });

const mots = (texte: string): Set<string> =>
  new Set(texte.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

describe("v3 : tous les mots de la v2 sont encore imprimés", () => {
  for (const cas of CAS_PRESTIGE) {
    it(`${cas.piece} ${cas.nom}`, () => {
      const avant = mots(
        collectPdfText(element(gabaritArchiveFormation(TYPES[cas.piece], 2), cas)),
      );
      const apres = mots(collectPdfText(element(COURANTS[cas.piece], cas)));
      expect(avant.size).toBeGreaterThan(50);
      expect([...avant].filter((m) => !apres.has(m))).toEqual([]);
    });
  }
});

describe("v3 : nombre de pages", () => {
  for (const cas of CAS_PRESTIGE) {
    const attendu = cas.piece === "certificat" ? 1 : 2;
    it(`${cas.piece} ${cas.nom} : ${attendu} page(s)`, async () => {
      const pdf = await renderToBuffer(element(COURANTS[cas.piece], cas) as never);
      expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(attendu);
    }, 60_000);
  }
});
