/**
 * La recherche Unsplash est en anglais : un mot français ne doit jamais y partir tel quel
 * (« adapter » = chargeur électrique en anglais), et l'alt anglais d'une photo ne doit pas
 * rester sur un article français. Textes inventés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const generateMock = vi.fn();
const qualiteMock = vi.fn();
vi.mock("../../providers/unsplash", () => ({
  unsplashProvider: { generate: (...a: unknown[]) => generateMock(...a) },
  findQualityUnsplashPhoto: (...a: unknown[]) => qualiteMock(...a),
}));
vi.mock("../used-photos", () => ({
  loadUsedPhotoKeys: async () => new Set<string>(),
  makePhotoGate: () => async () => true,
}));
vi.mock("../../chaine/branchement/alt-image-io", () => ({
  altImageDescriptif: async (e: { altActuel: string }) => e.altActuel,
}));

import { altPhotoBanque } from "../alt-hero-francais";
import { injectBodyImages } from "../inject-body-images";
import { buildTopic } from "../photo-quality";
import { selectHeroImage } from "../select-hero-image";

const photo = (id: string, alt: string) => ({
  photoId: id,
  width: 1600,
  height: 1067,
  alt,
  hotlinkUrl: `https://images.unsplash.com/photo-${id}`,
  attribution: { photographer: "Jane Doe", photographerUrl: "https://unsplash.com/@jane" },
});

beforeEach(() => {
  generateMock.mockReset();
  qualiteMock.mockReset();
  process.env.UNSPLASH_ACCESS_KEY = "k";
});
afterEach(() => {
  delete process.env.UNSPLASH_ACCESS_KEY;
  delete process.env.CONTENT_IMAGES_QUALITE;
});

describe("requête et pertinence : des mots anglais seulement", () => {
  it("« adapter son offre commerciale » ne cherche pas un chargeur", () => {
    const { query, terms } = buildTopic("adapter son offre commerciale");
    expect(query).toBe("business");
    expect(terms.flatMap((t) => t.words)).not.toContain("adapter");
    expect(terms.flatMap((t) => t.words)).not.toContain("offre");
  });

  it("ni soldes ni bourse dans les requêtes de gestion", () => {
    expect(buildTopic("Adapter son offre commerciale sans brader ses prix").query).toBe(
      "business price",
    );
    expect(buildTopic("gérer son stock").query).toBe("inventory");
    expect(buildTopic("coût de revient kilométrique").query).toBe("cost mileage");
  });

  it("alt anglais non reformulé écarté malgré une espace en trop", () => {
    const alt = "white plastic 4 layer rack";
    expect(altPhotoBanque(alt, `${alt} `, "Ranger son atelier")).toBe(
      "Illustration : Ranger son atelier",
    );
  });

  it("un mot sans équivalent connu est ignoré ; aucun mot traduit = rien", () => {
    expect(buildTopic("adapter sans leur quotidien")).toEqual({ query: "", terms: [] });
  });

  it("mots identiques dans les deux langues et pluriels", () => {
    expect(buildTopic("budget transport").query).toBe("budget transport");
    expect(buildTopic("devis, factures et camions").query).toBe("estimate invoice truck");
  });

  it.each(
    "offre prix marge client fournisseur achat vente remise devis facture tresorerie stock transport camion kilometre cout saison planning equipe embauche".split(
      " ",
    ),
  )("vocabulaire de gestion traduit : %s", (mot) => {
    expect(buildTopic(mot).query).not.toBe("");
  });
});

describe.each(["true", "false"])("CONTENT_IMAGES_QUALITE=%s", (qualite) => {
  beforeEach(() => {
    process.env.CONTENT_IMAGES_QUALITE = qualite;
    generateMock.mockResolvedValue({ output: JSON.stringify(photo("a", "office")) });
    qualiteMock.mockResolvedValue(photo("a", "office"));
  });
  const requetes = (): string[] => [
    ...generateMock.mock.calls.map((c) => (c[0] as { userPrompt: string }).userPrompt),
    ...qualiteMock.mock.calls.map((c) => (c[0] as { query: string }).query),
  ];
  const entree = { jobId: "j", contentType: "guide" };

  it("en-tête : requête traduite ; rien de traduisible = pas de photo", async () => {
    await selectHeroImage({ ...entree, primaryKeyword: "adapter son offre commerciale" });
    expect(requetes()).toEqual(["business"]);
    generateMock.mockClear();
    qualiteMock.mockClear();
    expect(
      await selectHeroImage({ ...entree, primaryKeyword: "adapter son quotidien" }),
    ).toBeNull();
    expect(requetes()).toEqual([]);
  });

  it("corps : requête traduite, et alt anglais jamais repris", async () => {
    const titres = ["Début", "Adapter son offre commerciale", "Fin"];
    const corps = titres.map((t) => `<h2>${t}</h2><p>Texte.</p>`).join("");
    for (const alt of ["white adapter on green wall", "white plastic 4 layer rack"]) {
      generateMock.mockResolvedValue({ output: JSON.stringify(photo("a", alt)) });
      qualiteMock.mockResolvedValue(photo("a", alt));
      const out = await injectBodyImages(corps, { ...entree, topicHint: "offre commerciale" });
      expect(out).toContain('alt="Illustration : offre commerciale"');
      expect(out).not.toContain(alt);
    }
    expect(new Set(requetes())).toEqual(new Set(["business"]));
  });

  it("corps : rien de traduisible = pas de photo", async () => {
    const corps = "<h2>Début</h2><p>a</p><h2>Adapter son quotidien</h2><p>b</p>";
    expect(await injectBodyImages(corps, entree)).toBe(corps);
    expect(requetes()).toEqual([]);
  });
});
