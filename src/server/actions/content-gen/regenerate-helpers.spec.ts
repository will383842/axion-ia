import { describe, expect, it } from "vitest";
import {
  buildRegenerationJobData,
  deriveSourceJobFromArticle,
  REGENERABLE_CONTENT_TYPES,
  sujetDeRegeneration,
  MESSAGE_REGENERATION_SANS_SUJET,
  type RegenSourceJob,
} from "./regenerate-helpers";

const baseSource: RegenSourceJob = {
  contentType: "blog_article",
  targetSearchIntent: "informational",
  targetLocale: "fr",
  anchorVilleSlug: null,
  anchorRegionSlug: null,
  anchorDepartementCode: null,
  templateId: null,
  serviceSector: null,
  campaignId: null,
  primaryProvider: "openai",
  fallbackProvider: "anthropic",
  inputPayload: { primaryKeyword: "audit ia pme", title: "Audit IA en PME" },
};

describe("buildRegenerationJobData", () => {
  it("injecte le marqueur refreshArticleId tout en préservant le payload d'origine", () => {
    const { inputPayload, data } = buildRegenerationJobData({
      articleId: "art-123",
      preservedSlug: "audit-ia-pme",
      sourceJob: baseSource,
      createdBy: "user-1",
      slotMs: 1_700_000_000_000,
    });
    expect(inputPayload.refreshArticleId).toBe("art-123");
    expect(inputPayload.refreshOfSlug).toBe("audit-ia-pme");
    // Le payload d'origine est conservé (le generator reçoit les mêmes params).
    expect(inputPayload.primaryKeyword).toBe("audit ia pme");
    expect(inputPayload.title).toBe("Audit IA en PME");
    expect(data.contentType).toBe("blog_article");
    expect(data.priority).toBe(4);
    expect(data.status).toBe("queued");
    expect(data.createdBy).toBe("user-1");
  });

  it("clé d'idempotence stable dans le même slot 60s, différente entre slots", () => {
    const a = buildRegenerationJobData({
      articleId: "art-123",
      preservedSlug: "s",
      sourceJob: baseSource,
      createdBy: "u",
      slotMs: 1_700_000_000_000,
    });
    const sameSlot = buildRegenerationJobData({
      articleId: "art-123",
      preservedSlug: "s",
      sourceJob: baseSource,
      createdBy: "u",
      slotMs: 1_700_000_000_000 + 5_000, // +5s, même slot 60s
    });
    const nextSlot = buildRegenerationJobData({
      articleId: "art-123",
      preservedSlug: "s",
      sourceJob: baseSource,
      createdBy: "u",
      slotMs: 1_700_000_000_000 + 61_000, // +61s, slot suivant
    });
    expect(a.idempotencyKey).toBe(sameSlot.idempotencyKey);
    expect(a.idempotencyKey).not.toBe(nextSlot.idempotencyKey);
  });

  it("clé d'idempotence différente entre deux articles distincts", () => {
    const a = buildRegenerationJobData({
      articleId: "art-1",
      preservedSlug: null,
      sourceJob: baseSource,
      createdBy: "u",
      slotMs: 1_700_000_000_000,
    });
    const b = buildRegenerationJobData({
      articleId: "art-2",
      preservedSlug: null,
      sourceJob: baseSource,
      createdBy: "u",
      slotMs: 1_700_000_000_000,
    });
    expect(a.idempotencyKey).not.toBe(b.idempotencyKey);
  });

  it("omet les ancres nulles et propage celles présentes", () => {
    const withAnchor = buildRegenerationJobData({
      articleId: "art-1",
      preservedSlug: null,
      sourceJob: { ...baseSource, anchorVilleSlug: "lyon", templateId: "tpl-9" },
      createdBy: "u",
      slotMs: 1_700_000_000_000,
    });
    expect(withAnchor.data.anchorVilleSlug).toBe("lyon");
    expect(withAnchor.data.templateId).toBe("tpl-9");
    expect("anchorRegionSlug" in withAnchor.data).toBe(false);

    const noAnchor = buildRegenerationJobData({
      articleId: "art-1",
      preservedSlug: null,
      sourceJob: baseSource,
      createdBy: "u",
      slotMs: 1_700_000_000_000,
    });
    expect("anchorVilleSlug" in noAnchor.data).toBe(false);
    expect("templateId" in noAnchor.data).toBe(false);
  });

  it("tolère un inputPayload source absent / non-objet sans throw", () => {
    const r = buildRegenerationJobData({
      articleId: "art-1",
      preservedSlug: null,
      sourceJob: { ...baseSource, inputPayload: null },
      createdBy: "u",
      slotMs: 1_700_000_000_000,
    });
    expect(r.inputPayload.refreshArticleId).toBe("art-1");
  });

  it("le set des types régénérables exclut landing_ville (CLI-only)", () => {
    expect(REGENERABLE_CONTENT_TYPES.has("blog_article")).toBe(true);
    expect(REGENERABLE_CONTENT_TYPES.has("guide_pilier")).toBe(true);
    expect(REGENERABLE_CONTENT_TYPES.has("landing_ville")).toBe(false);
  });
});

describe("deriveSourceJobFromArticle (Option B — job source purgé)", () => {
  it("dérive le primaryKeyword depuis le lead du titre (avant « : »)", () => {
    const s = deriveSourceJobFromArticle({
      searchIntent: "informational",
      title: "Audit IA à Grenoble : Optimisez votre entreprise",
    });
    expect((s.inputPayload as { primaryKeyword: string }).primaryKeyword).toBe(
      "Audit IA à Grenoble",
    );
    expect(s.contentType).toBe("blog_from_keywords");
    expect(s.targetSearchIntent).toBe("informational");
    expect(s.targetLocale).toBe("fr");
  });

  it("titre sans séparateur → mot-clé = titre entier ; intent par défaut si null", () => {
    const s = deriveSourceJobFromArticle({
      searchIntent: null,
      title: "Comparatif des intégrateurs IA",
    });
    expect((s.inputPayload as { primaryKeyword: string }).primaryKeyword).toBe(
      "Comparatif des intégrateurs IA",
    );
    expect(s.targetSearchIntent).toBe("informational");
  });

  it("le job dérivé est toujours d'un type régénérable", () => {
    const s = deriveSourceJobFromArticle({ searchIntent: "local", title: "Sujet" });
    expect(REGENERABLE_CONTENT_TYPES.has(s.contentType)).toBe(true);
  });
});

describe("sujetDeRegeneration (campagne sans primaryKeyword)", () => {
  const campagne = { contentType: "blog_article", inputPayload: { slotIndex: 3 } };
  it("garde le mot-clé du payload", () => {
    const r = sujetDeRegeneration({
      ...campagne,
      inputPayload: { primaryKeyword: "audit ia" },
      outputJsonRaw: null,
      titreFr: "T",
    });
    expect(r).toEqual({ ok: true, primaryKeyword: "audit ia" });
  });
  it("reprend le mot-clé résolu du job source", () => {
    const r = sujetDeRegeneration({
      ...campagne,
      outputJsonRaw: { contexteGeneration: { resolvedKeyword: "formation ia btp" } },
      titreFr: "Titre",
    });
    expect(r).toEqual({ ok: true, primaryKeyword: "formation ia btp" });
  });
  it("campagne terminée : reprend le vrai mot-clé de la sortie finale, pas le titre", () => {
    const r = sujetDeRegeneration({
      ...campagne,
      outputJsonRaw: { primaryKeyword: "formation ia btp", metaTitle: "Autre titre" },
      titreFr: "Former ses équipes du bâtiment",
    });
    expect(r).toEqual({ ok: true, primaryKeyword: "formation ia btp" });
  });
  it("type dont la sortie ne porte pas un vrai mot-clé → titre français", () => {
    const r = sujetDeRegeneration({
      ...campagne,
      contentType: "qa_derived",
      outputJsonRaw: { primaryKeyword: "Combien coûte une formation ?" },
      titreFr: "Prix d'une formation",
    });
    expect(r).toEqual({ ok: true, primaryKeyword: "Prix d'une formation" });
  });
  it("sans mot-clé résolu → titre français", () => {
    const r = sujetDeRegeneration({ ...campagne, outputJsonRaw: null, titreFr: " Mon titre " });
    expect(r).toEqual({ ok: true, primaryKeyword: "Mon titre" });
  });
  it("aucun sujet → refus lisible", () => {
    const r = sujetDeRegeneration({ ...campagne, outputJsonRaw: {}, titreFr: "  " });
    expect(r).toEqual({
      ok: false,
      skippedReason: "sujet_introuvable",
      message: MESSAGE_REGENERATION_SANS_SUJET,
    });
  });
  it("blog_from_rss inchangé", () => {
    const r = sujetDeRegeneration({
      contentType: "blog_from_rss",
      inputPayload: {},
      outputJsonRaw: null,
      titreFr: null,
    });
    expect(r).toEqual({ ok: true, primaryKeyword: null });
  });
});

describe("F132 — audience et mot-clé du brouillon", () => {
  it("buildRegenerationJobData recopie targetAudienceSize et targetAudienceOrganisation", () => {
    const { data } = buildRegenerationJobData({
      articleId: "a",
      preservedSlug: null,
      sourceJob: {
        ...baseSource,
        targetAudienceSize: "PME",
        targetAudienceOrganisation: "association",
      } as RegenSourceJob,
      createdBy: "u",
      slotMs: 1,
    });
    expect(data["targetAudienceSize"]).toBe("PME");
    expect(data["targetAudienceOrganisation"]).toBe("association");
  });

  it("buildRegenerationJobData n'écrit pas d'audience absente", () => {
    const { data } = buildRegenerationJobData({
      articleId: "a",
      preservedSlug: null,
      sourceJob: baseSource,
      createdBy: "u",
      slotMs: 1,
    });
    expect("targetAudienceSize" in data).toBe(false);
    expect("targetAudienceOrganisation" in data).toBe(false);
  });

  it("sujetDeRegeneration lit le resolvedKeyword du brouillon avant le titre", () => {
    // `comparison` : hors des types dont `motCleDuJob` lit la sortie ; sans la lecture du brouillon,
    // le sujet retombait sur le titre.
    const r = sujetDeRegeneration({
      contentType: "comparison",
      inputPayload: { slotIndex: 3 },
      outputJsonRaw: { contexteGeneration: { resolvedKeyword: "audit ia pme" } },
      titreFr: "Un titre très différent",
    });
    expect(r).toEqual({ ok: true, primaryKeyword: "audit ia pme" });
  });
});
