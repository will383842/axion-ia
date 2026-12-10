// Règles de la charte et du vocabulaire public, vérifiées sur le texte VISIBLE d'une page de prod.
// Source : CLAUDE.md / AGENTS.md (charte), décisions n° 57 et n° 63, consigne du 10/12/2026.
import { expect, type Page } from "@playwright/test";

export interface OptionsVocabulaire {
  /** Page « Rejoindre » (/fr/devenir-commercial-ia) : « indépendant » y est permis (décision n° 63). */
  independantPermis?: boolean;
  /** Page « Rejoindre » : « apporteur d'affaires » y est permis (la page de recrutement peut le dire). */
  apporteurPermis?: boolean;
}

/** Motifs interdits côté public, avec la raison lisible dans le rapport. */
export function motifsInterdits(o: OptionsVocabulaire = {}): Array<[RegExp, string]> {
  const motifs: Array<[RegExp, string]> = [
    [/!/, "point d'exclamation"],
    [/apporteur(?:\s| )+d['’]affaires/i, "« apporteur d'affaires »"],
    [/depuis(?:\s| )+2023/i, "« depuis 2023 »"],
    // Décision du 05/12 : Grenoble est permis comme SIÈGE (« Siège · Grenoble », « Siège Grenoble »).
    [/(?<!si[èe]ge[\s\u00a0·:,–-]*)\bgrenoble\b/i, "Grenoble en communication (hors siège)"],
    [/axion-ia(?!\.com)/i, "« Axion-IA » sans « .com »"],
  ];
  if (!o.apporteurPermis) {
    motifs.push([/apporteur(?:\s| )+d['’]affaires/i, "« apporteur d'affaires »"]);
  }
  if (!o.independantPermis) motifs.push([/\bind[ée]pendante?s?\b/i, "« indépendant »"]);
  return motifs;
}

/** Texte visible du corps (sans scripts ni styles), tel qu'une personne le lit. */
export async function texteVisible(page: Page): Promise<string> {
  return page.locator("body").innerText();
}

export function fautesDeVocabulaire(texte: string, o: OptionsVocabulaire = {}): string[] {
  const fautes: string[] = [];
  for (const [motif, raison] of motifsInterdits(o)) {
    const m = texte.match(motif);
    if (m && m.index !== undefined) {
      const debut = Math.max(0, m.index - 40);
      fautes.push(`${raison} : « …${texte.slice(debut, m.index + 40).replace(/\s+/g, " ")}… »`);
    }
  }
  return fautes;
}

export async function verifierVocabulaire(page: Page, o: OptionsVocabulaire = {}): Promise<void> {
  const fautes = fautesDeVocabulaire(await texteVisible(page), o);
  expect(fautes, `Vocabulaire public sur ${page.url()}`).toEqual([]);
}

/** Éléments de texte visibles dont la taille calculée est sous 18 px (règle de la charte). */
export async function textesSous18px(page: Page, racine = "main"): Promise<string[]> {
  return page.evaluate((racineSel) => {
    const base = document.querySelector(racineSel) ?? document.body;
    const trouves: string[] = [];
    const selecteur =
      "p, li, a, button, label, span, td, th, dd, dt, small, input, textarea, select, figcaption";
    for (const el of Array.from(base.querySelectorAll<HTMLElement>(selecteur))) {
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Seulement les éléments qui portent eux-mêmes du texte.
      const propre = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? "")
        .join("")
        .trim();
      if (!propre) continue;
      const taille = parseFloat(style.fontSize);
      if (taille < 18) trouves.push(`${taille}px « ${propre.slice(0, 50)} »`);
    }
    return trouves.slice(0, 20);
  }, racine);
}

/** Pas de défilement horizontal (mobile 390 px comme ordinateur). */
export async function verifierSansDebordement(page: Page): Promise<void> {
  const deborde = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(deborde, `Défilement horizontal sur ${page.url()}`).toBe(false);
}

/** Robots : lit l'en-tête X-Robots-Tag ET la balise meta. */
export async function robotsDe(page: Page, reponseEntete: string | null): Promise<string> {
  const meta = await page
    .locator('meta[name="robots"]')
    .first()
    .getAttribute("content")
    .catch(() => null);
  return `${reponseEntete ?? ""} ${meta ?? ""}`.toLowerCase();
}
