/**
 * Image « tous droits réservés » : la FAQ ne dit jamais « réutilisable », et la création en base
 * n'enregistre jamais l'URL CC BY. Les images sous CC BY gardent leur régime.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ creees: [] as Array<Record<string, unknown>> }));

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({
  contentIndexNowQueue: {},
  enqueueImageBankEnrich: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    imageAsset: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        bd.creees.push(data);
        return { id: "img-1", ...data };
      },
    },
    imageAssetTranslation: { create: async ({ data }: { data: object }) => ({ ...data }) },
  };
  return { prisma: { $transaction: async (cb: (t: typeof tx) => unknown) => cb(tx) } };
});

import { MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";
import { DEFAULT_LICENSE_URL } from "../../constants";
import { buildImageFaqItems, buildImageFaqJsonLd } from "../image-faq.service";
import { imageBankService } from "../image-bank.service";

const MENTION = "© 2026 Axion IA SAS — Tous droits réservés.";
const FICHE_CC_BY = [
  { question: "Quelle licence ?", reponse: "Elle est publiée sous licence CC BY 4.0." },
  { question: "Où a-t-elle été prise ?", reponse: "À Grenoble, en 2026." },
];

describe("FAQ d'une image à droits réservés", () => {
  const args = {
    attribution: MENTION,
    licenseLabel: "Tous droits réservés",
    droitsReserves: MENTION,
    objetReserve: "image" as const,
  };

  it("répond par un refus, sur « image » et non « logo », en FR et en EN", () => {
    const fr = buildImageFaqItems({ ...args, locale: "fr" });
    const en = buildImageFaqItems({ ...args, locale: "en" });
    expect(fr.at(-1)).toEqual({
      question: "Puis-je réutiliser cette image ?",
      answer: `Non, pas sans autorisation écrite. ${MENTION}`,
    });
    expect(en.at(-1)).toEqual({
      question: "Can I reuse this image?",
      answer: `No, not without written permission. ${MENTION}`,
    });
    expect(JSON.stringify([fr, en])).not.toMatch(/logo|Oui|Yes/);
  });

  it("n'annonce ni CC BY ni « réutilisable », sans fiche comme avec une fiche CC BY", () => {
    for (const faqFiche of [null, FICHE_CC_BY]) {
      const items = buildImageFaqItems({ ...args, locale: "fr", faqFiche });
      const json = buildImageFaqJsonLd({
        pageUrl: "https://axion-ia.com/fr/galerie/x",
        locale: "fr",
        items,
      });
      expect(JSON.stringify(json)).not.toMatch(/CC BY|réutilisable|librement|Oui/i);
    }
    // La réponse de fiche sans rapport avec la licence est conservée.
    const items = buildImageFaqItems({ ...args, locale: "fr", faqFiche: FICHE_CC_BY });
    expect(items.map((i) => i.question)).toContain("Où a-t-elle été prise ?");
  });

  const logo = {
    attribution: MENTION_LOGO_DROITS_RESERVES,
    licenseLabel: "Tous droits réservés",
    droitsReserves: MENTION_LOGO_DROITS_RESERVES,
    objetReserve: "logo" as const,
  };

  it("le logo répond par sa mention seule, sans « Non » qui la contredirait, en FR et en EN", () => {
    for (const [locale, question] of [
      ["fr", "Puis-je réutiliser ce logo ?"],
      ["en", "Can I reuse this logo?"],
    ] as const) {
      const items = buildImageFaqItems({ ...logo, locale });
      expect(items.at(-1)).toEqual({ question, answer: MENTION_LOGO_DROITS_RESERVES });
      const json = buildImageFaqJsonLd({
        pageUrl: "https://axion-ia.com/fr/galerie/x",
        locale,
        items,
      });
      expect(JSON.stringify(json)).not.toMatch(/pas sans autorisation|not without written/);
    }
    const fiche = buildImageFaqItems({
      ...logo,
      locale: "fr",
      faqFiche: FICHE_CC_BY,
    });
    expect(JSON.stringify(fiche)).not.toMatch(/CC BY/);
  });

  it("la même question posée par la fiche ne remplace jamais le refus", () => {
    const items = buildImageFaqItems({
      ...logo,
      locale: "fr",
      faqFiche: [
        { question: "Puis-je  réutiliser ce logo ?", reponse: "Demandez-nous." },
        { question: "Quelles sont ses couleurs ?", reponse: "Brique et ivoire." },
      ],
    });
    expect(items.map((i) => i.answer)).toEqual(["Brique et ivoire.", MENTION_LOGO_DROITS_RESERVES]);
  });

  it("une image sous CC BY garde « Oui, réutilisable », jamais « Non »", () => {
    const items = buildImageFaqItems({
      attribution: "© 2026 Axion IA SAS — Licence CC BY 4.0",
      licenseLabel: "CC BY 4.0",
      locale: "fr",
    });
    expect(items[0]?.answer).toMatch(/^Oui\./);
  });
});

describe("création d'une image : URL de licence", () => {
  beforeEach(() => {
    bd.creees.length = 0;
  });
  const traduction = { slug: "x", languageCode: "fr" } as never;
  const base = { filePath: "/image-bank/img-1/image-lg.webp", fileHash: "h" } as never;

  it("tous droits réservés : licenseUrl vaut null (pas l'URL CC BY, pas undefined)", async () => {
    await imageBankService.create(
      { ...(base as object), licenseType: "all-rights-reserved" } as never,
      traduction,
    );
    expect(bd.creees[0]).toHaveProperty("licenseUrl", null);
    expect(JSON.stringify(bd.creees[0])).not.toContain("creativecommons");
  });

  it("un logo n'entre jamais en CC BY, même demandé", async () => {
    await imageBankService.create(
      { ...(base as object), module: "logo", licenseType: "cc-by-4.0" } as never,
      traduction,
    );
    expect(bd.creees[0]).toMatchObject({
      licenseType: "all-rights-reserved-press",
      licenseUrl: null,
    });
  });

  it("sans choix : licence CC BY 4.0 par défaut, inchangée", async () => {
    await imageBankService.create(base, traduction);
    expect(bd.creees[0]?.licenseUrl).toBe(DEFAULT_LICENSE_URL);
  });
});
