// C (suite) — les e-mails reçus dans le puits, rendus à 320 px : défilement horizontal, éléments qui dépassent,
// images plus larges que l'écran. Un rendu par objet distinct (captures/affichage/email-320-<n>.png si défaut ; les 6 premiers toujours).
import { mkdirSync, writeFileSync } from "node:fs";
import { test } from "@playwright/test";
import { PUITS, tousLesMails } from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 320, height: 700 } });
test.describe.configure({ timeout: 900_000 });
const DOSSIER = "tests/e2e/apporteurs-emails-ui/captures/affichage";
mkdirSync(DOSSIER, { recursive: true });

test("e-mails à 320 px", async ({ page }) => {
  const mails = await tousLesMails();
  const vus = new Set<string>();
  const lignes: string[] = [];
  let k = 0;
  for (const m of mails) {
    if (vus.has(m.objet)) continue;
    vus.add(m.objet);
    await page.goto(`${PUITS}/m/${m.n}/html`, { waitUntil: "domcontentloaded" });
    const r = await page.evaluate(() => {
      const L = document.documentElement.clientWidth;
      const hors: string[] = [];
      for (const e of Array.from(document.body.querySelectorAll("*"))) {
        const b = e.getBoundingClientRect();
        if (b.width > 0 && b.right > L + 1)
          hors.push(
            `${e.tagName.toLowerCase()} ${Math.round(b.width)}px « ${(e.textContent ?? "").trim().slice(0, 30)} »`,
          );
      }
      return { scrollH: document.documentElement.scrollWidth - L, hors: hors.slice(0, 4) };
    });
    const defaut = r.scrollH > 0 || r.hors.length > 0;
    lignes.push(
      `${defaut ? "DEFAUT" : "OK"} #${m.n} « ${m.objet} » scrollH=${r.scrollH} ${r.hors.join(" ; ")}`,
    );
    if (defaut || k < 6)
      await page.screenshot({ path: `${DOSSIER}/email-320-${m.n}.png`, fullPage: true });
    k++;
  }
  writeFileSync(`${DOSSIER}/emails-320.txt`, lignes.join("\n"));
  console.warn(lignes.join("\n"));
});
