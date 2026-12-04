// C — AFFICHAGE TÉLÉPHONE ET TABLETTE (320, 375, 768 px) : espace apporteur, formulaires publics, console.
// Mesure : défilement horizontal de la page, éléments qui dépassent le bord droit, texte coupé (débordement masqué),
// cibles tactiles trop petites (< 32 px de côté pour un bouton / champ, hors liens en ligne dans un texte).
// Chaque écran fautif est capturé (captures/affichage/<largeur>-<nom>.png) ; le résultat est écrit en JSON.
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { apporteurMonde, monde as mondeUi } from "../apporteurs-ui/outillage/campagne";
import { semer } from "../apporteurs-ui/outillage/aides";
import { cookies } from "./outillage/parcours";
import { viderLimiteurs } from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.describe.configure({ timeout: 1_800_000 });

const DOSSIER = "tests/e2e/apporteurs-emails-ui/captures/affichage";
mkdirSync(DOSSIER, { recursive: true });
const LARGEURS = [320, 375, 768] as const;

interface Defauts {
  largeur: number;
  nom: string;
  scrollH: number;
  depassent: string[];
  coupes: string[];
  petits: string[];
}
const resultats: Defauts[] = [];

async function mesurer(page: Page, largeur: number, nom: string): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(1200);
  const m = await page.evaluate((L) => {
    const doc = document.documentElement;
    const decrit = (e: Element): string => {
      const t = (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      return `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${typeof e.className === "string" && e.className ? "." + e.className.split(" ")[0] : ""} « ${t} »`;
    };
    const visible = (e: Element): boolean => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const dansDefilement = (e: Element): boolean => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if ((o === "auto" || o === "scroll" || o === "hidden") && p.scrollWidth > p.clientWidth)
          return true;
      }
      return false;
    };
    const depassent: string[] = [];
    const coupes: string[] = [];
    const petits: string[] = [];
    for (const e of Array.from(document.body.querySelectorAll("*"))) {
      if (!visible(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.right > L + 1 && !dansDefilement(e) && !["HTML", "BODY"].includes(e.tagName))
        depassent.push(decrit(e));
      const s = getComputedStyle(e);
      if (
        (s.overflow === "hidden" || s.overflowX === "hidden") &&
        e.scrollWidth > e.clientWidth + 2 &&
        e.clientWidth > 0 &&
        (e.textContent ?? "").trim() &&
        s.textOverflow !== "ellipsis"
      )
        coupes.push(decrit(e));
      if (
        e.matches(
          "button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea, a[role=button], [role=button]",
        )
      ) {
        if (r.height < 32 || r.width < 32)
          petits.push(`${decrit(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      } else if (e.tagName === "A" && !e.closest("p, li, span, td, dd, label, h1, h2, h3, h4")) {
        if (r.height < 24)
          petits.push(`${decrit(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    }
    return {
      scrollH: doc.scrollWidth - doc.clientWidth,
      depassent: depassent.slice(0, 8),
      coupes: coupes.slice(0, 8),
      petits: petits.slice(0, 8),
    };
  }, largeur);
  const d: Defauts = { largeur, nom, ...m };
  resultats.push(d);
  if (m.scrollH > 0 || m.depassent.length || m.coupes.length || m.petits.length) {
    await page.screenshot({ path: `${DOSSIER}/${largeur}-${nom}.png`, fullPage: true });
    console.warn(
      `DEFAUT ${largeur} ${nom} :: scrollH=${m.scrollH} dépassent=${m.depassent.length} coupés=${m.coupes.length} petits=${m.petits.length}`,
    );
  } else console.warn(`OK ${largeur} ${nom}`);
  writeFileSync(`${DOSSIER}/resultats-${largeur}.json`, JSON.stringify(resultats, null, 1));
}

async function visiter(page: Page, url: string, largeur: number, nom: string): Promise<void> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180_000 }).catch(() => undefined);
  await cookies(page);
  await mesurer(page, largeur, nom);
}

for (const L of LARGEURS) {
  test.describe(`largeur ${L}`, () => {
    test.use({ viewport: { width: L, height: 800 }, hasTouch: true });

    test(`${L} espace apporteur (toutes les pages)`, async ({ page }) => {
      await viderLimiteurs();
      const ap = apporteurMonde(`aff${L}`);
      mondeUi("identite-of");
      mondeUi("commande", { apporteurId: ap.id, activite: "formation", montantHtCents: 150_000 });
      mondeUi("passage-horaire");
      mondeUi("releve", { apporteurId: ap.id, periode: "2026-10" });
      const pages = [
        "",
        "/entreprises",
        "/commissions",
        "/mes-commissions",
        "/documents",
        "/ma-page",
        "/aide",
        "/factures",
        "/stats",
        "/outils",
        "/challenge",
        "/avenant",
      ];
      for (const p of pages)
        await visiter(page, `${ap.lien}${p}`, L, `espace${p.replace(/\//g, "-") || "-accueil"}`);
    });

    test(`${L} dossier étape par étape`, async ({ page }) => {
      await viderLimiteurs();
      const a = semer(`dos${L}`, "dossier_en_cours");
      await page.goto(a.lien, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await cookies(page);
      await mesurer(page, L, "dossier-etape1");
      await page.waitForLoadState("networkidle");
      await page.getByLabel("Téléphone").fill("0612345678");
      await expect(async () => {
        await page.getByRole("button", { name: "Continuer" }).click();
        await expect(page.getByRole("heading", { name: "Votre activité" })).toBeVisible({
          timeout: 4000,
        });
      }).toPass({ timeout: 60_000 });
      await mesurer(page, L, "dossier-etape2");
      await page.getByLabel("Numéro SIRET").fill("73282932000074");
      await page.getByRole("button", { name: "Rechercher" }).click();
      await page.waitForTimeout(3000);
      await mesurer(page, L, "dossier-etape2-recherche");
    });

    test(`${L} formulaires publics apporteur`, async ({ page }) => {
      await visiter(page, "/fr/apporteur-affaires", L, "public-apporteur-affaires");
      await visiter(
        page,
        "/fr/apporteur-affaires-independant-formation-ia-entreprise",
        L,
        "public-apporteur-independant",
      );
      await visiter(
        page,
        "/fr/devenir-commercial-ia/candidature",
        L,
        "public-candidature-commercial",
      );
      await visiter(page, "/fr/apporteur-affaires/commissions", L, "public-commissions");
      await visiter(page, "/fr/carrieres/candidature-spontanee", L, "public-candidature-spontanee");
    });

    test(`${L} console apporteurs`, async ({ page }) => {
      await loginAsAdmin(page);
      const b = `/fr/${ADMIN_PREFIX}`;
      const ap = apporteurMonde(`con${L}`);
      const routes: [string, string][] = [
        [`${b}/apporteurs`, "console-apporteurs"],
        [`${b}/apporteurs/${ap.id}`, "console-fiche-apporteur"],
        [`${b}/apporteurs/entreprises`, "console-entreprises"],
        [`${b}/apporteurs/commissions`, "console-commissions"],
        [`${b}/apporteurs/releves`, "console-releves"],
        [`${b}/apporteurs/changements-de-compte`, "console-changements-compte"],
        [`${b}/emails-envoyes`, "console-emails-envoyes"],
        [`${b}/rendez-vous`, "console-rendez-vous"],
      ];
      for (const [u, n] of routes) await visiter(page, u, L, n);
    });
  });
}
