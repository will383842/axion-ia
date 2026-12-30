/**
 * « Annuler la programmation » : au double clic, le second envoi répondait « Aucune programmation à annuler »
 * alors que l'annulation était faite. Le bouton se ferme pendant l'envoi, comme les autres gestes des challenges.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const PAGE = readFileSync(
  join(
    process.cwd(),
    "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/calendrier/page.tsx",
  ),
  "utf8",
);

describe("calendrier des challenges : annuler une programmation", () => {
  it("le bouton du formulaire d'annulation se ferme pendant l'envoi", () => {
    const formulaire = /<form action=\{annulerProgrammationAction\}[\s\S]*?<\/form>/.exec(
      PAGE,
    )?.[0];
    expect(formulaire).toBeDefined();
    expect(formulaire).toContain("<BoutonEnvoi");
    expect(formulaire).not.toContain("<button");
  });
});
