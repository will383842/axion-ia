import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMemberType: { findMany: h.findMany } } }));

import { TEAM_CATEGORIES } from "../donnees/categories";
import {
  FAQ_HUB_MAX,
  FORMES_TYPE,
  JETONS_TYPE,
  faqHubSchema,
  lireTypesCollaborateur,
  typesDeRepli,
  typeParHubSlug,
  viderCacheTypesCollaborateur,
} from "../types-collaborateur";

const ligne = (o: Record<string, unknown> = {}) => ({
  slug: "apporteur",
  hubSlug: "mise-en-relation",
  libelleInterne: "Apporteur d'affaires",
  libellePublic: "Mise en relation",
  titreHub: "Titre",
  phraseHub: "Phrase",
  faq: [{ question: "Q ?", reponse: "R." }],
  jetonCouleur: "ochre",
  forme: "losange",
  ordre: 20,
  actif: true,
  ...o,
});

beforeEach(() => {
  h.findMany.mockReset();
  viderCacheTypesCollaborateur();
  delete process.env.DATABASE_URL;
});

describe("types-collaborateur", () => {
  it("repli : les 6 catégories de TEAM_CATEGORIES, sans hub", () => {
    const r = typesDeRepli();
    expect(r.map((t) => t.slug)).toEqual(TEAM_CATEGORIES.map((c) => c.slug));
    expect(r.every((t) => t.hubSlug === null && t.actif && t.faq.length === 0)).toBe(true);
    expect(r.every((t) => (JETONS_TYPE as readonly string[]).includes(t.jetonCouleur))).toBe(true);
    expect(r.every((t) => (FORMES_TYPE as readonly string[]).includes(t.forme))).toBe(true);
  });

  it("build stub.invalid : repli, aucune requête", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await lireTypesCollaborateur();
    expect(r).toEqual(typesDeRepli());
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("erreur de base : repli, jamais d'exception, rien en cache", async () => {
    h.findMany.mockRejectedValueOnce(new Error("HS"));
    expect(await lireTypesCollaborateur()).toEqual(typesDeRepli());
    h.findMany.mockResolvedValueOnce([ligne()]);
    expect((await lireTypesCollaborateur())[0]!.hubSlug).toBe("mise-en-relation");
  });

  it("table vide : repli", async () => {
    h.findMany.mockResolvedValueOnce([]);
    expect(await lireTypesCollaborateur()).toEqual(typesDeRepli());
  });

  it("ne rend que les types actifs, triés par ordre ; cache 60 s", async () => {
    h.findMany.mockResolvedValue([
      ligne({ slug: "b", hubSlug: "b-hub", ordre: 30 }),
      ligne({ slug: "a", hubSlug: "a-hub", ordre: 10 }),
      ligne({ slug: "x", hubSlug: "x-hub", ordre: 5, actif: false }),
    ]);
    const r = await lireTypesCollaborateur();
    expect(r.map((t) => t.slug)).toEqual(["a", "b"]);
    await lireTypesCollaborateur();
    expect(h.findMany).toHaveBeenCalledTimes(1);
    viderCacheTypesCollaborateur();
    await lireTypesCollaborateur();
    expect(h.findMany).toHaveBeenCalledTimes(2);
  });

  it("une FAQ illisible devient vide ; une FAQ de plus de 4 Q/R est tronquée à 4", async () => {
    const cinq = Array.from({ length: 5 }, (_, i) => ({ question: `Q${i} ?`, reponse: "R." }));
    h.findMany.mockResolvedValueOnce([
      ligne({ faq: "n'importe quoi" }),
      ligne({ slug: "c", hubSlug: "c-hub", faq: cinq }),
    ]);
    const r = await lireTypesCollaborateur();
    expect(r.find((t) => t.slug === "apporteur")!.faq).toEqual([]);
    expect(r.find((t) => t.slug === "c")!.faq).toHaveLength(FAQ_HUB_MAX);
  });

  it("jeton ou forme hors liste fermée : valeur sûre", async () => {
    h.findMany.mockResolvedValueOnce([ligne({ jetonCouleur: "#ff0000", forme: "étoile" })]);
    const [t] = await lireTypesCollaborateur();
    expect(t!.jetonCouleur).toBe("mocha");
    expect(t!.forme).toBe("rond");
  });

  it("zod : refuse plus de 4 Q/R, une question vide, un champ inconnu", () => {
    expect(faqHubSchema.safeParse([]).success).toBe(true);
    expect(faqHubSchema.safeParse(Array(5).fill({ question: "Q ?", reponse: "R." })).success).toBe(
      false,
    );
    expect(faqHubSchema.safeParse([{ question: "", reponse: "R." }]).success).toBe(false);
    expect(faqHubSchema.safeParse([{ question: "Q ?", reponse: "R.", x: 1 }]).success).toBe(false);
  });

  it("typeParHubSlug : trouve un type actif avec hub, sinon null", async () => {
    h.findMany.mockResolvedValueOnce([ligne()]);
    expect((await typeParHubSlug("mise-en-relation"))?.slug).toBe("apporteur");
    expect(await typeParHubSlug("inconnu")).toBeNull();
  });
});
