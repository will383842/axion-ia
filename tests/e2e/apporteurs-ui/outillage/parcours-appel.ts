// Aides communes aux deux fichiers du parcours 29 (demande d'appel), bac à sable local, données fictives :
// `29-parcours-appel-offre.spec.ts` et `29-parcours-appel-gestes.spec.ts`. Aucun test ici.
import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

import { ADMIN_PREFIX } from "../../fixtures/admin-auth";
import { capture } from "./aides";
import { envoyerEtLire, type Collab, type demandeNeuve } from "./aides-demandes";

export const CONSOLE = `/fr/${ADMIN_PREFIX}/collaborateurs/demandes`;
export const INTERRUPTEURS = {
  contact_page: true,
  informer_collaborateur: true,
  fenetre_rappel: true,
  garde_demandes: true,
  appel_reception: true,
  console_appels: true,
} as const;

// Instants fictifs (heure de Paris, hiver) : la durée entre eux est conservée, la ligne est replacée autour de maintenant.
export const MARDI_8H = "2026-12-15T08:00:00+01:00";
export const MARDI_10H = "2026-12-15T10:00:00+01:00";
export const MARDI_10H05 = "2026-12-15T10:05:00+01:00";
export const VENDREDI_17H = "2026-12-18T17:00:00+01:00";
export const VENDREDI_17H05 = "2026-12-18T17:05:00+01:00";

export function outil<T>(script: string, commande: string, arg: Record<string, unknown> = {}): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", `tests/e2e/apporteurs-ui/outillage/${script}.ts`, commande, JSON.stringify(arg)],
    { encoding: "utf8" },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}
export interface Etat {
  statut?: string;
  regime: string | null;
  informe: string;
  siren: string | null;
  appelEtat: string | null;
  appelProlongations: number | null;
  appelContactId: string | null;
  repriseAt: string | null;
  repriseMotif: string | null;
  gardeJusquAt: string | null;
  appelJusquAt: string | null;
  campagneExclueAt: string | null;
  journal: string[];
  retenues: number;
  prisesEnCharge: number;
  presentations: string[];
}
export const promouvoir = (
  demandeId: string,
  recue: string,
  maintenant: string,
  sansDecalage = false,
) =>
  outil<Etat>("monde-parcours-appel", "promouvoir", { demandeId, recue, maintenant, sansDecalage });
export const etat = (demandeId: string) =>
  outil<Etat>("monde-parcours-appel", "etat", { demandeId });
export const passage = () =>
  outil<{ reprises: number; sansOffre: number; echecs: number }>("monde-parcours-appel", "passage");
export const decaler = (demandeId: string, minutes: number) =>
  outil<Etat>("monde-parcours-appel", "decaler", { demandeId, minutes });
export const departPasse = (demandeId: string) =>
  outil<unknown>("monde-appel", "departPasse", { demandeId });
export const monde = <T>(commande: string, arg: Record<string, unknown>) =>
  outil<T>("monde-appel", commande, arg);

export const carte = (page: Page, entreprise: string) =>
  page.locator("section[id^='demande-']").filter({ hasText: entreprise });

export async function sansDebordement(page: Page, ou: string): Promise<void> {
  const ecart = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ecart, ou).toBeLessThanOrEqual(0);
}
export async function axe(page: Page): Promise<void> {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
}
export const MOTS_TECHNIQUES = [
  /\bundefined\b/,
  /\bNaN\b/,
  /\[object Object\]/,
  /appel_v4|garde_v3|reprise_motif|appel_echu|appel_sans_offre/,
  /\bregime\b|régime/i,
  /\bnull\b/,
  /\bSIREN\b.*\bnull\b/,
];
/** Aucun mot technique à l'écran. */
export async function sansMotTechnique(page: Page, ou: string): Promise<void> {
  const texte = await page.locator("body").innerText();
  for (const m of MOTS_TECHNIQUES) expect(texte, `${ou} : ${m}`).not.toMatch(m);
}
/** Au plus un bouton plein (principal) visible dans la zone donnée. */
export async function unSeulBoutonPrincipal(
  zone: ReturnType<Page["locator"]>,
  ou: string,
): Promise<void> {
  const n = await zone.locator("button:visible").evaluateAll(
    (boutons) =>
      boutons.filter((b) => {
        const c = getComputedStyle(b);
        const fond = c.backgroundColor;
        return (
          fond !== "rgba(0, 0, 0, 0)" && fond !== "transparent" && fond !== "rgb(255, 255, 255)"
        );
      }).length,
  );
  expect(n, `${ou} : boutons pleins visibles`).toBeLessThanOrEqual(1);
}

/** Le client écrit par le vrai formulaire (390 px) : écran de succès lu, puis la demande est posée sous le régime d'appel. */
export async function clientEcrit(
  page: Page,
  c: Collab,
  d: ReturnType<typeof demandeNeuve>,
  recue: string,
  maintenant: string,
  nom: string,
  sansDecalage = false,
) {
  await page.setViewportSize({ width: 390, height: 844 });
  const l = await envoyerEtLire(page, c.id, c.slug, d);
  await expect(page.getByText("C'est envoyé, merci.")).toBeVisible();
  await sansMotTechnique(page, "écran client après envoi");
  await sansDebordement(page, "écran client après envoi");
  await capture(page, `29-${nom}-client-envoye`);
  const e = await promouvoir(l.id, recue, maintenant, sansDecalage);
  return { id: l.id, e };
}
