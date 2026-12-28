import {
  bloc,
  C,
  capture,
  connecter,
  debordement,
  expect,
  LISTE,
  noter,
  sauterHorsBac,
  test,
  viderLimites,
} from "./aides";
import { attendreRetour } from "./gestes";
import { campagne, poser, semerEtats, viderMonde } from "./monde";

sauterHorsBac();
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
});

const actif = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    const s = getComputedStyle(e);
    return {
      balise: e.tagName,
      texte: (e.getAttribute("aria-label") ?? e.innerText ?? "").slice(0, 80),
      contour: `${s.outlineStyle} ${s.outlineWidth} / ${s.boxShadow.slice(0, 40)}`,
      dansBloc: !!e.closest("#lancer"),
    };
  });

/** Tabule jusqu'à l'élément dont le nom correspond ; rend le nombre de tabulations (ou -1). */
async function tabulerJusqua(page: import("@playwright/test").Page, motif: RegExp, max = 80) {
  for (let i = 1; i <= max; i += 1) {
    await page.keyboard.press("Tab");
    if (motif.test((await actif(page)).texte)) return i;
  }
  return -1;
}

test("lancer une campagne au clavier seul", async ({ page }) => {
  const c = await poser({ name: "Essai clavier", daily: 1, total: 3 });
  await page.goto(LISTE);
  const n1 = await tabulerJusqua(page, /^Lancer Essai clavier/);
  noter("10.tab-vers-lancer", { n: n1, focus: await actif(page) });
  expect(n1).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await expect(bloc(page)).toBeVisible();
  await page.waitForTimeout(1500);
  noter("10.focus-a-l-ouverture", await actif(page));
  await page.keyboard.press("Tab");
  noter("10.premier-tab-apres-ouverture", await actif(page));
  await capture(page, "10-focus");
  const n2 = /Confirmer et lancer/.test((await actif(page)).texte)
    ? 0
    : await tabulerJusqua(page, /Confirmer et lancer/);
  noter("10.tab-vers-confirmer", { n: n2, focus: await actif(page) });
  expect(n2).toBeGreaterThanOrEqual(0);
  await page.keyboard.press("Enter");
  await attendreRetour(page);
  expect((await campagne(c.id))!.status).toBe("running");
  noter("10.focus-apres", await actif(page));
});

test("aucun défilement horizontal de la page", async ({ page }) => {
  const m = await semerEtats();
  await poser({
    name: "Campagne au nom très long pour vérifier que rien ne déborde de la carte à 390 pixels de large",
    daily: 1,
  });
  const vus: Record<string, unknown> = {};
  for (const [nom, url] of [
    ["liste", LISTE],
    ["lancer", `${LISTE}?lancer=${m.brouillon.id}#lancer`],
    ["nouvelle", `${LISTE}?nouvelle=1#nouvelle`],
    ["calendrier", `${C}/calendrier`],
    ["publies", `${C}/publies`],
  ] as const) {
    await page.goto(url);
    await page.waitForLoadState("networkidle").catch(() => undefined);
    vus[nom] = await debordement(page);
    await capture(page, `10-largeur-${nom}`);
  }
  noter("10.debordements", vus);
  expect(Object.values(vus).every((v) => (v as number) <= 0)).toBe(true);
});
