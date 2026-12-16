/**
 * Fiche E5 — la notice de confidentialité dit vrai sur les demandes envoyées
 * depuis la page d'un collaborateur.
 *
 * À compléter par E2 et E7b : tant que ces fiches ne sont pas fusionnées, le
 * test lit seulement le texte. E7b ajoutera `RELANCES_DEMANDE_PAGE.length === 2`
 * (étapes `j2`, `j7`) pour « au plus deux fois » ; E2 ajoutera la fonction
 * `decisionInformation` (`avecCoordonnees` faux sans SIRET) pour « sans vos
 * coordonnées ».
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { LEGAL_PAGES } from "../legal";

const ANCRE = "demandes-depuis-la-page-d-un-collaborateur";

function page() {
  return LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite");
}
function section(locale: "fr" | "en") {
  return page()?.[locale].sections.find((s) => s.anchor === ANCRE);
}
function destinataires(locale: "fr" | "en") {
  return page()?.[locale].sections.find((s) =>
    locale === "fr"
      ? s.title === "Sous-processeurs et destinataires des données"
      : s.title === "Sub-processors and data recipients",
  );
}

describe("la notice dit vrai sur les demandes des pages de collaborateurs", () => {
  it("la rubrique existe en FR et en EN, à une ancre stable", () => {
    expect(section("fr")?.title).toBe("Demandes envoyées depuis la page d'un collaborateur");
    expect(section("en")?.title).toBe("Requests sent from a network member's page");
  });

  it("elle suit la rubrique « Personnes présentées par un apporteur d'affaires »", () => {
    for (const l of ["fr", "en"] as const) {
      const anchors = page()![l].sections.map((s) => s.anchor);
      const i = anchors.indexOf("personnes-presentees-par-un-apporteur");
      expect(i).toBeGreaterThanOrEqual(0);
      expect(anchors[i + 1]).toBe(ANCRE);
    }
  });

  it("le texte FR porte les faits du mécanisme", () => {
    const t = section("fr")!.body;
    expect(t).toContain("Axion-IA.com");
    expect(t).toContain("numéro SIRET");
    expect(t).toContain("nom, téléphone, adresse e-mail, ville, nom et SIRET de l'entreprise");
    expect(t).toContain("sans vos coordonnées");
    expect(t).toContain("au plus deux fois");
    expect(t).toContain("les efface à la fin de celui-ci");
    expect(t).toContain("mesures précontractuelles");
  });

  it("le texte FR ne dit ni « apporteur d'affaires », ni « salarié », ni « représentant », ni « commercial »", () => {
    const t = section("fr")!.body;
    expect(t).not.toMatch(/apporteur d'affaires|salarié|représentant|commercial/i);
  });

  it("le miroir EN porte les mêmes faits", () => {
    const t = section("en")!.body;
    expect(t).toContain("Axion-IA.com");
    expect(t).toContain("SIRET");
    expect(t).toMatch(/at most twice/);
    expect(t).toMatch(/without your contact details/);
    expect(t).toMatch(/erase them when that contract ends/);
  });

  it("la rubrique des destinataires nomme le collaborateur, FR et EN", () => {
    expect(destinataires("fr")!.body).toContain(
      "ce collaborateur est destinataire des données décrites à la rubrique « Demandes envoyées depuis la page d'un collaborateur ».",
    );
    expect(destinataires("en")!.body).toContain(
      "that member is a recipient of the data described in the section « Requests sent from a network member's page »",
    );
  });
  it("le rappel n'est promis que s'il est demandé (case « rappel » de la page Écrire à)", () => {
    // `src/lib/equipe/ecrire-a.ts` : « Si vous avez demandé un rappel, Axion-IA.com vous appelle. »
    expect(section("fr")!.body).toContain(
      "qui vous répond et, si vous demandez à être rappelé, vous rappelle.",
    );
    expect(section("fr")!.body).not.toContain("qui vous répond et vous rappelle.");
    expect(section("en")!.body).toContain("if you ask to be called back, calls you back");
  });

  it("les relances s'arrêtent sur une suite notée par l'équipe, pas sur une réponse lue d'office", () => {
    // `relances.ts` : arrêt sur visio, « joint », « répondu ailleurs », demande classée, opposition ;
    // une réponse par e-mail de la personne n'arrête rien tant qu'elle n'est pas notée.
    const code = readFileSync(
      join(process.cwd(), "src/server/equipe/demandes/relances.ts"),
      "utf8",
    );
    for (const motif of ['"visio"', '"joint"', '"repondu_ailleurs"', '"archivee"', '"opposition"'])
      expect(code).toContain(`arret = ${motif}`);
    expect(code).toMatch(/\{ etape: "j2", joursOuvres: 2 \},\s*\{ etape: "j7", joursOuvres: 7 \}/);
    expect(section("fr")!.body).toContain(
      "Tant que l'équipe n'a pas noté de suite à votre demande (rendez-vous pris, échange au téléphone, réponse notée, demande classée)",
    );
    expect(section("fr")!.body).not.toContain("Sans réponse de votre part");
    expect(section("en")!.body).toContain("As long as the team has not recorded a follow-up");
  });
});
