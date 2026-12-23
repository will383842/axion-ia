import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FOUNDER } from "@/lib/brand";
import { urlCarteParDefaut } from "@/lib/seo";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { buildArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { fetchPublicKbBySlug } from "@/lib/knowledge/public-fetch";
import { sanitizeTiptapHtml } from "@/lib/knowledge/tiptap-sanitize";
import { findRelatedKbEntries } from "@/lib/knowledge/related-entries";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import {
  buildToc,
  extractKeyFact,
  extractSources,
  sourcesToCitations,
} from "@/lib/knowledge/article-enrich";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import { AppelFinal2027, Feuille2027, dateLongue, typoFr } from "../../../actualites/_v2027/commun";
import { MENTION_IA_FICHE_2027, libelleType2027 } from "../../_v2027/contenu-2027";

/** Au-delà, le H1 quitte la grande taille (feuille `actualites-connaissances.css`). */
const TITRE_LARGE_MAX = 60;

/** Chiffre-clé d'une fiche liée (tuile de fiche chiffre), comme sur la liste. */
function faitLiee(f: { type: string; title: string; excerpt: string | null }) {
  return extractKeyFact({ type: f.type, title: f.title, excerpt: f.excerpt });
}

export type FicheDetail = NonNullable<Awaited<ReturnType<typeof fetchPublicKbBySlug>>>;

/**
 * Fiche de connaissance v2027 : corps serveur. Mêmes données, même assainissement du corps, mêmes sources, mêmes fiches
 * liées et même JSON-LD (Article + Person) que l'ancienne page ; seuls l'habillage et l'ordre des blocs changent
 * (maquette `maquette-connaissances-fiche.html`). Aucune FAQ n'est inventée : la base n'en porte pas.
 */
export async function CorpsConnaissance2027({ entry }: { entry: FicheDetail }) {
  const slug = entry.slug;
  // Affichage seulement : le JSON-LD garde `entry.title`.
  const titre = titreAffichable(entry.title);
  const typeLabel = libelleType2027(String(entry.type), slug);
  const fait = extractKeyFact({ type: entry.type, title: entry.title, excerpt: entry.excerpt });
  const sources = extractSources(entry.body);
  const citations = sourcesToCitations(sources);
  const { html: brut, toc } = buildToc(sanitizeTiptapHtml(entry.body));
  const html = prefixerLiensInternes(brut, "fr");
  const liees = await findRelatedKbEntries(slug, { limit: 6 });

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
    imageUrl: urlCarteParDefaut(`/connaissances/${slug}`),
    imageAlt: `Carte d'aperçu de la fiche « ${entry.title} », Axion-IA.com`,
    ...(entry.readingTime ? { readingTimeMinutes: entry.readingTime } : {}),
    ...(entry.wordCount ? { wordCount: entry.wordCount } : {}),
    ...(citations.length > 0 ? { citations } : {}),
  });

  return (
    <CadrePage2027 cle="connaissances">
      <Feuille2027 />
      <link rel="alternate" type="text/markdown" href={`/api/markdown/connaissances/${slug}`} />
      <JsonLd graphe={[articleJsonLd, buildPersonWilliamsJsonLd("fr")]} />
      <article>
        <header className="p27-sec p27-sec--peche ac-top" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Connaissances", href: "/connaissances" },
                { nom: entry.title, nomVisible: titre, href: `/connaissances/${slug}` },
              ]}
            />
            <Link className="ac-retour" href="/fr/connaissances" prefetch={false}>
              ‹ Connaissances
            </Link>
            <p className="ac-type">{typeLabel}</p>
            <Titre
              niveau={1}
              texte={typoFr(titre)}
              id="hero-heading"
              large={titre.length <= TITRE_LARGE_MAX}
            />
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
                  Mis à jour le{" "}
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
                  <p className="ac-cat">{libelleType2027(f.type, f.slug)}</p>
                  {faitLiee(f) ? <p className="ac-nb">{faitLiee(f)?.value}</p> : null}
                  <h3 className="ac-t">
                    <Link href={`/fr/connaissances/${f.slug}`} prefetch={false}>
                      {typoFr(titreAffichable(f.title))}
                    </Link>
                  </h3>
                  {!faitLiee(f) && f.excerpt ? (
                    <p className="ac-chapo">{typoFr(f.excerpt)}</p>
                  ) : null}
                </article>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <AppelFinal2027
        titre={{ avant: "Et dans ", accent: "votre entreprise", apres: "\u00a0?" }}
        depuis="connaissances-fiche"
      />
    </CadrePage2027>
  );
}
