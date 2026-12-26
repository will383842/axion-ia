// Sitemap-index racine — listing de tous les sub-sitemaps émis via
// `generateSitemaps()` dans `app/sitemap.ts`.
//
// Pourquoi ce fichier existe et pas `app/sitemap.xml/route.ts` :
//   Next 16 réserve le path `/sitemap.xml` à la convention metadata
//   `app/sitemap.ts` (`generateSitemaps()` génère `/sitemap/<id>.xml`).
//   Tenter un Route Handler à `app/sitemap.xml/route.ts` produit un
//   build error « Conflicting route and metadata at /sitemap.xml ».
//   Solution : exposer l'index racine à `/sitemap-index.xml` et
//   référencer ce path dans `robots.ts` (Sitemap directive).
//
//   Sans cet index, Googlebot ne découvre que le sub-sitemap pointé
//   par robots.txt — il ne saurait pas que les autres sub-sitemaps
//   `/sitemap/<id>.xml` existent. Avec cet index, un seul fetch
//   `Sitemap: /sitemap-index.xml` suffit pour découvrir les ~1 700
//   URL du plan (cities, services × cities, blog, case studies, etc.).
//
// Cet endpoint réutilise la même fonction `generateSitemaps()` que
// `app/sitemap.ts`, garantissant que l'index reste synchronisé avec
// les sub-sitemaps réellement émis.
//
// Sub-sitemaps custom (hors `generateSitemaps()`) — référencés manuellement :
//   - `/sitemap-news.xml` : Route Handler XML brut conforme Google News
//     (namespace `xmlns:news`, fenêtre 48h stricte, max 1000 URLs).
//     Ne peut PAS passer par `MetadataRoute.Sitemap` (pas de support
//     `xmlns:news`). Cf. `app/sitemap-news.xml/route.ts` + audit
//     Sitemap+IndexNow 2026-05-15 AGENT 4 §4.1.3 P0-3.

import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import sitemap, {
  generateSitemaps,
  buildExcludeSlugsByType,
  editorialLastmodForSitemapId,
} from "../sitemap";
import { SITE_URL } from "@/lib/seo";
import { lecteurLastmod } from "@/lib/seo/lastmod-reel";
import { SitemapDbIndisponibleError, reponseSitemap503 } from "@/lib/seo/sitemap-erreur";
import { prisma } from "@/lib/prisma";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import { listKnowledgeSitemapEntries } from "@/server/exporters/knowledge-sitemap";
// Gating anti-vide des sitemaps news (fenêtres glissantes 48h / 90j → vides en
// creux d'actu). On réutilise les MÊMES builders que les routes → cohérence
// index↔route garantie (cf. filtre customSitemaps dans GET).
import { listRecentNewsEntries } from "@/app/sitemap-news.xml/route";
import { listEvergreenNewsEntries } from "@/app/sitemap-news-evergreen.xml/route";
import { avisPublies } from "@/server/reviews/presence";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { generiquesIndexables, listFichesProvisoires } from "@/lib/equipe/provisoire-lecture";
import { dateMajPageGenerique } from "@/lib/equipe/revision-generique";
import { dateRevisionFondateur, lastmodFicheFondateur } from "@/lib/equipe/date-fondateur";
import { videosPubliees } from "@/server/videos/lecture";
import { derniereModification } from "@/server/videos/sitemap";
import { TOUR_PUBLIC } from "@/features/tour-de-france/visibilite";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { cheminsDesPagesSuivantes, decoupageActif } from "@/lib/seo/sitemap-decoupage";
import { compterPagesImagesBlog } from "@/app/sitemap-images-blog.xml/route";
import { compterPagesImagesFr } from "@/app/sitemaps/images-fr.xml/route";
import { dansLeDelai, dateDuPlan, plusRecenteDate } from "./dates";

// Sub-sitemaps custom (Route Handlers XML brut, hors `generateSitemaps()`).
// Référencés manuellement pour que Googlebot les découvre via l'index racine.
//
// - `/sitemap-news.xml`        : Google News (namespace `xmlns:news`, fenêtre 48h)
//
// Image Sitemap 1.1 (FR/EN) retiré audit indexation FR 2026-05-15 P0-3 :
// référencés mais Route Handlers inexistants → 404 systématique côté Googlebot.
// Réintroduire QUAND la banque d'images V2 (PROMPT-IMAGE-BANK-MASTER-2026)
// livrera les builders correspondants.
const CUSTOM_SITEMAPS: ReadonlyArray<string> = [
  "/sitemap-news.xml",
  // Blog DB-aware (articles tier-1 + catégories content-gen). Déplacé de la
  // convention metadata `generateSitemaps()` vers un Route Handler runtime le
  // 2026-07-06 (cf. `app/sitemap-blog.xml/route.ts`) : depuis le vidage de
  // BLOG_POSTS (2026-07-03), le blog est 100 % DB → le prérendu au build stub
  // sortait un `<urlset>` VIDE, baké dans l'image et resservi jusqu'à la 1re
  // revalidation ISR (« Balise XML manquante : url » côté GSC).
  // ⚠️ Listé CONDITIONNELLEMENT (cf. GET) : uniquement si le builder blog émet
  // au moins une URL — sinon Google lirait un `<urlset>` vide et le flaggerait.
  // Réapparaît automatiquement dès qu'un article tier-1 est publié.
  "/sitemap-blog.xml",
  // News evergreen (audit maillage/indexation 2026-07-03) — les Articles
  // `isNews=true` ne vivaient QUE dans `/sitemap-news.xml` (fenêtre stricte 48h
  // Google News) ; passé 48h ils disparaissaient de TOUS les sitemaps (le sub-
  // sitemap `blog` exclut `isNews:true`). Ce sub-sitemap prolonge la découverte
  // long-tail à ~90 jours en `<urlset>` STANDARD (pas de namespace `xmlns:news` :
  // finalité découverte organique, pas Google News). Cf. `app/sitemap-news-evergreen.xml`.
  "/sitemap-news-evergreen.xml",
  // KB DB-aware (entrées KB publiques, audience=public). Déplacé de la convention
  // metadata `generateSitemaps()` (où le compte au build stub.invalid = 0 → 404
  // fantômes) vers un Route Handler runtime. Cf. `app/sitemap-knowledge.xml/route.ts`.
  // ⚠️ Listé CONDITIONNELLEMENT (cf. GET) : uniquement si `listKnowledgeSitemapEntries()`
  // émet au moins une URL (après dédup vs builders TS). Tant qu'il n'y a aucune
  // ressource KB publique émise (`/ressources` vide OU toutes dédupliquées), on ne
  // le référence PAS — sinon Google lirait un `<urlset>` vide et le flaggerait
  // « Balise XML manquante : url ». Il réapparaît automatiquement dès publication.
  "/sitemap-knowledge.xml",
  // Image Sitemap 1.1 — image-bank V1 (réintroduit Sprint 4 V1 2026-05-16,
  // builders `app/sitemaps/images-{fr,en}.xml/route.ts` livrés).
  "/sitemaps/images-fr.xml",
  // ⚠️ Listé CONDITIONNELLEMENT (cf. GET) : uniquement si EN_LOCALE_ENABLED=true.
  // Depuis la désactivation d'EN (2026-05-16), la route `images-en.xml` retourne
  // volontairement un `<urlset>` VIDE (elle ne doit pas déclarer d'URLs /en/gallery/
  // qui 301→FR). Or l'index le listait inconditionnellement → Google lisait un
  // urlset vide et le flaggait « Balise XML manquante : url » (2026-07-06). On ne
  // le référence donc que quand EN est réactivé. Symétrique du gating KB/blog.
  "/sitemaps/images-en.xml",
  // Photos de l'équipe (C3) — toujours listé : la route répond 200 avec au moins le portrait de
  // Williams (statique), même sans membre publié ni base. Cf. `app/sitemaps/images-equipe.xml/route.ts`.
  "/sitemaps/images-equipe.xml",
  // Plan des fiches publiées de l'équipe (`app/sitemaps/equipe.xml/route.ts`) : toujours listé, Williams y figure même sans base.
  "/sitemaps/equipe.xml",
  // Image Sitemap — services (73 images marketing) + villes France (2 157 communes).
  // image-bank-complet audit 2026-05-20.
  "/sitemap-images-services.xml",
  // Image Sitemap — visuels d'articles de blog (Article.featuredImage), tier-1.
  // Audit maillage/indexation 2026-07-03 : seul manque images restant (les héros
  // d'articles n'étaient annoncés dans aucun sitemap). Cf. `app/sitemap-images-blog.xml`.
  "/sitemap-images-blog.xml",
  "/sitemap-images-villes-t1.xml",
  // t2 et t3-t4 retirés (18/11/2026) : aucune ville indexée sous 100 000 habitants →
  // sitemaps vides, refusés par Google. Les routes répondent encore 200 avec quelques images : elles sont
  // « retirées voulues » (le détecteur de P-sitemap-2 ne les alerte pas ; cf. `plans-du-site/index-coherence.ts`).
  // Module recrutement commercial (devenir-commercial-ia) — hubs T1+T2 indexables
  // + France + candidature. Route Handler isolé (ne touche pas sitemap.ts).
  "/sitemap-recrutement.xml",
  // Offres d'emploi (/carrieres) — DB-driven (offres publiées indexables).
  "/sitemap-carrieres.xml",
  // Presse DB-driven — migré de la convention metadata vers un Route Handler
  // runtime le 2026-07-31 (audit indexation GSC) : la route metadata était bakée
  // VIDE au build stub pendant que le gate runtime la listait (incohérence
  // index↔route observée en live). Même pattern que blog/knowledge. ⚠️ Listé
  // CONDITIONNELLEMENT (cf. GET) : uniquement si ≥ 1 communiqué publié émis.
  "/sitemap-presse.xml",
  // Avis clients (/avis) — DB-driven runtime : hub + chaque avis publié (avec
  // photo pour Google Images) + facettes curées. Toujours ≥ 2 URLs (hub +
  // deposer) → jamais un urlset vide. Cf. `app/sitemap-avis.xml/route.ts`.
  "/sitemap-avis.xml",
  // Vidéos du studio (/fr/videos, lot W3, ADR 0070) — listé CONDITIONNELLEMENT : seulement si
  // l'interrupteur est allumé ET qu'au moins une vidéo est publiée (sinon la route répond 404).
  // `lastmod` = dernière modification d'une vidéo. Cf. `app/sitemap-videos.xml/route.ts`.
  "/sitemap-videos.xml",
  // Landing du Tour France IA (2026-10-25) — listé CONDITIONNELLEMENT : seulement
  // quand `TOUR_PUBLIC` est vrai (la route rend un urlset vide tant qu'il est faux).
  "/sitemap-tour-france-ia.xml",
  // Cas concrets de la refonte 2027 (hub + pages de cas PUBLIÉES, `app/sitemap-cas-concrets.xml/route.ts`) —
  // listé CONDITIONNELLEMENT : seulement si la clé « cas-concrets » est allumée ET qu'au moins un cas est dans une
  // vague publiée (sinon la route répond 404). `lastmod` = date de la dernière vague publiée.
  "/sitemap-cas-concrets.xml",
];

// Rendu DYNAMIQUE au runtime (2026-07-06). Auparavant `force-static` : l'index
// était pré-rendu au build stub.invalid (ADR 0026) où TOUS les gates DB-aware
// (KB, blog, news, news-evergreen) voient un compte = 0 → ces sub-sitemaps étaient
// EXCLUS de l'index fraîchement déployé, et ne réapparaissaient qu'après la 1re
// revalidation ISR (jusqu'à 1h), à CHAQUE deploy. En `force-dynamic`, le gating
// s'évalue avec la vraie DB à chaque requête → blog/news/KB listés immédiatement.
// La charge origin est absorbée par le cache CDN (`s-maxage=600`, cf. Response).
export const dynamic = "force-dynamic";
export const revalidate = 600;

// EN désactivé (AGENTS.md §EN locale désactivé 2026-05-16) → le sub-sitemap
// `images-en.xml` est volontairement vide ; on ne le référence pas dans l'index
// tant qu'EN n'est pas réactivé (cf. filtre customSitemaps dans GET).
const EN_LOCALE_ENABLED = process.env["EN_LOCALE_ENABLED"] === "true";

/**
 * Audit indexation 2026-05-15 P1-14 — lastmod différencié par catégorie.
 *
 * Avant ce patch : un seul `new Date().toISOString()` partagé par TOUS les
 * sub-sitemaps → Google ignore le signal `lastmod` (tous identiques = suspect).
 *
 * Maintenant : on lit la `MAX(updatedAt)` réelle par source DB. Fail-soft :
 * si la query échoue (P2021 / DB down), on retombe sur un fallback déterministe.
 *
 * Audit indexation 2026-05-18 P0-2 — le fallback était `new Date()` (worker boot
 * time, uniforme sur 13/15 sub-sitemaps → Google désactive le signal lastmod).
 * Corrigé alors en `BUILD_TIME`.
 *
 * Audit fraîcheur 2026-06-08 — `BUILD_TIME` restait du date-gaming : les sub-
 * sitemaps statiques/pSEO (pages, faq, help, villes, services-villes) se
 * déclaraient « modifiés » à CHAQUE deploy sans changement de contenu. Sur un
 * site jeune à faible crawl-budget, Google re-crawle alors de l'inchangé.
 * Fix : fallback figé sur une date éditoriale STABLE. Elle n'est plus recopiée
 * ici : elle vient de `editorialLastmodForSitemapId` (`sitemap.ts`), qui dérive
 * de `EDITORIAL_BASELINE_ISO` (`@/lib/seo/fraicheur`, source unique) et de la
 * fraîcheur réelle par famille (cf. bloc ci-dessous). Les sources DB (news/knowledge/blog)
 * conservent leur `MAX(updatedAt)` réel (signal honnête, gold-standard intact).
 * Cf. `_AUDIT/PLAN-FRESHNESS-EXHAUSTIF-2026-06-08.md`.
 */
// Duplication SUPPRIMÉE (audit indexation 2026-07-31) — ce fichier codait en dur
// `EDITORIAL_BASELINE_ISO = "2026-06-08..."` avec un commentaire « garder en sync
// manuellement » avec `sitemap.ts`. On importe désormais `editorialLastmodForSitemapId`
// depuis `sitemap.ts` : une seule source, et elle porte la fraîcheur RÉELLE par
// famille (dernier commit git des sources, cf. `scripts/gen-content-freshness.mjs`).
function getFallbackLastmod(): string {
  return editorialLastmodForSitemapId("pages").toISOString();
}

async function getDifferentiatedLastmod(): Promise<{
  news: string;
  knowledge: string;
  blog: string;
  fallback: string;
}> {
  const fallback = getFallbackLastmod();
  const result = {
    news: fallback,
    knowledge: fallback,
    blog: fallback,
    fallback,
  };
  try {
    const newsMax = await prisma.articleTranslation.findFirst({
      where: { article: { isNews: true, status: "published" } },
      orderBy: { updatedAt: "desc" },
      select: { updatedAt: true },
    });
    if (newsMax?.updatedAt) result.news = newsMax.updatedAt.toISOString();
  } catch {
    // best-effort
  }
  try {
    const blogMax = await prisma.articleTranslation.findFirst({
      where: { article: { isNews: false, status: "published" } },
      orderBy: { updatedAt: "desc" },
      select: { updatedAt: true },
    });
    if (blogMax?.updatedAt) result.blog = blogMax.updatedAt.toISOString();
  } catch {
    // best-effort
  }
  try {
    const kbMax = await prisma.knowledgeEntry.findFirst({
      where: { status: { in: ["published", "deprecated"] }, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      select: { updatedAt: true },
    });
    if (kbMax?.updatedAt) result.knowledge = kbMax.updatedAt.toISOString();
  } catch {
    // best-effort
  }
  return result;
}

/**
 * Date de la dernière image publiée de la galerie (`updatedAt`, jamais dans le futur), ou `null`.
 * Base absente au build (stub), table absente ou panne : `null`, l'index garde sa date générale.
 */
async function dateDerniereImageGalerie(): Promise<Date | null> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return null;
  try {
    const r = await prisma.imageAsset.aggregate({
      _max: { updatedAt: true },
      where: {
        isActive: true,
        deletedAt: null,
        publishedAt: { not: null },
        updatedAt: { lte: new Date() },
        translations: { some: { languageCode: "fr", isPublished: true } },
        AND: [SANS_IMAGES_RETIREES],
      },
    });
    return r?._max?.updatedAt ?? null;
  } catch {
    return null;
  }
}

function lastmodForGeneratedId(
  id: string,
  lastmods: Awaited<ReturnType<typeof getDifferentiatedLastmod>>,
): string {
  if (id === "blog") return lastmods.blog;
  if (id.startsWith("knowledge-")) return lastmods.knowledge;
  // pages / faq / help / cas-concrets / villes-* / services-villes-* → fraîcheur
  // RÉELLE de la famille (dernier commit git de ses sources), résolue par
  // `editorialLastmodForSitemapId` dans `sitemap.ts` — source unique partagée avec
  // les sub-sitemaps eux-mêmes, donc index et routes ne peuvent plus diverger.
  // Une famille inchangée garde sa date ancienne (pas de date-gaming) ; une famille
  // modifiée voit sa date avancer (le signal manquait depuis le 2026-06-08).
  return editorialLastmodForSitemapId(id).toISOString();
}

/**
 * Un compteur conditionnel (KB, blog, presse, news, evergreen) qui lève une PANNE de base
 * ne vaut pas « 0 » : l'omettre ferait disparaître le plan de l'index, et Google le
 * lirait comme « le plan a disparu ». Tout l'index répond donc 503 + Retry-After + no-store.
 * (« 0 » réussi = vide voulu = plan non listé ; build stub = 200.)
 */
function reponse503Index(err: SitemapDbIndisponibleError): Response {
  console.error(`[sitemap-index] ${err.message} — réponse 503`);
  const r = reponseSitemap503();
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></sitemapindex>\n`,
    { status: r.status, headers: r.headers },
  );
}

function bloc(chemin: string, lastmod: string | null): string {
  const date = lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : "";
  return `  <sitemap>
    <loc>${SITE_URL}${chemin}</loc>${date}
  </sitemap>`;
}

export async function GET(req?: Request): Promise<Response> {
  const sitemaps = await generateSitemaps();
  const lastmods = await getDifferentiatedLastmod();

  // Le sitemap KB n'est référencé que s'il émet RÉELLEMENT au moins une URL.
  //
  // Audit indexation 2026-06-20 — on gate désormais sur le nombre d'entrées
  // EFFECTIVEMENT émises par `listKnowledgeSitemapEntries()` (= APRÈS dédup vs
  // builders TS + filtre FR-translation + URL publique valide), et NON plus sur
  // le compte brut `countKnowledgePublicEntries()`. Constat live : des entrées
  // KB publiques toutes dédupliquées (slugs déjà émis par blog/cas-concrets/faq)
  // donnaient `count > 0` mais `list = 0` → l'index listait un `<urlset>` VIDE
  // que Google flagge « Balise XML manquante : url » — exactement ce que ce gate
  // devait empêcher. On réutilise ici le MÊME calcul que la route
  // `sitemap-knowledge.xml` → cohérence index↔route garantie. Stub-safe
  // (`listKnowledgeSitemapEntries()` => [] au build stub → non listé ; recompté
  // au runtime via ISR/revalidate).
  // P-sitemap-4 : une PANNE de base (SitemapDbIndisponibleError) répond 503 no-store ;
  // seule une erreur autre que la panne tombe en « 0 ».
  // Le sitemap-index ne doit jamais 500 (c'est l'entrée lue à chaque crawl) : une PANNE de
  // base (estPanneBase, y compris PrismaClientInitializationError) lève SitemapDbIndisponibleError
  // et l'index répond 503 + Retry-After + no-store ; seule une erreur hors panne retombe en « 0 »
  // (plan omis, il réapparaît au prochain render réussi via ISR).
  let kbEmittableCount = 0;
  let dateKb: string | null = null;
  try {
    const entrees = await listKnowledgeSitemapEntries(buildExcludeSlugsByType(), { strict: true });
    kbEmittableCount = entrees.length;
    // K8 : mêmes dates que le plan lui-même (éteint : la date actuelle).
    const lastmodPour = await lecteurLastmod(entrees.map((e) => e.url));
    dateKb = plusRecenteDate(entrees.map((e) => lastmodPour(e.url, e.lastModified)));
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) return reponse503Index(err);
    kbEmittableCount = 0;
  }

  // Blog DB-aware — même gating anti-vide que le KB. On réutilise le MÊME builder
  // que la route `sitemap-blog.xml` (`sitemap({id:"blog"})`) → cohérence index↔route
  // garantie. Stub-safe (au build → `[]` → non listé ; recompté au runtime via ISR).
  // Fail-soft : un hoquet DB ne doit JAMAIS 500 l'index (entrée lue à chaque crawl).
  let blogEmittableCount = 0;
  let dateBlog: string | null = null;
  try {
    const entrees = await sitemap({ id: Promise.resolve("blog"), strict: true });
    blogEmittableCount = entrees.length;
    dateBlog = plusRecenteDate(entrees.map((e) => e.lastModified));
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) return reponse503Index(err);
    blogEmittableCount = 0;
  }

  // Presse DB-aware (fix 2026-07-06) — les communiqués sont admin-only/DB (le
  // fallback fixtures a été retiré du rendu, cf. `server/press/queries.ts`). Le
  // builder `presse` lit désormais la DB → vide tant qu'aucun communiqué n'est
  // publié en console (état actuel prod). Même gating anti-vide que blog/KB : on
  // ne liste `/sitemap/presse.xml` que s'il émet ≥ 1 URL, sinon Google lirait un
  // `<urlset>` vide (« Balise XML manquante : url »). Réapparaît automatiquement
  // dès qu'un communiqué est publié. Fail-soft (jamais 500 l'index).
  let presseEmittableCount = 0;
  let datePresse: string | null = null;
  try {
    const entrees = await sitemap({ id: Promise.resolve("presse"), strict: true });
    presseEmittableCount = entrees.length;
    datePresse = plusRecenteDate(entrees.map((e) => e.lastModified));
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) return reponse503Index(err);
    presseEmittableCount = 0;
  }

  // News (Google News, fenêtre 48h) + news-evergreen (90j) — vides en creux d'actu.
  // Même gating anti-vide que KB/blog : on ne les liste que s'ils émettent ≥ 1 URL,
  // sinon Google lit un `<urlset>` vide et le flagge « Balise XML manquante : url »
  // (cas observé le 30/06 sur sitemap-news pendant un creux). Fail-soft.
  let newsEmittableCount = 0;
  try {
    newsEmittableCount = (await listRecentNewsEntries()).length;
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) return reponse503Index(err);
    newsEmittableCount = 0;
  }
  let evergreenEmittableCount = 0;
  try {
    evergreenEmittableCount = (await listEvergreenNewsEntries()).length;
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) return reponse503Index(err);
    evergreenEmittableCount = 0;
  }

  // Règle automatique des avis (src/content/preuves-sociales.ts) : sitemap-avis
  // listé dès qu'au moins un avis est publié. Le helper ne lève jamais.
  const avisEnLigne = await avisPublies();

  // Vidéos : la lecture rend [] si l'interrupteur est éteint ou sur la base factice du build.
  const videosEnLigne = await videosPubliees();

  // Cas concrets 2027 : même calcul que la route `sitemap-cas-concrets.xml` (index et route ne divergent pas).
  // Clé éteinte : le catalogue (2 Mo) n'est même pas chargé. Une configuration de vagues invalide ne doit jamais
  // faire tomber l'index (entrée lue à chaque crawl) : le plan est alors omis, comme la route répond 404.
  let lastmodCasConcrets: string | null = null;
  if (casConcretsAllumes()) {
    try {
      const [
        { planCasConcrets },
        { dateDernierePublication },
        { planSituations, etatSituations },
        { etatEffectifOuPlancher },
      ] = await Promise.all([
        import("@/lib/cas-concrets/plan"),
        import("@/lib/cas-concrets/publication"),
        import("@/lib/cas-concrets/situations-publication"),
        import("@/lib/cas-concrets/etat-effectif"),
      ]);
      const etat = await etatEffectifOuPlancher();
      if (planCasConcrets(etat).length > 0) {
        const dates = [
          dateDernierePublication(etat),
          ...planSituations(etatSituations(etat)).map((e) => e.lastmod),
        ];
        lastmodCasConcrets = new Date(dates.sort().at(-1)!).toISOString();
      }
    } catch (err) {
      console.error("[sitemap-index] plan des cas concrets omis :", err);
    }
  }

  // Fiches de l'équipe indexables (même filtre que le plan des pages) ; lecture tolérante aux stubs et aux pannes.
  let fichesEquipe: Array<{ updatedAt: Date; avecPhoto: boolean }> = [];
  try {
    fichesEquipe = membresIndexablesEquipe(await listPublishedMembers()).map((m) => ({
      updatedAt: m.updatedAt,
      avecPhoto: Boolean(ficheDepuisMembre(m).fiche.photo?.src.startsWith("/equipe/photo/")),
    }));
  } catch {
    fichesEquipe = [];
  }
  const imagesEquipe = fichesEquipe.filter((f) => f.avecPhoto);
  // Pages génériques : dans `equipe.xml` seulement (ni plan « pages », ni images). Même règle et même date
  // que la route ; lecture isolée, une erreur ici ne change rien au reste.
  let generiquesEquipe: Array<{ updatedAt: Date }> = [];
  try {
    if (await generiquesIndexables()) {
      generiquesEquipe = (await listFichesProvisoires()).map((p) => ({
        updatedAt: dateMajPageGenerique(p.provisoireEnLigneAt),
      }));
    }
  } catch {
    generiquesEquipe = [];
  }
  // Le plus récent `updatedAt`, jamais dans le futur (une date postérieure à maintenant est ignorée).
  const plusRecent = (l: ReadonlyArray<{ updatedAt: Date }>): Date | null => {
    const maintenant = new Date();
    return l.reduce<Date | null>(
      (a, f) => (f.updatedAt <= maintenant && (a === null || f.updatedAt > a) ? f.updatedAt : a),
      null,
    );
  };

  // Plan d'images de la galerie : date de la dernière image (même filtre que le plan lui-même).
  const derniereImageGalerie = await dateDerniereImageGalerie();

  // P-sitemap-5 : pages 2 et suivantes des plans d'images découpés (interrupteur éteint : aucune).
  const pagesSuivantes: Record<string, string[]> = {};
  if (decoupageActif()) {
    try {
      pagesSuivantes["/sitemap-images-blog.xml"] = cheminsDesPagesSuivantes(
        "images-blog",
        await compterPagesImagesBlog(),
      );
      pagesSuivantes["/sitemaps/images-fr.xml"] = cheminsDesPagesSuivantes(
        "images-fr",
        await compterPagesImagesFr(),
      );
    } catch (err) {
      if (err instanceof SitemapDbIndisponibleError) return reponse503Index(err);
      console.error("[sitemap-index] pages de découpage omises :", err);
    }
  }

  const customSitemaps = CUSTOM_SITEMAPS.filter((path) => {
    if (path === "/sitemap-knowledge.xml") return kbEmittableCount > 0;
    if (path === "/sitemap-blog.xml") return blogEmittableCount > 0;
    if (path === "/sitemap-presse.xml") return presseEmittableCount > 0;
    // 0 avis publié → /avis/* en 404 → pas de sitemap-avis.
    if (path === "/sitemap-avis.xml") return avisEnLigne;
    // 0 vidéo publiée (ou interrupteur éteint) → /fr/videos/* en 404 → pas de sitemap-videos.
    if (path === "/sitemap-videos.xml") return videosEnLigne.length > 0;
    if (path === "/sitemap-news.xml") return newsEmittableCount > 0;
    if (path === "/sitemap-news-evergreen.xml") return evergreenEmittableCount > 0;
    // `images-en.xml` est vide tant qu'EN est désactivé (301→FR) → ne pas le
    // lister (sinon urlset vide flaggé par GSC). Réapparaît si EN réactivé.
    if (path === "/sitemaps/images-en.xml") return EN_LOCALE_ENABLED;
    // La route répond toujours 200 : Williams (statique) y figure même sans base ni membre publié.
    // Le plan est donc toujours annoncé (il compte au moins le portrait de Williams).
    if (path === "/sitemaps/images-equipe.xml" || path === "/sitemaps/equipe.xml") return true;
    // Tour France IA refermé → landing en 404 → pas de sitemap du Tour.
    if (path === "/sitemap-tour-france-ia.xml") return TOUR_PUBLIC;
    // Clé éteinte ou aucun cas publié → pages de cas en 404 → pas de plan des cas concrets.
    if (path === "/sitemap-cas-concrets.xml") return lastmodCasConcrets !== null;
    return true;
  });

  // P-sitemap-3 : date réelle de chaque plan. Une date lue dans le plan l'emporte ; `null` = le plan ne
  // publie aucune date (pas de <lastmod>) ; `undefined` = illisible à cet instant (date générale).
  const lireDates = async (): Promise<Map<string, string | null | undefined>> => {
    const routes: ReadonlyArray<[string, () => Promise<() => Response | Promise<Response>>]> = [
      ["/sitemap-carrieres.xml", async () => (await import("../sitemap-carrieres.xml/route")).GET],
      ["/sitemap-avis.xml", async () => (await import("../sitemap-avis.xml/route")).GET],
      [
        "/sitemap-recrutement.xml",
        async () => (await import("../sitemap-recrutement.xml/route")).GET,
      ],
      [
        "/sitemap-images-blog.xml",
        async () => (await import("../sitemap-images-blog.xml/route")).GET,
      ],
    ];
    const lues = await Promise.all(
      routes
        .filter(([chemin]) => customSitemaps.includes(chemin))
        .map(async ([chemin, charger]) => {
          const date = await dansLeDelai(charger().then(dateDuPlan), undefined);
          return [chemin, date] as const;
        }),
    );
    return new Map(lues);
  };
  const datesLues = await lireDates();

  // NB : `presse` n'apparaît plus dans `generateSitemaps()` (2026-07-31) — son
  // gate anti-vide vit désormais dans le filtre `customSitemaps` ci-dessus.
  const generatedBlocks = await Promise.all(
    sitemaps.map(async ({ id }) => {
      let lm: string | null = await dansLeDelai(
        sitemap({ id: Promise.resolve(String(id)), strict: true }).then((entrees) =>
          plusRecenteDate(entrees.map((e) => e.lastModified)),
        ),
        null,
      );
      lm ??= lastmodForGeneratedId(String(id), lastmods);
      // Le hub /equipe (plan « pages ») change avec les fiches : le plan suit la plus récente, jamais dans le futur.
      if (String(id) === "pages") {
        const recent = plusRecent(fichesEquipe);
        if (recent && recent.toISOString() > lm) lm = recent.toISOString();
      }
      return bloc(`/sitemap/${id}.xml`, lm);
    }),
  );

  const isoEquipe = (l: ReadonlyArray<{ updatedAt: Date }>) =>
    (plusRecent(l) ?? new Date(lastmods.fallback)).toISOString();
  const dateFicheFondateur = await lastmodFicheFondateur();
  const dateDe = (path: string): string | null => {
    const lue = datesLues.get(path);
    if (lue !== undefined) return lue;
    switch (path) {
      case "/sitemap-cas-concrets.xml":
        return lastmodCasConcrets ?? lastmods.fallback;
      case "/sitemaps/equipe.xml":
        // Tout ce que liste `equipe.xml` : fondateur, fiches publiées, pages génériques.
        return isoEquipe([{ updatedAt: dateFicheFondateur }, ...fichesEquipe, ...generiquesEquipe]);
      case "/sitemaps/images-equipe.xml":
        // Le portrait du fondateur (statique) figure toujours dans ce plan, à sa date de révision.
        return isoEquipe([{ updatedAt: dateRevisionFondateur() }, ...imagesEquipe]);
      case "/sitemaps/images-fr.xml":
        return derniereImageGalerie?.toISOString() ?? lastmods.fallback;
      case "/sitemap-videos.xml":
        return videosEnLigne.length > 0
          ? derniereModification(videosEnLigne).toISOString()
          : lastmods.fallback;
      case "/sitemap-news.xml":
      case "/sitemap-news-evergreen.xml":
        return lastmods.news;
      case "/sitemap-knowledge.xml":
        return dateKb ?? lastmods.knowledge;
      case "/sitemap-blog.xml":
        return dateBlog ?? lastmods.blog;
      case "/sitemap-presse.xml":
        return datePresse ?? lastmods.fallback;
      case "/sitemap-images-blog.xml":
        return lastmods.blog;
      // Plans d'images statiques et Tour : leurs adresses ne portent aucune date.
      case "/sitemap-images-services.xml":
      case "/sitemap-images-villes-t1.xml":
      case "/sitemap-images-villes-t2.xml":
      case "/sitemap-images-villes-t3-t4.xml":
      case "/sitemap-tour-france-ia.xml":
      case "/sitemaps/images-en.xml":
        return null;
      default:
        return lastmods.fallback;
    }
  };
  // Les pages suivantes d'un plan découpé portent la même date que sa page 1.
  const customBlocks = customSitemaps.map((path) => {
    const lm = dateDe(path);
    return [path, ...(pagesSuivantes[path] ?? [])].map((p) => bloc(p, lm)).join("\n");
  });

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...generatedBlocks, ...customBlocks].join("\n")}
</sitemapindex>
`;

  return reponseSitemapConditionnelle(req, body, {
    "Content-Type": "application/xml; charset=utf-8",
    // Audit indexation 2026-05-18 P1-13 — réduction `s-maxage=86400` (24h)
    // → `s-maxage=600` (10 min). Avant : Cloudflare cachait l'index 24h ce qui
    // masquait les nouvelles URLs jusqu'à 24h après publish. Maintenant : CDN
    // refresh sous 10 min après publish d'un Article tier-1 ou promotion ville.
    // Charge origin négligeable car ISR Next 16 (`revalidate=3600`) sert depuis
    // memory cache du worker.
    "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
  });
}
