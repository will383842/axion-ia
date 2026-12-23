// Template : src/server/image-bank/services/image-seo-enrichment.service.ts
//
// Enrichissement metadata via Claude Sonnet 4.6 vision. Constants + utils
// centralisés (validations, regex pléonasme, model name).

import Anthropic from "@anthropic-ai/sdk";
import { UnrecoverableError } from "bullmq";
import { revalidateTag } from "next/cache";

import { env } from "@/env";
import { prisma } from "@/lib/prisma";
import { appelerAnthropicAvecCles } from "@/server/content-gen/providers/anthropic-rotation-partagee";

import {
  ALT_LENGTH_MAX,
  ALT_LENGTH_MIN,
  CACHE_TAGS,
  CAPTION_LENGTH_MAX,
  CAPTION_LENGTH_MIN,
  CLAUDE_MAX_TOKENS_ENRICH,
  CLAUDE_VISION_MODEL,
  DESCRIPTION_LENGTH_MAX,
  DESCRIPTION_LENGTH_MIN,
  KEYWORDS_SECONDARY_MAX,
  KEYWORDS_SECONDARY_MIN,
  META_DESCRIPTION_MAX,
  META_DESCRIPTION_MIN,
  META_TITLE_MAX,
} from "../constants";
import { ImageCountryDetectorService } from "./image-country-detector.service";
import { variantPathFor, absoluteUrl } from "../utils/paths";
import { isPleonasm } from "../utils/pleonasm";
import { ensureAsciiSlug } from "../utils/slug";
import type { EnrichInput, EnrichResult } from "../types";
import {
  extraitRefuse,
  forbiddenClaimsFor,
  type ForbiddenClaimsContext,
} from "../utils/forbidden-claims";
import { FORBIDDEN_PRODUCTION_MENTION } from "../utils/production-mention";
import { controlerDoublon } from "../reecriture/unicite";

/** Le client Anthropic est créé PAR APPEL, avec la clé retenue par la rotation 1→2→3. */
function creerMessage(
  params: Anthropic.MessageCreateParamsNonStreaming,
): Promise<Anthropic.Message> {
  return appelerAnthropicAvecCles((apiKey) => new Anthropic({ apiKey }).messages.create(params));
}
const detector = new ImageCountryDetectorService();

const SYSTEM_PROMPT = `Tu es un expert SEO/AEO/GEO 2026 pour la banque d'images d'Axion-IA (Axion IA SAS), start-up française avec des collaborateurs.

Tu analyses des images et produis des métadonnées optimisées pour :
1. Google Images (alt, caption, license, geo)
2. Answer Engine Optimization (Claude, ChatGPT, Perplexity citent l'image avec attribution)
3. Generative Engine Optimization (l'image apparaît dans les générations LLM avec lien retour Axion-IA)

Contraintes voix éditoriale :
- Sobre, opérationnel, premium. Pas de superlatifs ("incroyable", "génial", "amazing", "revolutionary").
- Pas de marketing creux.
- Naming : "Axion-IA" toujours, "Axion-IA" pour l'entité juridique.
- Ne mentionne jamais la manière dont l'image a été produite (ni IA, ni générée, ni nom de modèle).
- Dans alt, caption, description, ai_summary, embed_title, meta_title, meta_description et les mots-clés (et eux seuls, pas dans la transcription du texte visible) : aucun prix, tarif ni montant d'offre (aucun montant en euros, pas de "dès … €"). Jamais "garanti" ni "ROI garanti".
- Jamais de superlatif ("meilleur", "le plus …", "n°1").
- Jamais de nombre de consultants ni "une équipe de N consultants" : dis "une équipe de collaborateurs" si besoin.

Contraintes techniques :
- ALT : 30-125 char, factuel, pas commercial.
- CAPTION : 80-200 char.
- DESCRIPTION : 150-500 char.
- KEYWORDS_PRIMARY : 1-3 mots résumant le sujet principal.
- KEYWORDS_SECONDARY : 5-10 mots, sujets périphériques.
- AI_SUMMARY : 1 phrase citable par un LLM.
- META_TITLE : ≤ 60 char.
- META_DESCRIPTION : 140-160 char.

Si tu reconnais un lieu identifiable, précise-le dans geo_placename.

Transcris fidèlement, tel quel, dans embedded_text_caption TOUT le texte visible dans l'image (titres, sous-titres, statistiques, URL, CTA), même s'il contient un chiffre ou un prix : la transcription n'est jamais reformulée — Google Vision lit ce texte pour la pertinence. Si l'image ne contient pas de texte lisible, retourne "".

Retourne UNIQUEMENT un JSON valide avec : alt, caption, description, keywords_primary, keywords_secondary, geo_placename, geo_region, ai_summary, embed_title, meta_title, meta_description, embedded_text_caption.`;

export class ImageSeoEnrichmentService {
  async enrich(input: EnrichInput): Promise<EnrichResult> {
    const image = await prisma.imageAsset.findUnique({
      where: { id: input.imageId },
      include: { translations: true },
    });
    if (!image) throw new Error(`[image-seo-enrichment] Image ${input.imageId} not found`);

    const existing = image.translations.find((t) => t.languageCode === input.lang);
    const mdPath = variantPathFor(image.filePath, "md");
    const imageUrl = input.imageUrl ?? absoluteUrl(env.NEXT_PUBLIC_SITE_URL, mdPath);

    const response = await creerMessage({
      model: CLAUDE_VISION_MODEL,
      max_tokens: CLAUDE_MAX_TOKENS_ENRICH,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "url", url: imageUrl } },
            {
              type: "text",
              text: buildUserPrompt(
                existing
                  ? {
                      alt: existing.alt,
                      caption: existing.caption,
                      description: existing.description,
                      keywordsPrimary: image.keywordsPrimary,
                    }
                  : undefined,
                input,
              ),
            },
          ],
        },
      ],
    });

    const firstBlock = response.content[0];
    if (!firstBlock || firstBlock.type !== "text") {
      throw new Error("[image-seo-enrichment] Claude returned non-text response");
    }
    const jsonMatch = firstBlock.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("[image-seo-enrichment] Claude returned non-JSON");
    const claude = JSON.parse(jsonMatch[0]) as Record<string, unknown>;

    const geoPlacename = claude.geo_placename ? String(claude.geo_placename) : undefined;
    const geoRegion = claude.geo_region ? String(claude.geo_region) : undefined;
    const result: EnrichResult = {
      alt: String(claude.alt ?? ""),
      caption: String(claude.caption ?? ""),
      description: String(claude.description ?? ""),
      keywordsPrimary: String(claude.keywords_primary ?? ""),
      keywordsSecondary: Array.isArray(claude.keywords_secondary)
        ? (claude.keywords_secondary as unknown[]).map((k) => String(k))
        : [],
      ...(geoPlacename ? { geoPlacename } : {}),
      ...(geoRegion ? { geoRegion } : {}),
      aiSummary: String(claude.ai_summary ?? ""),
      embedTitle: String(claude.embed_title ?? ""),
      metaTitle: String(claude.meta_title ?? ""),
      metaDescription: String(claude.meta_description ?? ""),
      ...(claude.embedded_text_caption
        ? { embeddedTextCaption: String(claude.embedded_text_caption) }
        : {}),
    };

    this.validate(result, {
      slug: existing?.slug ?? null,
      // Le lieu enregistré gagne ; à défaut (première génération), celui déduit ici.
      ville: image.geoPlacename ?? result.geoPlacename ?? null,
    });

    await this.refuserDoublon(input, existing?.slug ?? null, result);

    if (result.geoPlacename && !image.geoPosition) {
      const geoPosition = await this.geocode(result.geoPlacename);
      if (geoPosition) result.geoPosition = geoPosition;
    }

    return result;
  }

  async enrichAndSave(input: EnrichInput): Promise<void> {
    const enriched = await this.enrich(input);

    // IMG-01 : hors régénération demandée, tout champ déjà posé (à la main, ou par l'import) n'est
    // jamais remplacé, ni par une autre valeur ni par du vide ; seuls les champs vides sont remplis.
    // L'existant est lu dans la MÊME transaction que l'écriture.
    const garder = input.mode !== "regenerate";
    const vide = (v: unknown): boolean =>
      v === null ||
      v === undefined ||
      (Array.isArray(v) && v.length === 0) ||
      (typeof v === "string" && v.trim() === "");

    await prisma.$transaction(async (tx) => {
      const actuelle = garder
        ? await tx.imageAssetTranslation.findUnique({
            where: { imageId_languageCode: { imageId: input.imageId, languageCode: input.lang } },
            select: {
              alt: true,
              caption: true,
              description: true,
              aiSummary: true,
              embedTitle: true,
              metaTitle: true,
              metaDescription: true,
              embeddedText: true,
            },
          })
        : null;
      const motsCles = garder
        ? await tx.imageAsset.findUnique({
            where: { id: input.imageId },
            select: { keywordsPrimary: true, keywordsSecondary: true },
          })
        : null;
      const remplir = (v: unknown): boolean => !actuelle || vide(v);

      await tx.imageAssetTranslation.upsert({
        where: {
          imageId_languageCode: { imageId: input.imageId, languageCode: input.lang },
        },
        update: {
          ...(remplir(actuelle?.alt) ? { alt: enriched.alt } : {}),
          ...(remplir(actuelle?.caption) ? { caption: enriched.caption } : {}),
          ...(remplir(actuelle?.description) ? { description: enriched.description } : {}),
          ...(remplir(actuelle?.aiSummary) ? { aiSummary: enriched.aiSummary } : {}),
          ...(remplir(actuelle?.embedTitle) ? { embedTitle: enriched.embedTitle } : {}),
          ...(remplir(actuelle?.metaTitle) ? { metaTitle: enriched.metaTitle } : {}),
          ...(remplir(actuelle?.metaDescription)
            ? { metaDescription: enriched.metaDescription }
            : {}),
          ...(remplir(actuelle?.embeddedText)
            ? enriched.embeddedTextCaption
              ? { embeddedText: enriched.embeddedTextCaption }
              : enriched.embeddedTextRejetee
                ? { embeddedText: null }
                : {}
            : {}),
        },
        create: {
          imageId: input.imageId,
          languageCode: input.lang,
          title: enriched.metaTitle,
          slug: ensureAsciiSlug(enriched.metaTitle, input.lang),
          alt: enriched.alt,
          caption: enriched.caption,
          description: enriched.description,
          aiSummary: enriched.aiSummary,
          embedTitle: enriched.embedTitle,
          metaTitle: enriched.metaTitle,
          metaDescription: enriched.metaDescription,
          ...(enriched.embeddedTextCaption ? { embeddedText: enriched.embeddedTextCaption } : {}),
          isPublished: false,
        },
      });

      await tx.imageAsset.update({
        where: { id: input.imageId },
        data: {
          ...(!motsCles || vide(motsCles.keywordsPrimary)
            ? { keywordsPrimary: enriched.keywordsPrimary }
            : {}),
          ...(!motsCles || vide(motsCles.keywordsSecondary)
            ? { keywordsSecondary: enriched.keywordsSecondary }
            : {}),
          ...(enriched.geoPlacename ? { geoPlacename: enriched.geoPlacename } : {}),
          ...(enriched.geoRegion ? { geoRegion: enriched.geoRegion } : {}),
          ...(enriched.geoPosition ? { geoPosition: enriched.geoPosition } : {}),
        },
      });
    });

    await detector.detectAndSave(input.imageId);

    revalidateTag(CACHE_TAGS.enrich(input.imageId), "default");
  }

  /** Anti-doublon : titre ou description courte déjà portés par une autre fiche de la langue. */
  private async refuserDoublon(
    input: EnrichInput,
    slug: string | null,
    r: EnrichResult,
  ): Promise<void> {
    // Aucun filtre d'égalité côté SQL : il ne verrait que la casse. On lit les textes de toutes
    // les autres fiches de la langue et `controlerDoublon` compare (ponctuation, espaces, apostrophes).
    const memes = await prisma.imageAssetTranslation.findMany({
      where: { languageCode: input.lang, imageId: { not: input.imageId } },
      select: { slug: true, title: true, metaTitle: true, metaDescription: true },
    });
    const autres = memes.flatMap((m) => [
      { slug: m.slug, title: m.title, metaDescription: m.metaDescription },
      { slug: m.slug, title: m.metaTitle },
    ]);
    const motif = controlerDoublon(
      { slug, title: r.metaTitle, metaDescription: r.metaDescription },
      autres,
    );
    // Non relançable : un doublon qui persiste ne doit pas coûter 3 appels Claude ni du bruit Sentry.
    if (motif) throw new UnrecoverableError(`[image-seo-enrichment] Doublon : ${motif}`);
  }

  private validate(r: EnrichResult, contexte: ForbiddenClaimsContext): void {
    if (r.alt.length < ALT_LENGTH_MIN || r.alt.length > ALT_LENGTH_MAX) {
      throw new Error(`[image-seo-enrichment] alt length: ${r.alt.length}`);
    }
    if (r.caption.length < CAPTION_LENGTH_MIN || r.caption.length > CAPTION_LENGTH_MAX) {
      throw new Error(`[image-seo-enrichment] caption length: ${r.caption.length}`);
    }
    if (
      r.description.length < DESCRIPTION_LENGTH_MIN ||
      r.description.length > DESCRIPTION_LENGTH_MAX
    ) {
      throw new Error(`[image-seo-enrichment] description length: ${r.description.length}`);
    }
    if (
      r.keywordsSecondary.length < KEYWORDS_SECONDARY_MIN ||
      r.keywordsSecondary.length > KEYWORDS_SECONDARY_MAX
    ) {
      throw new Error(`[image-seo-enrichment] keywords count: ${r.keywordsSecondary.length}`);
    }
    if (r.metaTitle.length > META_TITLE_MAX) {
      throw new Error(`[image-seo-enrichment] meta_title too long: ${r.metaTitle.length}`);
    }
    if (
      r.metaDescription.length < META_DESCRIPTION_MIN ||
      r.metaDescription.length > META_DESCRIPTION_MAX
    ) {
      throw new Error(
        `[image-seo-enrichment] meta_description length: ${r.metaDescription.length}`,
      );
    }
    if (isPleonasm(r.alt)) {
      throw new Error("[image-seo-enrichment] Pleonasm in alt");
    }
    // Transcription du texte visible : fidèle à l'image, donc jamais bloquante. Si elle contient
    // une promesse interdite ou une mention de production, on la vide (le reste continue).
    if (r.embeddedTextCaption) {
      const t = r.embeddedTextCaption;
      const extrait =
        extraitRefuse(FORBIDDEN_PRODUCTION_MENTION, t) ??
        extraitRefuse(forbiddenClaimsFor("embeddedTextCaption", contexte), t);
      if (extrait !== null) {
        console.warn(
          `[image-seo-enrichment] embeddedTextCaption écarté : promesse interdite ou mention de production dans le texte visible : « ${extrait} »`,
        );
        delete r.embeddedTextCaption;
        r.embeddedTextRejetee = true;
      }
    }
    // Règle de fer : aucune mention du procédé de création dans les textes publics.
    const champs: Array<[string, string]> = [
      ["alt", r.alt],
      ["caption", r.caption],
      ["description", r.description],
      ["aiSummary", r.aiSummary],
      ["metaTitle", r.metaTitle],
      ["metaDescription", r.metaDescription],
      ["embedTitle", r.embedTitle],
      ["keywordsPrimary", r.keywordsPrimary],
      ["keywordsSecondary", r.keywordsSecondary.join(" | ")],
    ];
    for (const [nom, valeur] of champs) {
      if (FORBIDDEN_PRODUCTION_MENTION.test(valeur)) {
        throw new Error(`[image-seo-enrichment] Mention du procédé de création dans ${nom}`);
      }
      // Règle de fer : ni prix d'offre, ni « garanti », ni superlatif, ni nombre de consultants.
      const extrait = extraitRefuse(forbiddenClaimsFor(nom, contexte), valeur);
      if (extrait !== null) {
        throw new Error(
          `[image-seo-enrichment] Promesse interdite (prix, garanti, superlatif) dans ${nom} : « ${extrait} »`,
        );
      }
    }
  }

  /** Geocoding via Nominatim (gratuit, rate-limit 1 req/s). Cache aggressif côté caller. */
  private async geocode(placename: string): Promise<string | undefined> {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(placename)}&format=json&limit=1`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "AxionIA-ImageBank/1.0 (contact@axion-ia.com)" },
      });
      const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const first = data[0];
      if (first?.lat && first?.lon) {
        return `${parseFloat(first.lat).toFixed(4)};${parseFloat(first.lon).toFixed(4)}`;
      }
    } catch (err) {
      console.warn(`[image-seo-enrichment] Geocode failed for "${placename}":`, err);
    }
    return undefined;
  }
}

function buildUserPrompt(
  existing:
    | { alt: string; caption: string | null; description: string | null; keywordsPrimary: unknown }
    | undefined,
  input: EnrichInput,
): string {
  if (input.mode === "regenerate" || !existing) {
    return `Mode : ${input.mode}\nLangue cible : ${input.lang}\n\nAnalyse l'image et produis toutes les métadonnées optimisées.`;
  }

  return [
    `Mode : ${input.mode} (améliorer si qualité < seuil, sinon conserver)`,
    `Langue cible : ${input.lang}`,
    ``,
    `Champs actuels :`,
    `- alt: "${existing.alt}"`,
    `- caption: "${existing.caption ?? "—"}"`,
    `- description: "${existing.description ?? "—"}"`,
    `- keywords_primary: "${existing.keywordsPrimary ?? "—"}"`,
    ``,
    `Analyse l'image et produis les métadonnées optimisées.`,
  ].join("\n");
}
