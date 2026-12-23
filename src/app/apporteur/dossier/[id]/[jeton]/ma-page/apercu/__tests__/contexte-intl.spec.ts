// Garde (essais Z1, S-C05) : l'aperçu réel vit hors `[locale]/`, où le proxy ne pose pas la langue.
// Les composants du gabarit (liens `@/i18n/navigation`) exigent le contexte next-intl : sans
// `NextIntlClientProvider`, la page rendait « No intl context found » (500, écran « Un souci est survenu »).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SOURCE = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");

describe("aperçu de « Ma page web » : contexte next-intl", () => {
  it("enveloppe le gabarit dans NextIntlClientProvider en français", () => {
    expect(SOURCE).toContain("<NextIntlClientProvider");
    expect(SOURCE).toMatch(/NextIntlClientProvider locale="fr"/);
  });

  it("le gabarit est rendu à l'intérieur du fournisseur", () => {
    const debut = SOURCE.indexOf("<NextIntlClientProvider");
    const fin = SOURCE.indexOf("</NextIntlClientProvider>");
    const dedans = SOURCE.slice(debut, fin);
    expect(dedans).toContain("<ProfilCollaborateur");
  });
});
