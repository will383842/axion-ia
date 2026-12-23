// T-PHO-05 : la carte de visite reste SANS photo (arbitrage 34, 10/12). Garde : aucun fichier de la carte
// ne lit un champ `photo*` ni ne touche à `team_member_photos`, et le PDF n'embarque aucune image hors logo et QR.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "src/features/apporteurs-reseau");
const FICHIERS_CARTE = readdirSync(DOSSIER).filter((f) => /^carte-visite.*\.tsx?$/.test(f));

describe("carte de visite sans photo", () => {
  it("les fichiers de la carte existent", () => {
    expect(FICHIERS_CARTE).toEqual(
      expect.arrayContaining(["carte-visite-donnees.ts", "carte-visite-pdf.tsx"]),
    );
  });
  it.each(FICHIERS_CARTE)("%s : aucun champ photo*, aucune table d'historique de photos", (f) => {
    const source = readFileSync(join(DOSSIER, f), "utf8")
      .split("\n")
      .filter(
        (l) =>
          !l.trim().startsWith("//") && !l.trim().startsWith("*") && !l.trim().startsWith("/*"),
      )
      .join("\n");
    expect(source).not.toMatch(/\bphoto[A-Z_]\w*/);
    expect(source).not.toMatch(/teamMemberPhoto|team_member_photos|photo-auto/);
  });
  it("le PDF n'embarque d'image que le logo et le QR code", () => {
    const pdf = readFileSync(join(DOSSIER, "carte-visite-pdf.tsx"), "utf8");
    const images = [...pdf.matchAll(/<Image\b[^>]*>/g)].map((m) => m[0]);
    for (const img of images) expect(img).toMatch(/logo|qr/i);
  });
});
