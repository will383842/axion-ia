import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// La date affichée est écrite en toutes lettres, à part de LAST_UPDATED_ISO : les deux doivent dire le même jour.
describe("mentions légales : date de mise à jour", () => {
  const source = readFileSync(
    path.join(process.cwd(), "src/app/[locale]/mentions-legales/page.tsx"),
    "utf8",
  );
  const iso = /const LAST_UPDATED_ISO = "(\d{4}-\d{2}-\d{2})";/.exec(source)?.[1] ?? "";
  const enToutesLettres = (langue: string) =>
    new Intl.DateTimeFormat(langue, { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));

  it("affiche partout le jour de LAST_UPDATED_ISO, en français et en anglais", () => {
    const affichees = [...source.matchAll(/lastUpdated=\{isFr \? "([^"]+)" : "([^"]+)"\}/g)];
    expect(affichees.length).toBeGreaterThan(0);
    for (const [, fr, en] of affichees) {
      expect(fr).toBe(enToutesLettres("fr-FR"));
      expect(en).toBe(enToutesLettres("en-US"));
    }
  });
});
