import { describe, expect, it } from "vitest";

import { marqueLegale2027 } from "../meta-legal";

describe("marqueLegale2027 : marque « Axion-IA.com » dans les balises des pages légales", () => {
  it("réécrit le suffixe du titre et le nom de marque des descriptions", () => {
    const m = marqueLegale2027({
      title: "Politique de cookies · Axion-IA",
      description: "Quelles données Axion-IA collecte, et pourquoi.",
      openGraph: { title: "Cookies · Axion-IA", description: "Axion-IA vous explique." },
      twitter: { title: "Cookies · Axion-IA", description: "Axion-IA." },
    });
    expect(m.title).toBe("Politique de cookies · Axion-IA.com");
    expect(m.description).toBe("Quelles données Axion-IA.com collecte, et pourquoi.");
    expect(m.openGraph?.title).toBe("Cookies · Axion-IA.com");
    expect(m.twitter?.description).toBe("Axion-IA.com.");
  });

  it("ne double jamais « .com » et laisse l'adresse du site intacte", () => {
    const m = marqueLegale2027({
      title: { absolute: "Mentions · Axion-IA.com" },
      description: "Axion-IA.com et axion-ia.com ; contact@axion-ia.com.",
    });
    expect(m.title).toEqual({ absolute: "Mentions · Axion-IA.com" });
    expect(m.description).toBe("Axion-IA.com et axion-ia.com ; contact@axion-ia.com.");
  });
});
