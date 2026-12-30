import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  // Le vrai Link ajoute la langue : une adresse déjà en /fr/ sortirait en /fr/fr/.
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => {
    if (/^\/fr(\/|$)/.test(href)) throw new Error(`langue en double : ${href}`);
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
}));

import { liensCommission, liensComprendre } from "@/features/pages-apporteurs/liens-entree";
import { PageRejoindre } from "../PageRejoindre";
import { jsonLdRejoindre } from "../jsonld";
import { composerPresenceRegions } from "@/lib/equipe/presence-par-region";
import { COMMISSION } from "@/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027";
import { FAQ_REJOINDRE, PHRASE_REGIONS } from "../contenu";

const vide = composerPresenceRegions([]);
const deux = composerPresenceRegions([
  {
    slug: "ana",
    category: "apporteur",
    showOnMap: true,
    firstName: "Ana",
    departmentCode: "38",
    afficherVille: false,
    citySlug: null,
    locationLabel: null,
  },
  {
    slug: "luc",
    category: "apporteur",
    showOnMap: true,
    firstName: "Luc",
    departmentCode: "69",
    afficherVille: true,
    citySlug: "lyon",
    locationLabel: null,
  },
]);
const rendu = (p = vide) => renderToStaticMarkup(<PageRejoindre presence={p} />);

describe("PageRejoindre", () => {
  it("carte vide : message sobre, 13 régions « place libre », aucune personne", () => {
    const h = rendu();
    expect(h).toContain("toutes les régions sont ouvertes");
    expect((h.match(/data-etat="libre"/g) ?? []).length).toBe(13);
    expect(h).not.toContain('data-etat="present"');
    expect(h).not.toContain("/fr/equipe/");
  });

  it("deux apporteurs en Auvergne-Rhône-Alpes : région « déjà présent », prénoms visibles", () => {
    const h = rendu(deux);
    expect((h.match(/data-etat="present"/g) ?? []).length).toBe(1);
    expect(h).toContain("Ana");
    expect(h).toContain("Luc · Lyon");
  });

  it("carte de référence : un point par région (lien, bouton au doigt, fiche), légende, outre-mer, zoom", () => {
    const h = rendu(deux);
    const n = (re: RegExp) => (h.match(re) ?? []).length;
    expect(n(/data-carte-france-unique=""/g)).toBe(1);
    expect(n(/data-zone-zoom=""/g)).toBe(1);
    expect(n(/data-role="region"/g)).toBe(13);
    expect(n(/data-repere-etat="present"/g)).toBe(1);
    expect(n(/data-repere-etat="libre"/g)).toBe(12);
    // Clavier et souris : un vrai lien nommé ; au doigt : un bouton de 44 px qui ouvre la petite fiche.
    expect(h).toMatch(
      /<a class="dot souris" href="\/fr\/implantations\/auvergne-rhone-alpes" aria-label="Auvergne-Rhône-Alpes : déjà présent"/,
    );
    expect(n(/class="dot tact"/g)).toBe(13);
    expect(n(/class="fiche m"/g)).toBe(13);
    expect(h).toContain('aria-label="Outre-mer"');
    for (const l of ["Déjà présent", "Place libre"]) expect(h).toContain(`${l}</li>`);
    // Compteurs : personnes et places libres, libellé entier ; jamais un nombre de régions.
    expect(h).toContain(">places libres</dt>");
    expect(rendu()).toContain(">places libres</dt>");
    // Plus aucun ancien repère : anneau pointillé non cliquable dans le dessin.
    expect(h).not.toContain('class="cfu-rep"');
  });

  it("aucun montant hors commission, ni pourcentage, « gratuit », « Grenoble », « Aucun gain garanti »", () => {
    // Texte visible seulement : la feuille de la carte (`<style>`) porte des pourcentages de mise en page.
    const h = rendu(deux)
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " ");
    // Seul montant permis : la commission de `pricing.ts`, visible et toujours « à titre indicatif ».
    expect(h).toContain(COMMISSION);
    expect(h).toContain("à titre indicatif");
    expect(h.split(COMMISSION).join(" ")).not.toMatch(/\d+\s?(€|%)/);
    expect(h).not.toMatch(/gratuit|Grenoble|Aucun gain garanti/i);
  });

  it("aucune balise <main> : le layout en porte déjà une (un seul repère main par page)", () => {
    expect(rendu()).not.toMatch(/<main[\s>]/);
  });

  it("la phrase exacte n'est présente qu'une fois", () => {
    const h = rendu().replace(/&#x27;/g, "’");
    expect(h.split(PHRASE_REGIONS).length - 1).toBe(1);
  });

  it("H1, bouton vers la candidature, aucun client", () => {
    const h = rendu();
    expect(h.replace(/<[^>]+>/g, "")).toContain("Devenez apporteur d’affaires");
    expect(h).toContain('href="/appel/apporteur?depuis=rejoindre"');
    expect(h).not.toMatch(/<script/);
  });

  it("mène aux guides ouverts de l'apport d'affaires", () => {
    const h = rendu();
    const liens = [...liensComprendre(), ...liensCommission()];
    expect(liens.length).toBeGreaterThan(0);
    for (const l of liens) expect(h).toContain(`href="${l.href}"`);
  });

  it("FAQPage = les Q/R visibles", () => {
    const h = rendu();
    for (const f of FAQ_REJOINDRE) expect(h).toContain(f.question.replace(/’/g, "’"));
    const ld = JSON.stringify(jsonLdRejoindre("fr"));
    expect(ld).toContain("FAQPage");
    for (const f of FAQ_REJOINDRE) expect(ld).toContain(f.question);
    expect(ld).not.toMatch(/salary|baseSalary|AggregateRating|Review/);
  });
});
