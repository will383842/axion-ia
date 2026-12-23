/**
 * P-dc-3 : regroupement des fiches `kb-fact-*` d'UN thème en une page, avec 301 (canari contre témoin).
 *
 * ÉTEINT PAR DÉFAUT : sans `KB_FACT_FUSION_THEMES` portant exactement un thème connu, rien n'est lu
 * ni écrit. Jamais deux thèmes avant le verdict J+28. Rien n'est supprimé : les fiches sont
 * ARCHIVÉES (réversible), et chacune reçoit AVANT, dans la même transaction, sa ligne
 * `KnowledgeSlugHistory`, lue par `/connaissances/[slug]` qui rend alors une redirection permanente.
 * Le témoin n'est jamais déclaré ici : c'est un thème qu'on ne touche pas.
 */
import type { PrismaClient } from "../../generated/client";
import { KB_AUDITS, type KbFact } from "../../../src/server/content-gen/kb/audits";
import { KB_VILLES_ALL } from "../../../src/server/content-gen/kb/villes-facts";
import { resolvePriceTokens } from "../../../src/content/pricing-tokens";
import { publicEntryFilter } from "../../../src/lib/knowledge/public-fetch";
import { sansSourceInterne } from "../../../src/lib/knowledge/sans-source-interne";

interface Introduction {
  readonly titre: string;
  readonly paragraphes: readonly string[];
}

/** Un thème n'est fusionnable que s'il a ici son introduction rédigée (À RELIRE avant allumage). */
export const INTRODUCTIONS: Readonly<Record<"ai-act", Introduction>> = {
  "ai-act": {
    titre: "AI Act : les repères à connaître avant d'agir",
    paragraphes: [
      "Cette page rassemble en un seul endroit les repères sur le règlement européen sur l'intelligence artificielle, appelé AI Act, que nous tenions auparavant dans de courtes fiches séparées. Chaque repère est suivi de la date à laquelle nous l'avons vérifié et, lorsqu'il repose sur un texte que vous pouvez consulter, de sa source. Vous pouvez ainsi remonter au texte d'origine et juger par vous-même de la fraîcheur de l'information avant de vous en servir dans votre entreprise, votre association ou votre collectivité.",
      "Le règlement ne demande pas la même chose à tout le monde. Ce qui vous concerne dépend d'abord de votre rôle : concevoir un système, le mettre sur le marché, ou simplement l'utiliser dans votre activité. Il dépend ensuite de l'usage que vous en faites, car un assistant qui aide à rédiger un courrier n'appelle pas les mêmes précautions qu'un outil qui intervient dans une décision concernant une personne. Avant de lire la liste, il est donc utile de noter les outils que vos équipes emploient réellement, les données qu'elles leur confient et les décisions auxquelles ces outils participent.",
      "Nous vous conseillons de lire ces repères comme un point de départ et non comme un avis juridique. Le calendrier d'application et certains libellés ont déjà été modifiés depuis l'adoption du texte, et ils peuvent encore évoluer. Lorsqu'un repère signale qu'un point reste à vérifier, prenez cette mention au sérieux et consultez le journal officiel de l'Union européenne, les autorités françaises compétentes ou votre conseil habituel avant de prendre une décision qui vous engage.",
      "Axion-IA.com accompagne les entreprises, les associations, les fédérations et les administrations qui veulent transformer leur manière de travailler avec l'IA et les automatisations, partout en France. Si vous souhaitez situer vos propres usages au regard de ces repères, un premier échange gratuit, en visio ou par téléphone, permet de faire le point et de choisir les vérifications à mener en priorité.",
    ],
  },
};

export type ThemeFusionnable = keyof typeof INTRODUCTIONS;

/** Jamais plus d'un thème ; une valeur inconnue ou multiple n'allume rien. */
export function themeAFusionner(
  env: Readonly<Record<string, string | undefined>>,
): ThemeFusionnable | null {
  const demandes = (env["KB_FACT_FUSION_THEMES"] ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (demandes.length !== 1) return null;
  const theme = demandes[0]!;
  return theme in INTRODUCTIONS ? (theme as ThemeFusionnable) : null;
}

export const SEUIL_FICHES = 10;

const FAITS: readonly KbFact[] = [...KB_AUDITS, ...KB_VILLES_ALL];

const echapper = (t: string): string =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const marque = (t: string): string => t.replace(/Axion-IA(?!\.com)/g, "Axion-IA.com");
const dateFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const texteDuFait = (f: KbFact): string => marque(resolvePriceTokens(f.text, "fr"));
/** Ce qui identifie un repère dans le corps déjà en ligne. */
const paragraphe = (f: KbFact): string => `<li><p>${echapper(texteDuFait(f))}</p>`;
/** Un document interne (que le lecteur ne peut pas ouvrir) n'est jamais cité (F119). */
const sourceInterne = (f: KbFact): boolean =>
  sansSourceInterne(`<p>Source : ${echapper(f.source)}</p>`) === "";

function corps(intro: Introduction, faits: readonly KbFact[]) {
  const html = [
    ...intro.paragraphes.map((p) => `<p>${echapper(p)}</p>`),
    "<h2>Les repères, avec leur source</h2>",
    "<ul>",
    ...faits.map((f) => {
      const verifie = `vérifié le ${dateFr(f.verifiedAt)}`;
      const mention = sourceInterne(f)
        ? `V${verifie.slice(1)}`
        : `Source : <a href="${echapper(f.sourceUrl)}" rel="noopener noreferrer">${echapper(marque(f.source))}</a>, ${verifie}`;
      return `${paragraphe(f)}<p><em>${mention}.</em></p></li>`;
    }),
    "</ul>",
  ].join("\n");
  const texte = [
    ...intro.paragraphes,
    ...faits.map((f) =>
      sourceInterne(f) ? texteDuFait(f) : `${texteDuFait(f)} Source : ${marque(f.source)}.`,
    ),
  ].join("\n");
  return { html, texte };
}

export interface BilanFusion {
  readonly theme: ThemeFusionnable | null;
  readonly fusionnees: number;
}

/** Page de thème retirée, embarguée ou non publique : état voulu en console, pas une panne. */
class PageThemeNonPublique extends Error {}

/**
 * Regroupe un thème. Page de thème non publique : tout est annulé, un avertissement part et le seed
 * continue (sinon retirer la page en console ferait échouer chaque seed). Toute autre erreur remonte.
 */
export async function fusionnerThemeKb(
  prisma: PrismaClient,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<BilanFusion> {
  const theme = themeAFusionner(env);
  if (!theme) return { theme: null, fusionnees: 0 };

  // Seules les fiches AUJOURD'HUI publiques sont regroupées : un brouillon ne redevient pas public.
  const fiches = await prisma.knowledgeEntry.findMany({
    where: { slug: { startsWith: `kb-fact-${theme}-` }, ...publicEntryFilter(new Date()) },
    select: {
      id: true,
      slug: true,
      translations: { where: { locale: "fr" }, select: { slug: true } },
    },
    orderBy: { slug: "asc" },
  });
  // Trop peu de fiches : pas de page de thème.
  if (fiches.length < SEUIL_FICHES) return { theme, fusionnees: 0 };

  const parSlug = new Map(FAITS.map((f) => [`kb-fact-${f.id}`, f]));
  const retenues = fiches.filter((f) => parSlug.has(f.slug));
  if (retenues.length < SEUIL_FICHES) return { theme, fusionnees: 0 };

  const intro = INTRODUCTIONS[theme];
  const { html, texte } = corps(
    intro,
    retenues.map((f) => parSlug.get(f.slug)!),
  );
  const slug = `theme-${theme}`;
  const traduction = {
    title: intro.titre,
    body: html,
    bodyText: texte,
    excerpt: intro.paragraphes[0]!.slice(0, 300),
    metaTitle: `${intro.titre.slice(0, 52)} | Axion-IA.com`,
    wordCount: texte.split(/\s+/).length,
  };

  const transaction = prisma.$transaction(
    async (tx) => {
      const page = await tx.knowledgeEntry.upsert({
        where: { slug: `kb-${slug}` },
        update: {},
        create: {
          slug: `kb-${slug}`,
          type: "industry_use_case",
          domain: "commercial",
          audience: "public",
          confidentiality: "public",
          status: "published",
          pipelineStage: "published",
          publishedAt: new Date(),
        },
      });
      // Page retirée, embarguée ou non publique : les 301 mèneraient à un 404. Tout est annulé.
      const visible = await tx.knowledgeEntry.findFirst({
        where: { id: page.id, ...publicEntryFilter(new Date()) },
        select: { id: true },
      });
      if (!visible) {
        throw new PageThemeNonPublique(
          `[seed-kb-facts] thème ${theme} : la page de thème n'est pas publique, aucun regroupement.`,
        );
      }
      // `update: {}` : un contenu déjà en ligne n'est jamais réécrit.
      const enPlace = await tx.knowledgeTranslation.upsert({
        where: { locale_slug: { locale: "fr", slug } },
        update: {},
        create: { entryId: page.id, locale: "fr", slug, ...traduction },
        select: { body: true },
      });
      // Seules les fiches dont le repère figure sur la page sont archivées.
      const couvertes = retenues.filter((f) =>
        enPlace.body.includes(paragraphe(parSlug.get(f.slug)!)),
      );
      for (const fiche of couvertes) {
        const oldSlug = fiche.translations[0]?.slug ?? `${fiche.slug}-fr`;
        await tx.knowledgeSlugHistory.upsert({
          where: {
            oldLocale_oldType_oldSlug: {
              oldLocale: "fr",
              oldType: "industry_use_case",
              oldSlug,
            },
          },
          update: { entryId: page.id },
          create: {
            oldLocale: "fr",
            oldType: "industry_use_case",
            oldSlug,
            entryId: page.id,
            reason: `P-dc-3 fusion du thème ${theme}`,
          },
        });
        await tx.knowledgeEntry.update({ where: { id: fiche.id }, data: { status: "archived" } });
      }
      return couvertes.length;
    },
    { timeout: 60_000 },
  );
  try {
    return { theme, fusionnees: await transaction };
  } catch (err) {
    if (!(err instanceof PageThemeNonPublique)) throw err;
    console.log(`::warning::${err.message}`);
    return { theme, fusionnees: 0 };
  }
}
