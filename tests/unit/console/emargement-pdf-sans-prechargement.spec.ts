/**
 * REFONTE-502 (m3) — le PDF d'émargement est une route `api/` : un `<Link>` Next la
 * précharge (`?_rsc=`) et rend un 409 en console. L'écran pose un `<a>` simple.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/sessions/[id]/emargement/page.tsx",
  "utf8",
);
const LIEN = "/api/qualiopi/sessions/${id}/emargement`";

describe("écran d'émargement — lien vers le PDF", () => {
  it("est un <a> simple, jamais un lien Next préchargé", () => {
    const avant = source.slice(0, source.indexOf(LIEN));
    const balise = avant.slice(avant.lastIndexOf("<"));
    expect(balise).toMatch(/^<a\s/);
  });
});
