/**
 * GAB-10a : `buildProductMetadata` accepte `ogType: "profile"`, `profil` et `seulementFr`.
 * Sans ces champs, la sortie est celle d'avant (instantané généré AVANT la modification).
 */
import { describe, expect, it } from "vitest";
import { buildProductMetadata } from "@/lib/seo";

const CAS = [
  {
    path: "/",
    title: "Axion-IA.com",
    description: "Formation et intégration de l'IA en entreprise.",
  },
  {
    path: "/blog/x",
    title: "Un article de blog",
    description:
      "Une description d'article assez longue pour servir de point de comparaison stable.",
  },
  {
    path: "/equipe/williams",
    title: "Williams Jullin, fondateur d'Axion-IA.com",
    description: "La page du fondateur.",
  },
] as const;

describe("pages sans champ « profil » : sortie inchangée", () => {
  for (const cas of CAS) {
    it(`instantané ${cas.path}`, async () => {
      const meta = await buildProductMetadata({ locale: "fr", ...cas });
      expect(meta).toMatchSnapshot();
    });
  }
});

describe("ogType « profile »", () => {
  const base = {
    locale: "fr" as const,
    path: "/equipe/camille",
    title: "Camille, collaboratrice Axion-IA.com à Lyon",
    description: "Camille, du réseau Axion-IA.com.",
  };

  it("émet og:type=profile et firstName seul, sans lastName", async () => {
    const meta = await buildProductMetadata({
      ...base,
      ogType: "profile",
      profil: { prenom: "Camille" },
    });
    const og = meta.openGraph as Record<string, unknown>;
    expect(og.type).toBe("profile");
    expect(og.firstName).toBe("Camille");
    expect(og).not.toHaveProperty("lastName");
  });

  it("sans « profil », aucun firstName même en type profile", async () => {
    const meta = await buildProductMetadata({ ...base, ogType: "profile" });
    expect(meta.openGraph as Record<string, unknown>).not.toHaveProperty("firstName");
  });

  it("« profil » est ignoré hors du type profile", async () => {
    const meta = await buildProductMetadata({ ...base, profil: { prenom: "Camille" } });
    expect(meta.openGraph as Record<string, unknown>).not.toHaveProperty("firstName");
  });

  it("seulementFr : jamais d'hreflang en ; sans lui, la sortie ne change pas", async () => {
    const seul = await buildProductMetadata({ ...base, seulementFr: true });
    expect(seul.alternates?.languages).not.toHaveProperty("en");
    expect(seul.alternates?.languages).toHaveProperty("fr");
    expect(seul.alternates?.languages).toHaveProperty("x-default");
    const sans = await buildProductMetadata(base);
    const faux = await buildProductMetadata({ ...base, seulementFr: false });
    expect(faux).toEqual(sans);
  });
});
