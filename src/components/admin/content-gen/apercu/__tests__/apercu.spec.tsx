// @vitest-environment node
// L'aperçu de relecture montre le gabarit public, assainit le HTML et n'est ouvert qu'avec le jeton.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const { findUnique, findFirst, findSnapshot } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findSnapshot: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findUnique },
    barometerSnapshotHistory: { findFirst },
    barometerSnapshot: { findUnique: findSnapshot },
  },
}));
vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({ default: () => () => undefined }));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  usePathname: () => "/",
  useRouter: () => ({}),
  redirect: vi.fn(),
  getPathname: () => "/",
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import { NextRequest } from "next/server";
import PageApercu from "@/app/[locale]/apercu-contenu/[jobId]/page";
import { CorpsActualite2027 } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import { CorpsGuide2027 } from "@/app/[locale]/guides/[slug]/_v2027/Corps";
import { CorpsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { donneesGabarit2027, gabarit2027 } from "@/app/[locale]/blog/_v2027/rendu-commun";
import { poserEnTetesDeSecurite } from "@/proxy";
import { urlPorteUnSecret } from "@/lib/analytics/routes-privees";
import { createPreviewToken } from "@/server/content-gen/shared/preview-token";
import { RenduApercu, type JobApercu } from "../RenduApercu";

const HOSTILE =
  '<h2>Titre</h2><p onclick="alert(1)">Texte {{price:journee-ia|flat}}</p>' +
  '<script>alert(2)</script><img src=x onerror="alert(3)"><a href="javascript:alert(4)">l</a>';

function job(surcharge: Partial<JobApercu> = {}): JobApercu {
  return {
    id: "j1",
    contentType: "blog_article",
    anchorVilleSlug: null,
    inputPayload: {},
    templateId: null,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    outputJsonRaw: {
      title: "Un essai",
      metaDescription: "Résumé",
      bodyHtml: HOSTILE,
      bodyText: "Texte",
    },
    ...surcharge,
  };
}

const sain = (html: string) => {
  for (const interdit of ["<script", "onclick", "onerror", "javascript:", "{{price:"]) {
    expect(html).not.toContain(interdit);
  }
};

describe("rendu de l'aperçu : le gabarit public", () => {
  it("article : CorpsArticle2027, corps assaini", async () => {
    const el = (await RenduApercu({ job: job() })) as ReactElement<{
      html: string;
      apercu: boolean;
    }>;
    expect(el.type).toBe(CorpsArticle2027);
    expect(el.props.apercu).toBe(true);
    sain(el.props.html);
  });

  it("actualité : CorpsActualite2027, corps assaini, source non web écartée", async () => {
    const el = (await RenduApercu({
      job: job({ contentType: "blog_from_rss", inputPayload: { rssLink: "javascript:alert(1)" } }),
    })) as ReactElement<{
      t: { body: string; article: { newsSourceUrl: string | null; id: string } };
    }>;
    expect(el.type).toBe(CorpsActualite2027);
    sain(el.props.t.body);
    // Colonne UUID en base : un identifiant inventé d'une autre forme fait planter la page.
    expect(el.props.t.article.id).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(el.props.t.article.newsSourceUrl).toBeNull();
  });

  it("guide : CorpsGuide2027, corps assaini", async () => {
    const el = (await RenduApercu({ job: job({ templateId: "guide-pilier" }) })) as ReactElement<{
      guide: { body: string };
    }>;
    expect(el.type).toBe(CorpsGuide2027);
    sain(el.props.guide.body);
  });
});

describe("aperçu : ville et relevé, comme la page publique", () => {
  beforeEach(() => {
    vi.stubEnv("BLOG_GABARITS_V2", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://essai@localhost:5432/essai");
    findUnique.mockReset();
    findFirst.mockReset();
    findSnapshot.mockReset();
    findSnapshot.mockResolvedValue(null);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  type Props = Parameters<typeof CorpsArticle2027>[0];

  /** Rend l'aperçu et compare au choix et aux données de la page publique, puis donne les blocs. */
  async function comparer(j: JobApercu) {
    const { props, type } = (await RenduApercu({ job: j })) as ReactElement<Props>;
    expect(type).toBe(CorpsArticle2027);
    const gabarit = gabarit2027(j, props.html, props.titre);
    const publiques = await donneesGabarit2027(gabarit, {
      villeSlug: j.anchorVilleSlug,
      generatedByJobId: j.id,
    });
    expect(props.gabarit).toBe(gabarit);
    expect({ villeNom: props.villeNom, releve: props.releve }).toEqual(publiques);
    const sortie = GABARITS_2027[gabarit]({
      html: props.html,
      titre: props.titre,
      categorySlug: props.categorySlug,
      villeNom: props.villeNom ?? null,
      releve: props.releve ?? null,
      pageUrl: "https://axion-ia.com/fr/blog/un-essai",
    });
    return { gabarit, html: JSON.stringify(sortie.blocs) };
  }

  it("cas : la ville de l'article figure dans la fiche « Contexte »", async () => {
    const r = await comparer(job({ contentType: "case_study_local", anchorVilleSlug: "lyon" }));
    expect(r.gabarit).toBe("cas");
    expect(r.html).toContain("<dt>Lieu</dt><dd>Lyon</dd>");
  });

  it("chiffres : le relevé rattaché au job est montré", async () => {
    const j = job({ contentType: "barometer_insight" });
    findUnique.mockResolvedValue({
      contentType: j.contentType,
      startedAt: j.createdAt,
      createdAt: j.createdAt,
    });
    findFirst.mockResolvedValue({
      computedAt: new Date("2026-11-30T00:00:00Z"),
      totalResponses: 120,
      insights: { competitors_use_ai: 42 },
    });
    const r = await comparer(j);
    expect(r.gabarit).toBe("chiffres");
    expect(r.html).toContain("releve-chiffres");
  });

  it("chiffres sans relevé : rien n'est fabriqué", async () => {
    findUnique.mockResolvedValue(null);
    const r = await comparer(job({ contentType: "barometer_insight" }));
    expect(r.html).not.toContain("releve-chiffres");
  });
});

describe("page d'aperçu : le jeton est obligatoire", () => {
  const ouvrir = (t: string | undefined, jobId = "j1") =>
    PageApercu({
      params: Promise.resolve({ locale: "fr", jobId }),
      searchParams: Promise.resolve(t === undefined ? {} : { t }),
    });

  beforeEach(() => {
    findUnique.mockReset();
    findUnique.mockResolvedValue(job());
  });

  it("absent, faux, périmé ou d'un autre job : 404, sans lire la base", async () => {
    for (const t of [undefined, "faux", createPreviewToken("j1", -10), createPreviewToken("j2")]) {
      await expect(ouvrir(t)).rejects.toThrow("NOT_FOUND");
    }
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("jeton valide : la page se rend", async () => {
    await expect(ouvrir(createPreviewToken("j1"))).resolves.toBeTruthy();
  });
});

describe("page d'aperçu : en-têtes", () => {
  const entetes = (chemin: string) => {
    const res = new Response();
    poserEnTetesDeSecurite(new NextRequest(`https://axion-ia.com${chemin}`), res, "n");
    return res.headers;
  };

  it("framable par le site seulement, jamais en cache ni indexée, sans mesure d'audience", () => {
    const h = entetes("/fr/apercu-contenu/j1");
    expect(h.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(h.get("Content-Security-Policy")).toContain("frame-ancestors 'self'");
    expect(h.get("Cache-Control")).toBe("no-store");
    expect(h.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(h.get("Referrer-Policy")).toBe("no-referrer");
    expect(urlPorteUnSecret("/fr/apercu-contenu/j1")).toBe(true);
  });

  it("les autres pages restent non framables", () => {
    const h = entetes("/fr/blog/apercu-contenu");
    expect(h.get("X-Frame-Options")).toBe("DENY");
    expect(h.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
});
