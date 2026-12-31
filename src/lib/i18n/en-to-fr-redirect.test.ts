import { describe, it, expect } from "vitest";
import { mapEnToFr } from "./en-to-fr-redirect";

// Audit GSC 5xx 2026-05-18 — lock du mapping EN→FR pour les routes parameterized
// où FR ≠ EN. Sans mapping explicite, le fallback `/en → /fr` envoie vers une
// URL FR inexistante (catchall soft 404). Ce test verrouille les mappings de
// toutes les URLs observées dans GSC + le full surface des slugs déclarés
// dans `src/i18n/routing.ts`.
describe("mapEnToFr", () => {
  describe("équipe — hub et fiches", () => {
    it("/en/team → /fr/equipe", () => {
      expect(mapEnToFr("/en/team")).toBe("/fr/equipe");
    });
    it("/en/team/williams → /fr/equipe/williams", () => {
      expect(mapEnToFr("/en/team/williams")).toBe("/fr/equipe/williams");
    });
  });

  describe("audit — sous-routes FR ≠ EN", () => {
    it("/en/audit/strategic-pme → /fr/audit/strategique-pme", () => {
      expect(mapEnToFr("/en/audit/strategic-pme")).toBe("/fr/audit/strategique-pme");
    });
    it("/en/audit/strategic-eti (niveau retiré) → /fr/audit", () => {
      expect(mapEnToFr("/en/audit/strategic-eti")).toBe("/fr/audit");
    });
    it("/en/audit/targeted → /fr/audit/cible", () => {
      expect(mapEnToFr("/en/audit/targeted")).toBe("/fr/audit/cible");
    });
    it("/en/audit/request → /fr/audit/demande", () => {
      expect(mapEnToFr("/en/audit/request")).toBe("/fr/audit/demande");
    });
    it("/en/audit/flash → /fr/audit/flash (slug identique, fallback)", () => {
      expect(mapEnToFr("/en/audit/flash")).toBe("/fr/audit/flash");
    });
  });

  describe("interventions — formations collectives (4 paliers)", () => {
    it("/en/interventions/team-trainings → /fr/interventions/collectives", () => {
      expect(mapEnToFr("/en/interventions/team-trainings")).toBe("/fr/interventions/collectives");
    });
    it("/en/interventions/team-trainings/4h → /fr/interventions/collectives/4h", () => {
      expect(mapEnToFr("/en/interventions/team-trainings/4h")).toBe(
        "/fr/interventions/collectives/4h",
      );
    });
    it("/en/interventions/team-trainings/1-day → /fr/interventions/collectives/1-jour", () => {
      expect(mapEnToFr("/en/interventions/team-trainings/1-day")).toBe(
        "/fr/interventions/collectives/1-jour",
      );
    });
    it("/en/interventions/team-trainings/2-days → /fr/interventions/collectives/2-jours", () => {
      expect(mapEnToFr("/en/interventions/team-trainings/2-days")).toBe(
        "/fr/interventions/collectives/2-jours",
      );
    });
    it("/en/interventions/team-trainings/3-days-plus → /fr/interventions/collectives/3-jours-plus", () => {
      expect(mapEnToFr("/en/interventions/team-trainings/3-days-plus")).toBe(
        "/fr/interventions/collectives/3-jours-plus",
      );
    });
  });

  describe("interventions — coaching individuel + autres slugs FR ≠ EN", () => {
    it("/en/interventions/discovery-coaching → /fr/interventions/coaching-decouverte", () => {
      expect(mapEnToFr("/en/interventions/discovery-coaching")).toBe(
        "/fr/interventions/coaching-decouverte",
      );
    });
    it("/en/interventions/advanced-coaching → /fr/interventions/coaching-avance", () => {
      expect(mapEnToFr("/en/interventions/advanced-coaching")).toBe(
        "/fr/interventions/coaching-avance",
      );
    });
    it("/en/interventions/individual → /fr/interventions/individuel", () => {
      expect(mapEnToFr("/en/interventions/individual")).toBe("/fr/interventions/individuel");
    });
    it("/en/interventions/essential → /fr/interventions/essentielle", () => {
      expect(mapEnToFr("/en/interventions/essential")).toBe("/fr/interventions/essentielle");
    });
    it("/en/interventions/deep-dive → /fr/interventions/approfondie", () => {
      expect(mapEnToFr("/en/interventions/deep-dive")).toBe("/fr/interventions/approfondie");
    });
    it("/en/interventions/executives → /fr/interventions/dirigeants", () => {
      expect(mapEnToFr("/en/interventions/executives")).toBe("/fr/interventions/dirigeants");
    });
    it("/en/interventions/executive-productivity → /fr/interventions/dirigeant-productivite", () => {
      expect(mapEnToFr("/en/interventions/executive-productivity")).toBe(
        "/fr/interventions/dirigeant-productivite",
      );
    });
    it("/en/interventions/executive-strategic-vision → /fr/interventions/dirigeant-vision-strategique", () => {
      expect(mapEnToFr("/en/interventions/executive-strategic-vision")).toBe(
        "/fr/interventions/dirigeant-vision-strategique",
      );
    });
    it("/en/interventions/claude-executive → /fr/interventions/dirigeant-vision-strategique (Claude retiré)", () => {
      expect(mapEnToFr("/en/interventions/claude-executive")).toBe(
        "/fr/interventions/dirigeant-vision-strategique",
      );
    });
    it("/en/interventions/claude-implementation-individual → /fr/interventions/coaching-decouverte (Claude retiré)", () => {
      expect(mapEnToFr("/en/interventions/claude-implementation-individual")).toBe(
        "/fr/interventions/coaching-decouverte",
      );
    });
    it("/en/interventions/save-time → /fr/interventions/gagner-du-temps", () => {
      expect(mapEnToFr("/en/interventions/save-time")).toBe("/fr/interventions/gagner-du-temps");
    });
    it("/en/interventions/ai-express-kickoff → /fr/interventions/demarrage-ia-express", () => {
      expect(mapEnToFr("/en/interventions/ai-express-kickoff")).toBe(
        "/fr/interventions/demarrage-ia-express",
      );
    });
    it("/en/interventions/request → /fr/interventions/demande", () => {
      expect(mapEnToFr("/en/interventions/request")).toBe("/fr/interventions/demande");
    });
  });

  describe("implementation — slugs FR ≠ EN", () => {
    it("/en/implementation/custom-ai → /fr/implementation/ia-custom", () => {
      expect(mapEnToFr("/en/implementation/custom-ai")).toBe("/fr/implementation/ia-custom");
    });
    it("/en/implementation/processes → /fr/implementation/processus", () => {
      expect(mapEnToFr("/en/implementation/processes")).toBe("/fr/implementation/processus");
    });
    it("/en/implementation/structuring → /fr/implementation/structuration", () => {
      expect(mapEnToFr("/en/implementation/structuring")).toBe("/fr/implementation/structuration");
    });
    it("/en/implementation/by-technology → /fr/implementation/par-techno", () => {
      expect(mapEnToFr("/en/implementation/by-technology")).toBe("/fr/implementation/par-techno");
    });
    it("/en/implementation/by-function/sales → /fr/implementation/par-fonction/sales", () => {
      expect(mapEnToFr("/en/implementation/by-function/sales")).toBe(
        "/fr/implementation/par-fonction/sales",
      );
    });
    it("/en/implementation/chatbot → /fr/implementation/chatbot (identique, fallback)", () => {
      expect(mapEnToFr("/en/implementation/chatbot")).toBe("/fr/implementation/chatbot");
    });
  });

  describe("case-studies — un seul saut vers la liste /fr/cas-concrets", () => {
    it.each([
      "/en/case-studies",
      "/en/case-studies/juridique",
      "/en/case-studies/industry/juridique",
    ])("%s → /fr/cas-concrets", (chemin) => {
      expect(mapEnToFr(chemin)).toBe("/fr/cas-concrets");
    });
  });

  describe("help — sous-route /category/ vs /categorie/", () => {
    it("/en/help → /fr/centre-aide", () => {
      expect(mapEnToFr("/en/help")).toBe("/fr/centre-aide");
    });
    it("/en/help/perimetre-audit-ia → /fr/centre-aide/perimetre-audit-ia", () => {
      expect(mapEnToFr("/en/help/perimetre-audit-ia")).toBe("/fr/centre-aide/perimetre-audit-ia");
    });
    it("/en/help/category/audit → /fr/centre-aide/categorie/audit", () => {
      expect(mapEnToFr("/en/help/category/audit")).toBe("/fr/centre-aide/categorie/audit");
    });
  });

  describe("autres routes FR ≠ EN", () => {
    it("/en/about → /fr/a-propos", () => {
      expect(mapEnToFr("/en/about")).toBe("/fr/a-propos");
    });
    it("/en/travel-policy → /fr/politique-deplacement", () => {
      expect(mapEnToFr("/en/travel-policy")).toBe("/fr/politique-deplacement");
    });
    it("/en/locations/normandie → /fr/implantations/normandie", () => {
      expect(mapEnToFr("/en/locations/normandie")).toBe("/fr/implantations/normandie");
    });
    it("/en/gallery → /fr/galerie", () => {
      expect(mapEnToFr("/en/gallery")).toBe("/fr/galerie");
    });
  });

  describe("blog/category — hub + slug (FR ≠ EN, 2026-06-24)", () => {
    it("/en/blog/category (hub, sans slash) → /fr/blog/categorie", () => {
      expect(mapEnToFr("/en/blog/category")).toBe("/fr/blog/categorie");
    });
    it("/en/blog/category/blog-formations-ia → /fr/blog/categorie/blog-formations-ia", () => {
      expect(mapEnToFr("/en/blog/category/blog-formations-ia")).toBe(
        "/fr/blog/categorie/blog-formations-ia",
      );
    });
  });

  // Audit GEO/AEO 2026-08-14 — GEO-060. `mapEnToFr` matchait par
  // `startsWith` NU : `/en/book-a-call` (pathname EN canonique de `/appel`,
  // cf. `routing.ts:277`) matchait l'entrée `/en/book` et produisait
  // `/fr/appel` + `-a-call` = `/fr/appel-a-call` → 404 terminal, alimenté par
  // la règle next.config `/en/book` → 308 → `/en/book-a-call`.
  describe("frontière de segment — collision de préfixe (GEO-060)", () => {
    it("/en/book-a-call → /fr/appel (et surtout PAS /fr/appel-a-call)", () => {
      expect(mapEnToFr("/en/book-a-call")).toBe("/fr/appel");
    });
    it("/en/book → /fr/appel", () => {
      expect(mapEnToFr("/en/book")).toBe("/fr/appel");
    });
    it("aucune cible ne concatène un suffixe au slug FR", () => {
      for (const p of ["/en/book-a-call", "/en/book", "/en/booking/tok123/cancel"]) {
        expect(mapEnToFr(p)).not.toBe("/fr/appel-a-call");
        expect(mapEnToFr(p)).not.toContain("/fr/appeling");
      }
    });
    // `/booking/[token]/cancel` + `/reschedule` (routing.ts:107-113) partagent
    // le préfixe `book` : sans frontière de segment ils devenaient
    // `/fr/appeling/<token>/cancel`.
    it("/en/booking/<token>/cancel → /fr/booking/<token>/cancel (slug identique)", () => {
      expect(mapEnToFr("/en/booking/abc123/cancel")).toBe("/fr/booking/abc123/cancel");
    });
    it("/en/booking/<token>/reschedule → /fr/booking/<token>/reschedule", () => {
      expect(mapEnToFr("/en/booking/abc123/reschedule")).toBe("/fr/booking/abc123/reschedule");
    });
    // Non-régression de la borne : les enfants légitimes des entrées SANS
    // slash final doivent continuer à matcher (`<préfixe>/…`).
    it("les enfants légitimes matchent toujours (/en/help/x, /en/gallery/x)", () => {
      expect(mapEnToFr("/en/help/x")).toBe("/fr/centre-aide/x");
      expect(mapEnToFr("/en/gallery/x")).toBe("/fr/galerie/x");
      expect(mapEnToFr("/en/one-to-one/by-city/lyon")).toBe("/fr/un-a-un/par-ville/lyon");
    });
  });

  describe("fallback — slugs identiques FR/EN (swap préfixe seulement)", () => {
    it("/en/blog → /fr/blog", () => {
      expect(mapEnToFr("/en/blog")).toBe("/fr/blog");
    });
    it("/en/blog/tag/methodologie → /fr/blog/tag/methodologie", () => {
      expect(mapEnToFr("/en/blog/tag/methodologie")).toBe("/fr/blog/tag/methodologie");
    });
    it("/en/contact → /fr/contact", () => {
      expect(mapEnToFr("/en/contact")).toBe("/fr/contact");
    });
    it("/en → /fr", () => {
      expect(mapEnToFr("/en")).toBe("/fr");
    });
  });

  // S1 (404) — traduction dérivée de `routing.pathnames`.
  describe("S1 — chemins EN qui partaient en 404", () => {
    it.each([
      ["/en/careers", "/fr/carrieres"],
      ["/en/careers/x/apply", "/fr/carrieres/x/postuler"],
      ["/en/careers/widget", "/fr/carrieres/widget"],
      ["/en/team/x", "/fr/equipe/x"],
      ["/en/books", "/fr/livres"],
      ["/en/books/y", "/fr/livres/y"],
      ["/en/implementation/by-function", "/fr/implementation/par-fonction"],
      ["/en/gallery/x/download", "/fr/galerie/x/telecharger"],
      ["/en/formations/by-city/lyon", "/fr/formations/par-ville/lyon"],
    ])("%s → %s", (en, fr) => {
      expect(mapEnToFr(en)).toBe(fr);
    });
    it("la page des prix n'est pas touchée par la dérivation", () => {
      expect(mapEnToFr("/en/pricing")).toBe("/fr/pricing");
    });
  });
});

describe("accueils anglais sans page française équivalente", () => {
  const hubs = [
    ["/en/formations/by-city", "/fr/formations"],
    ["/en/interventions/by-city", "/fr/formations"],
    ["/en/audit/by-city", "/fr/audit"],
    ["/en/implementation/by-city", "/fr/implementation"],
    ["/en/one-to-one/by-city", "/fr/un-a-un"],
    ["/en/help/category", "/fr/centre-aide"],
  ] as const;

  it.each(hubs)("%s → %s, avec et sans barre finale", (en, fr) => {
    expect(mapEnToFr(en)).toBe(fr);
    expect(mapEnToFr(`${en}/`)).toBe(fr);
  });

  // La correspondance est exacte : les sous-chemins gardent leur règle.
  it.each([
    ["/en/audit/by-city/lyon", "/fr/audit/par-ville/lyon"],
    ["/en/formations/by-city/lyon", "/fr/formations/par-ville/lyon"],
    ["/en/one-to-one/by-city/lyon", "/fr/un-a-un/par-ville/lyon"],
    ["/en/help/category/audit", "/fr/centre-aide/categorie/audit"],
    ["/en/videos/theme/x", "/fr/videos/theme/x"],
    ["/en/booking/abc/cancel", "/fr/booking/abc/cancel"],
  ])("sous-chemin inchangé : %s → %s", (en, fr) => {
    expect(mapEnToFr(en)).toBe(fr);
  });
});
