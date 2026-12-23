/**
 * H10 (plan exploration robots) — une seule adresse de réservation : `/appel`.
 *
 * Les boutons génériques ne portent plus `?depuis=` (les fiches collaborateur le gardent : il part dans `utm_term`) : l'emplacement part dans un événement Plausible
 * « Appel clic » (classes `plausible-event-*`, extension tagged-events déjà chargée : aucun
 * JavaScript ajouté). Les anciennes adresses continuent de fonctionner (lecture de
 * `?depuis=` dans `appel/page.tsx`).
 *
 * Mutation qui rougit : remettre `/appel?depuis=…` dans un bouton listé, retirer la lecture
 * de `depuis` côté page, ou laisser passer un repère non nettoyé dans la classe.
 */
import { depuisEquipe } from "@/lib/equipe/reponse-courte";
import { slugDeLaPageDeOrigine } from "@/server/calendly/origine-page";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { classeEvenementAppel } from "@/lib/appel/evenement-appel";

const lire = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const BOUTONS = [
  "src/components/nav/Header.tsx",
  "src/components/nav/Footer.tsx",
  "src/components/nav/v2027/HeaderV2027.tsx",
  "src/components/nav/v2027/FooterV2027.tsx",
  "src/components/services/audit/AuditHero.tsx",
  "src/components/services/implementation/ImplementationContactBand.tsx",
  "src/components/forms/UnifiedContactForm.tsx",
  "src/app/[locale]/page.tsx",
  "src/app/[locale]/un-a-un/page.tsx",
  "src/app/[locale]/formations/page.tsx",
  "src/app/[locale]/equipe/page.tsx",
];

describe("H10 — classeEvenementAppel", () => {
  it("pose l'événement « Appel clic » et la propriété depuis", () => {
    expect(classeEvenementAppel("entete-mobile")).toBe(
      "plausible-event-name=Appel+clic plausible-event-depuis=entete-mobile",
    );
  });
  it("ne produit aucune classe pour un repère invalide (pas d'injection)", () => {
    for (const v of ["", "A B", "x y", 'a"b', "-x", "é", "a".repeat(61), "x onclick=1"]) {
      expect(classeEvenementAppel(v)).toBe("");
    }
  });
});

describe("H10 — plus de ?depuis= sur les boutons vers /appel", () => {
  for (const f of BOUTONS) {
    it(`${f} : aucun lien /appel?depuis=`, () => {
      const src = lire(f);
      expect(src).not.toMatch(/\/appel\?depuis=/);
      expect(src).not.toMatch(/pathname:\s*ROUTES\.appel,\s*query:\s*\{\s*depuis/);
    });
  }
  it("le Header porte l'événement sur ses liens d'appel", () => {
    expect(lire("src/components/nav/Header.tsx")).toContain(
      "plausible-event-name=Appel+clic plausible-event-depuis=entete ",
    );
  });
});

describe("H10 — le header v2027 porte l'événement et reste sur la même adresse", () => {
  it("la classe vient du helper, pour l'en-tête et le menu téléphone, et le pied pour le pied", () => {
    const entete = lire("src/components/nav/v2027/HeaderV2027.tsx");
    for (const depuis of ["entete", "entete-mobile"])
      expect(entete).toContain(`classeEvenementAppel("${depuis}")`);
    expect(lire("src/components/nav/v2027/FooterV2027.tsx")).toContain(
      'classeEvenementAppel("pied")',
    );
  });
});

describe("H10 — les anciennes adresses restent servies", () => {
  it("la page /appel lit toujours ?depuis=", () => {
    const src = lire("src/app/[locale]/appel/page.tsx");
    expect(src).toMatch(/PARAM_DEPUIS|lireDepuis/);
  });
  it("aucun JavaScript ajouté : pas de onClick dans le helper", () => {
    expect(lire("src/lib/appel/evenement-appel.ts")).not.toMatch(
      /onClick|addEventListener|plausible\(/,
    );
  });
});

describe("H10 — les fiches collaborateur gardent ?depuis= (rattachement E8a/E8b)", () => {
  it("le bouton d'appel d'une fiche porte toujours /appel?depuis=equipe-<slug>", () => {
    expect(lire("src/components/equipe/ActionsFiche.tsx")).toContain("/appel?depuis=${depuis}");
  });
  it("trajet fiche → utm_term → slugDeLaPageDeOrigine", () => {
    // `appel/page.tsx` envoie `depuis` dans `utm_term` ; la console relit ce même repère.
    expect(depuisEquipe("marie-lyon")).toBe("equipe-marie-lyon");
    expect(slugDeLaPageDeOrigine({ utmTerm: depuisEquipe("marie-lyon"), utmContent: null })).toBe(
      "marie-lyon",
    );
  });
});
