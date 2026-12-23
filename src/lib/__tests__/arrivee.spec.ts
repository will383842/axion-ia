// @vitest-environment node

/**
 * C7a — la page et le canal d'arrivée, posés SEULEMENT après « Accepter » et SEULEMENT si
 * l'interrupteur `PROSPECTS_ARRIVEE_ENABLED` est allumé. Ce fichier garde les fonctions pures :
 * forme du chemin, réduction du référent à son hôte, canal, premier contact.
 */
import { describe, expect, it } from "vitest";
import { arriveeActive, hoteSeul, normaliserCheminArrivee } from "../arrivee";
import { canalDepuisReferent, construireArrivee } from "../arrivee-canal";
import { deserializeArrivee, serializeUtmCookie } from "../utm";

describe("interrupteur PROSPECTS_ARRIVEE_ENABLED", () => {
  it("éteint par défaut ; seul « true » exact l'allume", () => {
    expect(arriveeActive({})).toBe(false);
    expect(arriveeActive({ PROSPECTS_ARRIVEE_ENABLED: "1" })).toBe(false);
    expect(arriveeActive({ PROSPECTS_ARRIVEE_ENABLED: "TRUE" })).toBe(false);
    expect(arriveeActive({ PROSPECTS_ARRIVEE_ENABLED: "true" })).toBe(true);
  });
});

describe("pa — un chemin public de forme stricte, borné à 300", () => {
  it.each(["/", "/fr", "/fr/appel", "/fr/blog/un-article-2026", "/fr/a-propos/"])(
    "accepte %s",
    (p) => expect(normaliserCheminArrivee(p)).toBe(p),
  );
  it.each([
    "fr/appel",
    "//evil.com/x",
    "https://axion-ia.com/fr",
    "/fr/appel?utm_source=x",
    "/fr/appel#ancre",
    "/fr/../admin",
    "/fr/%40mail",
    "/fr/jean@exemple.fr",
    "/fr/a b",
    "/api/utm-consent",
    "/" + "a".repeat(300),
    "",
    42,
    null,
    undefined,
    { a: 1 },
  ])("rejette %j", (p) => expect(normaliserCheminArrivee(p)).toBeNull());
  it("accepte exactement 300 caractères", () => {
    const p = "/" + "a".repeat(299);
    expect(normaliserCheminArrivee(p)).toBe(p);
  });
});

describe("rh — réduit à l'hôte, jamais l'adresse entière", () => {
  it("garde l'hôte seul d'une adresse complète", () => {
    expect(hoteSeul("https://www.google.com/search?q=mon+nom+secret#x")).toBe("www.google.com");
  });
  it("accepte un hôte nu, en minuscules", () => {
    expect(hoteSeul("Chatgpt.COM")).toBe("chatgpt.com");
  });
  it.each(["", "   ", "javascript:alert(1)", "a b", "x".repeat(300) + ".com", 12, null])(
    "rejette %j",
    (v) => expect(hoteSeul(v)).toBeNull(),
  );
});

describe("ca — le canal, par la classification de la page Sources du site", () => {
  it.each([
    ["www.google.com", "google"],
    ["www.google.fr", "google"],
    ["www.bing.com", "bing"],
    ["chatgpt.com", "ia"],
    ["perplexity.ai", "ia"],
    ["linkedin.com", "autre"],
    ["axion-ia.com", "direct"],
    ["www.axion-ia.com", "direct"],
    [null, "direct"],
  ])("%s → %s", (h, c) => expect(canalDepuisReferent(h, "axion-ia.com")).toBe(c));
});

describe("construireArrivee — {pa, ca, le}", () => {
  const maintenant = new Date("2026-12-07T10:00:00Z");
  it("compose pa, ca et le (jour AAAA-MM-JJ)", () => {
    expect(
      construireArrivee(
        { pa: "/fr/blog/x", rh: "https://www.google.com/search?q=secret" },
        "axion-ia.com",
        maintenant,
      ),
    ).toEqual({ pa: "/fr/blog/x", ca: "google", le: "2026-12-07" });
  });
  it("un pa hors forme : aucune arrivée (rien n'est écrit)", () => {
    expect(
      construireArrivee({ pa: "/fr/appel?x=1", rh: "google.com" }, "axion-ia.com", maintenant),
    ).toBeNull();
  });
  it("sans rh : canal direct", () => {
    expect(construireArrivee({ pa: "/fr" }, "axion-ia.com", maintenant)?.ca).toBe("direct");
  });
  it("ne contient jamais l'URL du référent", () => {
    const a = construireArrivee(
      { pa: "/fr", rh: "https://www.google.com/search?q=secret" },
      "axion-ia.com",
      maintenant,
    );
    expect(JSON.stringify(a)).not.toMatch(/secret|search/);
  });
});

describe("le cookie v2 porte l'arrivée, et la relit bornée à 30 jours", () => {
  const arrivee = { pa: "/fr/appel", ca: "google", le: "2026-12-07" } as const;
  it("aller-retour", () => {
    const v = serializeUtmCookie({ utm_source: "x" }, arrivee);
    expect(deserializeArrivee(v, new Date("2026-12-20T00:00:00Z"))).toEqual(arrivee);
  });
  it("une arrivée de plus de 30 jours est ignorée (le premier contact est périmé)", () => {
    const v = serializeUtmCookie({}, arrivee);
    expect(deserializeArrivee(v, new Date("2027-01-07T00:00:00Z"))).toBeNull();
  });
  it("une valeur bricolée (pa hors forme) est ignorée", () => {
    const v = serializeUtmCookie({}, { pa: "https://evil.com", ca: "google", le: "2026-12-07" });
    expect(deserializeArrivee(v, new Date("2026-12-08T00:00:00Z"))).toBeNull();
  });
  it("un cookie sans arrivée en rend null", () => {
    expect(deserializeArrivee(serializeUtmCookie({ utm_source: "x" }), new Date())).toBeNull();
  });
});
