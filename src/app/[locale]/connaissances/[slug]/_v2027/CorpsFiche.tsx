import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FOUNDER } from "@/lib/brand";
import { SITE_URL } from "@/lib/seo";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { buildArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { fetchPublicKbBySlug } from "@/lib/knowledge/public-fetch";
import { getServiceForEntrySlug } from "@/lib/knowledge/readers";
import { getServiceCta } from "@/lib/knowledge/service-binding";
import { sanitizeTiptapHtml } from "@/lib/knowledge/tiptap-sanitize";
import { findRelatedKbEntries } from "@/lib/knowledge/related-entries";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import {
  buildToc,
  extractKeyFact,
  extractSources,
  sourcesToCitations,
} from "@/lib/knowledge/article-enrich";
import { AppelFinal2027, Feuille2027, Visuel, dateLongue } from "../../../actualites/_v2027/commun";
import { MENTION_IA_FICHE_2027, libelleType2027 } from "../../_v2027/contenu-2027";

/**
 * Bloc « Aller plus loin » v2027 (remplace le composant partagé, dont l'étiquette de 13 px passait sous les 16 px).
 * Même logique : masqué si la fiche n'est rattachée à aucun service ; aucun prix.
 */
function PlusLoin2027({
  service,
}: {
  service: Parameters<typeof getServiceCta>[0] | null | undefined;
}) {
  const cta = service ? getServiceCta(service) : null;
  if (!cta) return null;
  const label = cta.labelFr.replace(/^Découvrir /, "");
  return (
    <Section fond="sable" id="aller-plus-loin" etiquette="t-plus-loin">
      <Titre
        niveau={2}
        texte={{ avant: "Aller plus loin : concrétisez avec ", accent: `« ${label} »`, apres: "" }}
        id="t-plus-loin"
      />
      <p>Passez à l’action sur vos vrais dossiers, avec les collaborateurs d’Axion-IA.com.</p>
      <div className="ac-act">
        <Link className="p27-btn" href={`/fr${cta.href}`} prefetch={false}>
          {cta.labelFr} →
        </Link>
      </div>
    </Section>
  );
}

export type FicheDetail = NonNullable<Awaited<ReturnType<typeof fetchPublicKbBySlug>>>;

/**
 * Fiche de connaissance v2027 : corps serveur. Mêmes données, même assainissement du corps, mêmes sources, mêmes fiches
 * liées et même JSON-LD (Article + Person) que l'ancienne page ; seuls l'habillage et l'ordre des blocs changent
 * (maquette `maquette-connaissances-fiche.html`). Aucune FAQ n'est inventée : la base n'en porte pas.
 */
export async function CorpsConnaissance2027({ entry }: { entry: FicheDetail }) {
  const slug = entry.slug;
  const service = await getServiceForEntrySlug(slug);
  const typeLabel = libelleType2027(String(entry.type));
  const fait = extractKeyFact({ type: entry.type, title: entry.title, excerpt: entry.excerpt });
  const sources = extractSources(entry.body);
  const citations = sourcesToCitations(sources);
  const { html: brut, toc } = buildToc(sanitizeTiptapHtml(entry.body));
  const html = prefixerLiensInternes(brut, "fr");
  const [liees, connexes] = await Promise.all([
    findRelatedKbEntries(slug, { limit: 6 }),
    findRelatedArticles({ currentSlug: slug, currentTitle: entry.title, locale: "fr", limit: 3 }),
  ]);

  const ex = entry.excerpt?.trim();
  // Évite la répétition titre = extrait (fréquent sur les fiches chiffre).
  const montreExtrait = Boolean(
    ex && !ex.toLowerCase().startsWith(entry.title.trim().slice(0, 24).toLowerCase()),
  );
  // Colonne latérale seulement s'il y a des sources ou un sommaire (classes assemblées hors du JSX : Prettier ne les touche pas).
  const classeCorps = ["ac-corps", sources.length > 0 || toc.length >= 3 ? "ac-corps--lat" : ""]
    .filter(Boolean)
    .join(" ");
  const modifiee = entry.updatedAt && entry.updatedAt.getTime() !== entry.publishedAt?.getTime();

  const articleJsonLd = buildArticleJsonLd({
    title: entry.title,
    description: entry.excerpt ?? entry.title,
    slug,
    locale: "fr",
    publishedAt: entry.publishedAt ?? entry.updatedAt,
    updatedAt: entry.updatedAt,
    section: "Connaissances IA",
    urlSegment: "connaissances",
    imageUrl: `${SITE_URL}/api/og?title=${encodeURIComponent(entry.metaTitle ?? entry.title)}`,
    imageAlt: entry.title,
    ...(entry.readingTime ? { readingTimeMinutes: entry.readingTime } : {}),
    ...(entry.wordCount ? { wordCount: entry.wordCount } : {}),
    ...(citations.length > 0 ? { citations } : {}),
  });

  return (
    <CadrePage2027 cle="connaissances">
      <Feuille2027 />
      <link rel="alternate" type="text/markdown" href={`/api/markdown/connaissances/${slug}`} />
      <JsonLd
        graphe={[
          articleJsonLd,
          buildPersonWilliamsJsonLd("fr"),
          connexes.length > 0
            ? {
                "@context": "https://schema.org",
                "@type": "ItemList",
                name: "À lire aussi",
                itemListElement: connexes.map((r, i) => ({
                  "@type": "ListItem",
                  position: i + 1,
                  url: `${SITE_URL}/fr/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`,
                  name: r.title,
                })),
              }
            : null,
        ]}
      />
      <article>
        <header className="p27-sec p27-sec--peche ac-top" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Connaissances", href: "/connaissances" },
                { nom: entry.title, href: `/connaissances/${slug}` },
              ]}
            />
            <Link className="ac-retour" href="/fr/connaissances" prefetch={false}>
              ‹ Connaissances
            </Link>
            <p className="ac-type">{typeLabel}</p>
            <Titre niveau={1} texte={entry.title} id="hero-heading" large />
            {fait ? (
              <div className="ac-chiffre">
                <p className="ac-nb">{fait.value}</p>
                <div>
                  <p data-en-bref data-aeo="answer">
                    {fait.context}
                  </p>
                  {fait.source ? <p className="ac-meta">Source : {fait.source}</p> : null}
                </div>
              </div>
            ) : montreExtrait ? (
              <p className="ac-chapo-h" data-en-bref data-aeo="answer">
                {entry.excerpt}
              </p>
            ) : null}
            <p className="ac-by">
              <span>
                Par{" "}
                <Link href={`/fr${FOUNDER.pagePath}`} prefetch={false}>
                  {FOUNDER.fullName}
                </Link>
                {FOUNDER.jobTitleFr ? `, ${FOUNDER.jobTitleFr}` : null}
              </span>
              {entry.publishedAt ? (
                <span>
                  Publiée le{" "}
                  <time dateTime={entry.publishedAt.toISOString()}>
                    {dateLongue(entry.publishedAt)}
                  </time>
                </span>
              ) : null}
              {modifiee ? (
                <span>
                  Mise à jour le{" "}
                  <time dateTime={entry.updatedAt.toISOString()}>
                    {dateLongue(entry.updatedAt)}
                  </time>
                </span>
              ) : null}
              {entry.readingTime ? <span>{entry.readingTime} min de lecture</span> : null}
            </p>
          </div>
        </header>

        <div className="p27-sec">
          <div className="p27-in">
            <div className={classeCorps}>
              <div>
                <div className="ac-art" dangerouslySetInnerHTML={{ __html: html }} />
                <p className="ac-ia">
                  <strong>Rédaction.</strong> {MENTION_IA_FICHE_2027}{" "}
                  <Link href="/fr/transparence" prefetch={false}>
                    Notre transparence sur l’IA
                  </Link>
                  .
                </p>
              </div>
              {sources.length > 0 || toc.length >= 3 ? (
                <aside className="ac-aside" aria-label="Sources et sommaire">
                  {sources.length > 0 ? (
                    <div className="ac-boite">
                      <b>Sources</b>
                      <ul>
                        {sources.map((s) => (
                          <li key={`${s.label}-${s.href ?? ""}`}>
                            {s.href ? (
                              <a href={s.href} target="_blank" rel="nofollow noopener noreferrer">
                                {s.label}
                              </a>
                            ) : (
                              s.label
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {toc.length >= 3 ? (
                    <nav className="ac-som" aria-labelledby="t-som">
                      <b id="t-som">Dans cette fiche</b>
                      <ol>
                        {toc.map((h) => (
                          <li key={h.id}>
                            <a href={`#${h.id}`}>{h.text}</a>
                          </li>
                        ))}
                      </ol>
                    </nav>
                  ) : null}
                </aside>
              ) : null}
            </div>
          </div>
        </div>
      </article>

      {liees.length >= 2 ? (
        <Section fond="sable" id="lies" etiquette="t-lies">
          <Titre niveau={2} texte={{ avant: "Fiches ", accent: "liées" }} id="t-lies" />
          <ul className="ac-grille ac-grille--3">
            {liees.map((f) => (
              <li key={f.slug}>
                <article className="ac-tuile">
                  <p className="ac-cat">{libelleType2027(f.type)}</p>
                  <h3 className="ac-t">
                    <Link href={`/fr/connaissances/${f.slug}`} prefetch={false}>
                      {f.title}
                    </Link>
                  </h3>
                  {f.excerpt ? <p className="ac-chapo">{f.excerpt}</p> : null}
                </article>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {connexes.length > 0 ? (
        <Section id="lire-aussi" etiquette="t-lire-aussi">
          <Titre niveau={2} texte={{ avant: "À lire ", accent: "aussi" }} id="t-lire-aussi" />
          <ul className="ac-grille ac-grille--3">
            {connexes.map((r) => {
              const href = `/fr/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`;
              return (
                <li key={r.slug}>
                  <article className="ac-carte">
                    <Link href={href} prefetch={false} tabIndex={-1} aria-hidden="true">
                      <Visuel
                        src={r.imageUrl ?? "/api/og/article/generale"}
                        alt=""
                        tailles="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw"
                      />
                    </Link>
                    <div className="ac-txt">
                      <h3 className="ac-t">
                        <Link href={href} prefetch={false}>
                          {r.title}
                        </Link>
                      </h3>
                      {r.excerpt ? <p className="ac-chapo">{r.excerpt}</p> : null}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      <PlusLoin2027 service={service} />

      <AppelFinal2027
        titre={{ avant: "Et dans ", accent: "votre entreprise", apres: " ?" }}
        depuis="connaissances-fiche"
      />
    </CadrePage2027>
  );
}
