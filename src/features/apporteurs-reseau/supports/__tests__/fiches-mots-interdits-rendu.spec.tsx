// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { rendreAideMemoirePdf } from "../aide-memoire-pdf";
import { textesAideMemoire, textesDeLaFiche } from "../fiches";
import { rendreFichePdf } from "../fiche-prospect-pdf";
import { modeleFiche } from "../modele-fiche";

/**
 * Les mots interdits, cherchés dans le TEXTE RENDU de chaque PDF (pas dans les sources) : quelle que soit la
 * structure de la fiche, ce qui s'imprime ne dit ni « ! », ni « garanti(r) », ni « indépendant » côté client,
 * ni « Grenoble », ni ancienneté en années, ni « Google Business ».
 */
const poppler = spawnSync("pdftotext", ["-v"]).error === undefined;
const CLES = [
  "services",
  "formation",
  "audit",
  "dirigeants",
  "mise-en-place",
  "prochaine-etape",
  "loi-ia",
  "paiement",
] as const;
const ID = { prenom: "Camille", nom: "Durand", telephone: "0612345678", email: "c@exemple.test" };
const INTERDITS: [string, RegExp][] = [
  ["point d'exclamation", /!/],
  ["garanti / garantir (la « garantie » nominale reste permise)", /garanti(?!e)/i],
  ["indépendant", /ind[ée]pendant/i],
  ["Grenoble", /grenoble/i],
  ["ancienneté « depuis 20xx »", /depuis 20\d{2}/i],
  ["Google Business", /google\s*(my\s*)?business/i],
  ["Diagnostic IA", /diagnostic\s+ia\b/i],
  ["durée du premier échange", /45\s*min/i],
];

function texte(pdf: Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), "fiche-"));
  try {
    const f = join(dir, "f.pdf");
    writeFileSync(f, pdf);
    return spawnSync("pdftotext", [f, "-"], { encoding: "utf8" }).stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe.skipIf(!poppler)("texte imprimé des fiches : aucun mot interdit", () => {
  for (const cle of CLES) {
    for (const palette of ["neutre", "collaboratrice"] as const) {
      it(`${cle} (${palette})`, async () => {
        const t = textesDeLaFiche(cle);
        expect(t).not.toBeNull();
        const m = modeleFiche(t!, ID, {
          palette,
          accord: "f",
          urlQr: "https://axion-ia.com/c/abcdefghjk",
        });
        const brut = texte(await rendreFichePdf(m, "bureau"));
        expect(brut.length).toBeGreaterThan(100);
        for (const [nom, re] of INTERDITS) expect(brut, nom).not.toMatch(re);
      }, 60_000);
    }
  }
  it("aide-mémoire", async () => {
    // Seule exception (audit d'argent n° 4, article 22 bis.3) : là où l'apporteur parle en son nom, le mot du
    // contrat. Partout ailleurs, « indépendant » reste interdit.
    const brut = texte(await rendreAideMemoirePdf(textesAideMemoire()))
      .replace(/\s+/g, " ")
      .replace(/apporteur d’affaires indépendant|apporteuse d’affaires indépendante/g, "");
    expect(brut.length).toBeGreaterThan(100);
    for (const [nom, re] of INTERDITS) expect(brut, nom).not.toMatch(re);
  }, 60_000);
});
