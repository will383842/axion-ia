// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { modeleAffiche } from "../affiche-journee-ia";
import { rendreAfficheJourneeIaPdf } from "../affiche-journee-ia-pdf";

/**
 * Sur l'affiche rendue (recto et verso), aucune boîte de texte n'en recouvre une autre : le recouvrement des
 * boîtes de poppler (`pdftotext -bbox`), réduites à la bande centrale de leur hauteur (les hampes se touchent
 * sans que rien ne se superpose), reste sous 8 % du plus petit mot. Garde le chevauchement du héros du recto
 * (PR 3810 : « … chez vous. » collé à l'étiquette « au moins » de la mini-jauge) et le prix sans sa zone.
 */

const poppler = spawnSync("pdftotext", ["-v"]).error === undefined;

const BASE = {
  prenom: "Camille",
  nom: "Martin",
  telephone: "0612345678",
  photo: null,
  urlQr: "https://axion-ia.com/c/AB12CD",
  pageEnLigne: true,
};
const LONGS = { ...BASE, prenom: "Marie-Josephine", nom: "DELACROIX-BERTRAND" };
// 59 caractères, un seul mot à traits d'union : plafond réaliste du nom (60).
const TRES_LONG = {
  ...BASE,
  prenom: "Test",
  nom: "DE LA ROCHEFOUCAULD-MONTMORENCY-SAINT-AIGNAN-VILLENEUVE",
};

interface Mot {
  texte: string;
  page: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function mots(pdf: Buffer): Mot[] {
  const dossier = mkdtempSync(join(tmpdir(), "affiche-chev-"));
  try {
    writeFileSync(join(dossier, "a.pdf"), pdf);
    const sortie = execFileSync("pdftotext", ["-bbox", join(dossier, "a.pdf"), "-"]).toString();
    const res: Mot[] = [];
    let page = 0;
    for (const l of sortie.split("\n")) {
      if (l.includes("<page ")) page++;
      const m =
        /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/.exec(
          l,
        );
      if (m)
        res.push({
          page,
          x0: Number(m[1]),
          y0: Number(m[2]),
          x1: Number(m[3]),
          y1: Number(m[4]),
          texte: m[5] ?? "",
        });
    }
    return res;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function recouvrement(a: Mot, b: Mot): number {
  const bande = (m: Mot): [number, number] => {
    const h = m.y1 - m.y0;
    // Un chiffre géant (boîte de plus de 60 pt) a une boîte bien plus haute que son encre : on ne garde
    // que l'encre (de 30 % à 80 % de la boîte).
    return h > 60 ? [m.y0 + 0.3 * h, m.y0 + 0.8 * h] : [m.y0 + 0.2 * h, m.y1 - 0.2 * h];
  };
  const [ya0, ya1] = bande(a);
  const [yb0, yb1] = bande(b);
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(ya1, yb1) - Math.max(ya0, yb0);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Le « 10 000 » géant du héros mord sur la fin de sa phrase (« identifiés par an. ») : voulu, identique sur `main`. */
const VOULU = (a: Mot, b: Mot): boolean =>
  [a, b].some((m) => /^(10|000)$/.test(m.texte)) &&
  [a, b].some((m) => /^(identifiés|par|an\.\*?)$/.test(m.texte));

describe("affiche Journée IA : aucun texte n'en recouvre un autre", () => {
  for (const palette of ["collaboratrice", "collaborateur", null] as const)
    for (const sortie of ["bureau", "imprimeur"] as const)
      for (const [nom, d] of [
        ["nom court", BASE],
        ["prénom et nom longs", LONGS],
        ["nom de 59 caractères", TRES_LONG],
        ["nom de 59 caractères sans téléphone", { ...TRES_LONG, telephone: null }],
      ] as const)
        it.skipIf(!poppler)(
          `${palette ?? "neutre"} · ${sortie} · ${nom}`,
          async () => {
            const liste = mots(
              await rendreAfficheJourneeIaPdf(modeleAffiche({ ...d, palette }), sortie),
            );
            expect(liste.length).toBeGreaterThan(100);
            // Le prix du héros dit sa zone.
            expect(liste.some((m) => m.texte === "métropole" && m.page === 1)).toBe(true);
            // Héros du recto : « … chez vous. » reste au-dessus de l'étiquette « au moins » de la mini-jauge,
            // avec au plus 2,2 pt de recouvrement des boîtes (les hampes ; `main` : 1,5, la PR 3810 avant correction : 5,5,
            // lettres soudées).
            const chez = liste.find((m) => m.page === 1 && m.texte === "chez" && m.y0 > 100);
            const etiquette = liste.find((m) => m.page === 1 && m.texte === "au" && m.y0 > 100);
            expect(chez && etiquette).toBeTruthy();
            expect(chez!.y1 - etiquette!.y0, "chez vous. / au moins").toBeLessThanOrEqual(2.2);
            for (let i = 0; i < liste.length; i++)
              for (let j = i + 1; j < liste.length; j++) {
                const a = liste[i]!;
                const b = liste[j]!;
                if (a.page !== b.page || VOULU(a, b)) continue;
                const petit = Math.min(
                  (a.x1 - a.x0) * (a.y1 - a.y0),
                  (b.x1 - b.x0) * (b.y1 - b.y0),
                );
                expect(
                  recouvrement(a, b) / petit,
                  `p.${a.page} « ${a.texte} » recouvre « ${b.texte} »`,
                ).toBeLessThan(0.08);
              }
          },
          60_000,
        );
});
