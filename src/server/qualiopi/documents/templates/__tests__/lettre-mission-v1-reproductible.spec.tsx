// @vitest-environment node

/**
 * REFONTE-525 — une lettre de mission v1 émise ou signée AVANT le nouveau dessin se rejoue OCTET
 * POUR OCTET. Empreintes relevées par ce même test sur le gabarit en service, avant toute retouche.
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

import { CAS_525, IDENTITE_525 } from "./cas-525.spec-util";

const SHA: Record<string, string> = {
  session: "9159a45295f9183121c6cec00e7aef5613ee2cec4a996c73ddd3c087573d28a5",
  cadre: "31ac158b9ddbaf905773e32be08606874371f784b177f82b4dd7642d5ca34a99",
  dirigeant: "1518dd5bfbc5a350f90a6efbc4383d0289c24ef7eb304e27368aa324420442e7",
  salarie: "50e3767e1b9f8489df23d5fbcc915d0bc0222c8f6369774841f343c49d7e0d84",
  signee: "6e404887d8c5e014fee20d822b339d2554c865a72ad999d0cae8e08c397c7e21",
  copie: "844866d5f8d77a09f8b0a16609aeaf6d02d0d9d58655cdfade60160819d0d741",
  essai: "423e07b149213ea95681816d8101665641e44a06edcb9f9132cf2a7ee4339268",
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

describe("🔴 REFONTE-525 — lettre de mission v1 rejouée à l'identique", () => {
  for (const [nom, data] of CAS_525) {
    it(`${nom} — mêmes octets qu'avant le nouveau dessin`, async () => {
      const Composant = composantGabarit("lettre_mission", 1);
      expect(Composant).not.toBeNull();
      const { buffer } = await renderPdfToBuffer(
        React.createElement(
          Composant as React.ComponentType<object>,
          {
            data,
            identite: IDENTITE_525,
          } as object,
        ),
      );
      const sha = createHash("sha256").update(buffer).digest("hex");
      expect(sha).toBe(SHA[nom]);
    }, 120_000);
  }
});
