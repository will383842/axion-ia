import {
  ANCIEN,
  C,
  capture,
  connecter,
  expect,
  LISTE,
  noter,
  sauterHorsBac,
  test,
  viderLimites,
} from "./aides";
import { ROLES, semerEtats, viderMonde, type Role } from "./monde";

sauterHorsBac();
const ECRIVENT: ReadonlyArray<Role> = ["super_admin", "admin", "editor"];

for (const role of ROLES) {
  test(`rôle ${role}`, async ({ page }) => {
    await viderMonde();
    const m = await semerEtats();
    await viderLimites();
    await connecter(page, role);
    const vu: Record<string, unknown> = {};
    for (const [nom, url] of [
      ["campagnes", LISTE],
      ["lancer", `${LISTE}?lancer=${m.brouillon.id}#lancer`],
      ["calendrier", `${C}/calendrier`],
      ["publies", `${C}/publies`],
      ["ancien-couverture", `${ANCIEN}/coverage`],
      ["assistant", `${ANCIEN}/campaigns/new`],
    ] as const) {
      const r = await page.goto(url);
      await page.waitForLoadState("networkidle").catch(() => undefined);
      const texte = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      vu[nom] = {
        http: r?.status(),
        titre: (await page.locator("h1").allInnerTexts()).join(" | "),
        boutonsEcriture: await page
          .getByRole("button", {
            name: /Lancer|Confirmer|Mettre en pause|Reprendre|Archiver|Enregistrer/,
          })
          .or(page.getByRole("link", { name: /^Lancer /i }))
          .count(),
        extrait: texte.slice(-350),
      };
      await capture(page, `09-${role}-${nom}`);
    }
    noter(`09.${role}`, vu);
    const liste = vu["campagnes"] as { titre: string; boutonsEcriture: number };
    if (ECRIVENT.includes(role)) {
      expect(liste.titre).toContain("campagnes");
      expect(liste.boutonsEcriture).toBeGreaterThan(0);
    } else {
      // Rôle en lecture : la page se lit, sans aucun geste d'écriture.
      expect(liste.titre, "la page Campagnes doit se lire").toContain("campagnes");
      expect(liste.boutonsEcriture).toBe(0);
    }
  });
}

test("sans session : la console renvoie à la connexion", async ({ page }) => {
  await page.goto(LISTE);
  noter("09.anonyme", new URL(page.url()).pathname.replace(/\/fr\/[^/]+/, ""));
  await expect(page.locator("h1")).not.toContainText("campagnes");
});
