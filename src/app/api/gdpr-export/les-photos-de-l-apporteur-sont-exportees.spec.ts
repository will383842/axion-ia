// A0-01 : l'historique des photos (team_member_photos) suit la personne à l'export (art. 15).
// Métadonnées, dates, états, motifs : jamais les octets, ni le chemin de l'original, ni le jeton public.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "src/app/api/gdpr-export/route.ts"), "utf8");

describe("export RGPD — historique des photos", () => {
  it("lit team_member_photos par fiche et le rend dans la réponse", () => {
    expect(route).toMatch(/teamMemberPhoto\.findMany/);
    expect(route).toMatch(/photosEquipe/);
  });
  it("sans chemin d'original, sans jeton, sans empreinte", () => {
    const bloc = route.slice(
      route.indexOf("teamMemberPhoto.findMany"),
      route.indexOf("teamMemberPhoto.findMany") + 1500,
    );
    expect(bloc).not.toMatch(/originalPath|jeton:\s*true|empreinte:\s*true/);
    expect(bloc).toMatch(/etat:\s*true/);
    expect(bloc).toMatch(/refusMotif:\s*true/);
  });
});
