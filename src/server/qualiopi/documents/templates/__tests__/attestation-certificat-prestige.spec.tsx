// @vitest-environment node

/**
 * Attestations et certificat au nouveau dessin (v3, REFONTE-483) : aucun mot de la v2 ne se perd,
 * le certificat tient sur une page, l'attestation sur deux.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import QRCode from "qrcode";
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

// `SORTIE_PDF=<dossier>` : garde les PDF rendus, pour les regarder.
describe("v3 : nombre de pages (avec le QR code)", () => {
  let qrDataUrl = "";
  beforeAll(async () => {
    qrDataUrl = await QRCode.toDataURL(
      "https://www.axion-ia.com/fr/verifier-attestation/jeton-qr-de-test-attestation",
      { margin: 0 },
    );
  });
  for (const cas of CAS_PRESTIGE) {
    const attendu = cas.piece === "certificat" ? 1 : 2;
    it(`${cas.piece} ${cas.nom} : ${attendu} page(s)`, async () => {
      const avecQr = { ...cas, data: { ...cas.data, qrDataUrl } } as CasPrestige;
      const pdf = await renderToBuffer(element(COURANTS[cas.piece], avecQr) as never);
      const sortie = process.env["SORTIE_PDF"];
      if (sortie) {
        mkdirSync(sortie, { recursive: true });
        writeFileSync(join(sortie, `${cas.piece}-${cas.nom}.pdf`), pdf);
      }
      expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(attendu);
    }, 60_000);
  }
});
