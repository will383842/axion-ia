/**
 * Images locales versionnées (`?v=<empreinte>`, G4 #2639).
 *
 * Next 16 refuse (`/_next/image` → 400) toute image locale portant une chaîne de
 * requête tant que `images.localPatterns` n'existe pas : c'est ce qui a cassé
 * toutes les images de la galerie le 2026-11-30. Ce test échoue si le motif
 * disparaît ou s'il interdit à nouveau les chaînes de requête.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const config = readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
const bloc = config.slice(config.indexOf("localPatterns: ["));
const motif = bloc.slice(0, bloc.indexOf("],") + 2);

describe("next.config.ts : images locales versionnées", () => {
  it("déclare images.localPatterns", () => {
    expect(config).toMatch(/images:\s*\{[\s\S]*localPatterns:\s*\[/);
  });

  it("ne fige pas `search` (sinon `?v=` est refusé, 400 sur toute la galerie)", () => {
    expect(motif).not.toMatch(/search\s*:/);
  });

  it("couvre les images de la galerie (`/images/...`)", () => {
    expect(motif).toMatch(/pathname:\s*"\/\*\*"/);
  });
});
