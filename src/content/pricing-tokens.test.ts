// Tests du résolveur de tokens prix (Sprint Pricing SSOT 2026-05-29).
// Les attendus sont DÉRIVÉS des helpers pricing.ts (jamais de montant en dur) :
// le test vérifie que chaque mode route vers le bon helper, pas une valeur figée
// — il reste donc vert si Will change un tarif dans la SSOT.
import { describe, it, expect, vi } from "vitest";
import { fmtNumber } from "@/lib/intl";
import {
  AUDIT_TIERS,
  INTERVENTION_TIERS,
  IMPLEMENTATION_TIERS,
  MAINTENANCE_TIERS,
  formatAmount,
  formatAmountRange,
  formatPrice,
  formatPriceWithOnsite,
  getTierById,
} from "./pricing";
import {
  hasPriceToken,
  hasLabelToken,
  resolvePriceTokens,
  resolveLabelTokens,
  resolvePriceTokensDeep,
  PRICE_TOKEN_REGISTRY,
} from "./pricing-tokens";

const flash = getTierById(AUDIT_TIERS, "audit-flash");
const cible = getTierById(AUDIT_TIERS, "audit-cible");
const conference = getTierById(INTERVENTION_TIERS, "intervention-conference");
const maintenance = getTierById(MAINTENANCE_TIERS, "maintenance-standard");
// Will 2026-06-03 — les tiers audit sont passés en « à partir de » (sans borne
// haute). Pour tester le mode `range`, on utilise impl-poc qui garde une vraie
// fourchette (990–4 900 €).
const poc = getTierById(IMPLEMENTATION_TIERS, "impl-poc");

/**
 * R7 (08/11/2026) : les jetons sont MASQUÉS par défaut (« sur devis »), sauf la Journée IA.
 * Ces tests vérifient la MÉCANIQUE de formatage de la grille, donc en rendu brut ; le
 * masquage est verrouillé par `src/content/__tests__/prix-publics-masques.spec.ts`.
 */
const BRUT = { masquer: false } as const;

describe("hasPriceToken", () => {
  it("détecte un token, ignore le texte sans token", () => {
    expect(hasPriceToken("prix : {{price:audit-flash}}")).toBe(true);
    expect(hasPriceToken("aucun prix ici")).toBe(false);
  });
});

describe("resolvePriceTokens — modes", () => {
  it("full (défaut) → formatPrice", () => {
    expect(resolvePriceTokens("{{price:audit-flash}}", "fr", BRUT)).toBe(formatPrice(flash, "fr"));
    expect(resolvePriceTokens("{{price:audit-flash|full}}", "fr", BRUT)).toBe(
      formatPrice(flash, "fr"),
    );
  });

  it("flat → formatAmount du priceFlat", () => {
    expect(resolvePriceTokens("{{price:audit-flash|flat}}", "fr", BRUT)).toBe(
      formatAmount(flash.priceFlat!, "fr"),
    );
  });

  it("onsite → formatPriceWithOnsite", () => {
    expect(resolvePriceTokens("{{price:audit-flash|onsite}}", "fr", BRUT)).toBe(
      formatPriceWithOnsite(flash, "fr"),
    );
  });

  it("range → formatAmountRange des bornes", () => {
    expect(resolvePriceTokens("{{price:impl-poc|range}}", "fr", BRUT)).toBe(
      formatAmountRange(poc.priceMin!, poc.priceMax!, "fr"),
    );
  });

  it("from → « À partir de » + prix d'entrée", () => {
    expect(resolvePriceTokens("{{price:audit-cible|from}}", "fr", BRUT)).toBe(
      `À partir de ${formatAmount(cible.priceMin!, "fr")}`,
    );
  });

  it("entry → montant d'entrée brut formaté", () => {
    expect(resolvePriceTokens("{{price:audit-cible|entry}}", "fr", BRUT)).toBe(
      formatAmount(cible.priceMin!, "fr"),
    );
  });

  it("compact → montant sans « HT » (tier flat et sous-tier)", () => {
    expect(resolvePriceTokens("{{price:audit-flash|compact}}", "fr", BRUT)).toBe(
      formatAmount(flash.priceFlat!, "fr", { compact: true }),
    );
    expect(resolvePriceTokens("{{price:audit-cible-solo|compact}}", "fr", BRUT)).toBe(
      formatAmount(getTierById(AUDIT_TIERS, "audit-cible").priceMin!, "fr", { compact: true }),
    );
  });

  it("num → nombre seul sans devise (1er membre d'un range « entre X et … »)", () => {
    expect(resolvePriceTokens("{{price:audit-cible-solo|num}}", "fr", BRUT)).toBe(
      fmtNumber(getTierById(AUDIT_TIERS, "audit-cible").priceMin!, "fr"),
    );
    expect(
      resolvePriceTokens("entre {{price:audit-cible-solo|num}} et X", "fr", BRUT),
    ).not.toContain("€");
  });

  it("tier onQuote → « Sur devis » / « On request »", () => {
    expect(resolvePriceTokens("{{price:intervention-conference}}", "fr", BRUT)).toBe(
      formatPrice(conference, "fr"),
    );
    expect(resolvePriceTokens("{{price:intervention-conference|from}}", "fr", BRUT)).toBe(
      "Sur devis",
    );
    expect(resolvePriceTokens("{{price:intervention-conference|from}}", "en", BRUT)).toBe(
      "On request",
    );
  });

  it("récurrence préservée (maintenance /mois)", () => {
    expect(resolvePriceTokens("{{price:maintenance-standard}}", "fr", BRUT)).toBe(
      formatPrice(maintenance, "fr"),
    );
  });

  it("sous-tier → formatAmount du priceFlat du sous-tier", () => {
    const standard = PRICE_TOKEN_REGISTRY.get("essentielle-standard");
    expect(standard).toBeDefined();
    if (standard?.kind === "subTier") {
      expect(resolvePriceTokens("{{price:essentielle-standard}}", "fr", BRUT)).toBe(
        formatAmount(standard.subTier.priceFlat, "fr"),
      );
    }
  });

  it("locale EN respectée", () => {
    expect(resolvePriceTokens("{{price:audit-flash}}", "en", BRUT)).toBe(formatPrice(flash, "en"));
  });

  it("plusieurs tokens dans une phrase", () => {
    const out = resolvePriceTokens(
      "Audit dès {{price:audit-flash|flat}}, coaching {{price:intervention-dirigeants|flat}}.",
      "fr",
      BRUT,
    );
    expect(out).toContain(formatAmount(flash.priceFlat!, "fr"));
    expect(out).not.toContain("{{price:");
  });
});

describe("resolvePriceTokens — robustesse", () => {
  it("token à tier inconnu : laissé en l'état + warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(resolvePriceTokens("{{price:tier-inexistant}}", "fr", BRUT)).toBe(
      "{{price:tier-inexistant}}",
    );
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("mode inconnu : laissé en l'état + warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(resolvePriceTokens("{{price:audit-flash|bogus}}", "fr", BRUT)).toBe(
      "{{price:audit-flash|bogus}}",
    );
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("texte sans token renvoyé inchangé", () => {
    expect(resolvePriceTokens("aucun prix", "fr", BRUT)).toBe("aucun prix");
  });
});

describe("resolvePriceTokensDeep", () => {
  it("résout récursivement string / array / objet, conserve la structure", () => {
    const input = {
      title: "Offre",
      price: "{{price:audit-flash|flat}}",
      nested: { faq: ["Q ?", "Tarif {{price:impl-poc|range}}."] },
      keep: 42,
    };
    const out = resolvePriceTokensDeep(input, "fr", BRUT);
    expect(out.title).toBe("Offre");
    expect(out.price).toBe(formatAmount(flash.priceFlat!, "fr"));
    expect(out.nested.faq[1]).toContain(formatAmountRange(poc.priceMin!, poc.priceMax!, "fr"));
    expect(out.keep).toBe(42);
    // immutabilité : l'entrée n'est pas mutée
    expect(input.price).toBe("{{price:audit-flash|flat}}");
  });

  it("résout aussi les tokens {{label:…}} dans la prose profonde", () => {
    const dirigeants = getTierById(INTERVENTION_TIERS, "intervention-dirigeants");
    const out = resolvePriceTokensDeep(
      { phrase: "le format {{label:intervention-dirigeants}}" },
      "fr",
    );
    expect(out.phrase).toBe(`le format ${dirigeants.labelFr}`);
  });
});

describe("resolveLabelTokens", () => {
  it("détecte un token label, ignore le texte sans token", () => {
    expect(hasLabelToken("format {{label:intervention-dirigeants}}")).toBe(true);
    expect(hasLabelToken("aucun label ici")).toBe(false);
  });

  it("résout vers le labelFr SSOT du tier (reste vert si Will renomme)", () => {
    const dirigeants = getTierById(INTERVENTION_TIERS, "intervention-dirigeants");
    expect(resolveLabelTokens("{{label:intervention-dirigeants}}", "fr")).toBe(dirigeants.labelFr);
  });

  it("id inconnu → token laissé en l'état", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(resolveLabelTokens("{{label:tier-inexistant}}", "fr")).toBe("{{label:tier-inexistant}}");
    warn.mockRestore();
  });
});

describe("resolvePriceTokens — « HT » répété après le jeton", () => {
  const prix = resolvePriceTokens("{{price:journee-ia|flat}}");

  it.each([
    ["({{price:journee-ia|flat}}, HT, TVA en sus)", `(${prix}, TVA en sus)`],
    ["{{price:journee-ia|flat}} (HT, TVA en sus)", `${prix} (TVA en sus)`],
    ["{{price:journee-ia|flat}} (HT).", `${prix}.`],
    ["{{price:journee-ia|flat}} HT.", `${prix}.`],
    ["{{price:journee-ia|flat}}, TVA en sus", `${prix}, TVA en sus`],
  ])("%s", (source, attendu) => {
    expect(prix).toMatch(/€ HT$/);
    expect(resolvePriceTokens(source)).toBe(attendu);
  });
});
