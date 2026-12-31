// @vitest-environment node

/**
 * REFONTE-486 — les pièces au dessin accepté se rendent pour de bon : le contrat-cadre, désormais
 * d'un seul tenant, sur des longueurs variées (la mise en page react-pdf peut diverger selon la
 * longueur) ; la lettre de mission d'usage tient sur UNE page.
 */

import React from "react";
import { describe, expect, it } from "vitest";

import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";

import { ContratCadrePdf } from "../contrat-cadre";
import { LettreMissionV2Pdf } from "../lettre-mission-v2";
import { CONTRAT_486, CONTRAT_ORGANISME_486, IDENTITE_486, lettre486 } from "./cas-486.spec-util";

const pages = (pdf: Buffer): number =>
  (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;

describe("REFONTE-486 — rendu réel", () => {
  for (const [nom, base] of [
    ["indépendant", CONTRAT_486],
    ["organisme", CONTRAT_ORGANISME_486],
  ] as const) {
    for (const lignes of [0, 2, 5, 9]) {
      it(`contrat-cadre ${nom}, ${lignes} ligne(s) d'adresse en plus : se rend`, async () => {
        const data = {
          ...base,
          dessin: 3 as const,
          cocontractant: {
            ...base.cocontractant,
            adresse: `${base.cocontractant.adresse}${" bâtiment B, zone artisanale".repeat(lignes * 2)}`,
          },
        };
        const { buffer } = await renderPdfToBuffer(
          React.createElement(ContratCadrePdf, { data, identite: IDENTITE_486 }),
        );
        expect(pages(buffer)).toBeGreaterThan(14);
        expect(pages(buffer)).toBeLessThan(22);
      }, 120_000);
    }
  }

  it("lettre de mission d'usage : une seule page", async () => {
    const { buffer } = await renderPdfToBuffer(
      React.createElement(LettreMissionV2Pdf, {
        data: { ...lettre486(), dessin: 3 },
        identite: IDENTITE_486,
      }),
    );
    expect(pages(buffer)).toBe(1);
  }, 60_000);
});
