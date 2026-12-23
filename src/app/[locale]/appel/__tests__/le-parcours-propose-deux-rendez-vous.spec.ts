// @vitest-environment node

/**
 * Verrou — le parcours `/appel` propose DEUX rendez-vous, et chaque écran suit
 * le type choisi (chantier « Types de rendez-vous », lot L2, 2026-10-04).
 *
 * La logique (choix, repli, report, `utm_content`) est éprouvée dans
 * `server/calendly/__tests__/le-parcours-suit-le-rendez-vous-choisi.spec.ts`.
 * Ce fichier garde le CÂBLAGE des pages, qu'aucun test unitaire ne voit :
 * une page qui relirait `NEXT_PUBLIC_CALENDLY_APPEL_URL` en direct ouvrirait le
 * calendrier du type appel à qui a choisi le diagnostic — sans aucune erreur.
 *
 * Limite assumée : c'est une garde de texte. Elle ne rend pas la page ; la
 * vérification visuelle (375 px, CLS) se fait en production.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function lire(chemin: string): string {
  return readFileSync(join(process.cwd(), chemin), "utf8");
}

/** Le code sans ses commentaires : on mesure ce qui s'exécute et s'affiche. */
function sansCommentaires(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
}

const PAGE = "src/app/[locale]/appel/page.tsx";
const PARCOURS = [
  PAGE,
  "src/app/[locale]/appel/reserver/page.tsx",
  "src/app/[locale]/appel/reserver/actions.ts",
  "src/app/[locale]/appel/reporter/page.tsx",
  "src/app/[locale]/appel/reporter/actions.ts",
  "src/app/[locale]/appel/confirme/page.tsx",
  "src/app/api/internal/calendly-availability/route.ts",
] as const;

const page = sansCommentaires(lire(PAGE));

describe("🔑 /appel montre le choix, puis le bon calendrier", () => {
  it("contre-témoin : la page survit au filtre", () => {
    expect(page).toContain("AppelPage");
    expect(page.length).toBeGreaterThan(2000);
  });

  it("le paramètre `rdv` décide de l'écran", () => {
    expect(page).toContain("lireChoixRendezVous(sp[PARAM_RDV])");
    expect(page).toMatch(/choix \? \(\s*<Calendrier/);
    expect(page).toContain("<ChoixDuRendezVous");
  });

  it("🔑 UN SEUL rendez-vous gratuit (règle r10 du Brain) : la carte « premier échange gratuit », sans durée", () => {
    const diag = page.indexOf('data-cta="appel_choix_diagnostic"');
    expect(diag).toBeGreaterThan(-1);
    // Plus de carte « Échange projet » : une seule carte, un seul bouton.
    expect(page).not.toContain('data-cta="appel_choix_projet"');
    expect(page).not.toContain("Échange projet");
    expect(page.match(/data-cta="appel_choix_/g)).toHaveLength(1);
    expect(page).toContain("Un premier échange gratuit");
    expect(page).not.toContain("Diagnostic IA");
    // La durée de la carte est la promesse du site, écrite en dur : la durée lue chez
    // Calendly ne sert qu'à l'écran du calendrier.
    expect(page).toContain("Visio ou téléphone · gratuit");
    // La carte unique porte le bouton PLEIN (couleur de marque).
    const bouton = page.slice(page.lastIndexOf("<a", diag), diag + 400);
    expect(bouton).toContain("bg-terracotta");
  });

  it("un lien discret permet de changer de rendez-vous", () => {
    expect(page).toContain('data-cta="appel_changer_de_rendez_vous"');
  });

  it("le widget et la capture reçoivent l'URL RÉSOLUE et le bouton", () => {
    expect(page).toContain("calendlyUrl={resolu.url}");
    expect(page).toContain("utmContent={utmContent}");
    // Le jeton apporteur (?j=, page vidéo) s'ajoute APRÈS les paramètres du choix :
    // l'arrivée reste portée par `parametresDuChoix(choix, depuis, suivi)`.
    expect(page).toContain("parametresDuChoix(choix, depuis, suivi) +");
    expect(page).toContain("parametresDuChoix={parametresCreneau}");
    expect(page).toMatch(/<CalendlyEventCapture calendlyUrl=\{resolu\.url\}/);
    expect(page).toContain("trackingContext.utmContent = utmContentDuChoix(choix, depuis)");
  });

  it("le choix est rendu côté serveur : aucune directive client sur la page", () => {
    expect(lire(PAGE)).not.toMatch(/^["']use client["']/m);
    expect(page).not.toContain("StickyMobileCta");
  });

  it("aucune durée écrite pour le premier échange : ni 45, ni 15, 20, 30 minutes", () => {
    expect(page).not.toMatch(/\b45 ?min/);
    expect(page).not.toMatch(/\b(15|20|30) ?min/);
    expect(page).not.toMatch(/quart d'heure|demi-heure/i);
  });
});

describe("🔴 aucune page du parcours ne relit l'URL Calendly en direct", () => {
  it.each(PARCOURS)("%s passe par choix-rendez-vous", (chemin) => {
    const code = sansCommentaires(lire(chemin));
    expect(code).not.toMatch(/process\.env\.NEXT_PUBLIC_CALENDLY/);
  });

  it("le report reprogramme sur le type d'ORIGINE", () => {
    for (const chemin of [
      "src/app/[locale]/appel/reporter/page.tsx",
      "src/app/[locale]/appel/reporter/actions.ts",
    ]) {
      const code = sansCommentaires(lire(chemin));
      expect(code).toContain("urlDeReprogrammation(rdv)");
      expect(code).toContain("eventTypeUri: true");
      expect(code).toContain("typeRendezVous: true");
    }
  });

  it("le formulaire maison réserve le type choisi et envoie l'arrivée en bloc", () => {
    const actions = sansCommentaires(lire("src/app/[locale]/appel/reserver/actions.ts"));
    expect(actions).toContain("resoudreChoix(choix)");
    expect(actions).toContain("...provenanceDeLaReservation(suivi, utm, provenanceOk)");
    const pageReserver = sansCommentaires(lire("src/app/[locale]/appel/reserver/page.tsx"));
    // Le type choisi décide aussi du masquage (la visio du Tour demande la ville).
    expect(pageReserver).toMatch(/resoudreEventTypePourReservation\(resolu\.url, \{/);
    expect(pageReserver).toContain("champsCaches=");
  });
});

describe("🔑 /appel/confirme suit le type", () => {
  const confirme = sansCommentaires(lire("src/app/[locale]/appel/confirme/page.tsx"));

  it("le type vient de Calendly (URI du type), à défaut du choix transmis", () => {
    expect(confirme).toContain("classerRendezVous(");
    expect(confirme).toContain('lireChoixRendezVous(sp["rdv"])');
  });

  it("le diagnostic se prépare", () => {
    expect(confirme).toMatch(/type === "diagnostic"[\s\S]{0,200}Préparez/);
  });
});
