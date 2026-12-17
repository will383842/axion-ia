/**
 * Corps v2027 du centre d'aide : hub, thème, article. Serveur seulement, sans JavaScript client.
 * Gardé de l'ancienne version : toutes les URL, les H1, l'extrait « En bref » (`data-aeo="tldr"`), le découpage en paragraphes,
 * le bandeau « contenu IA-assisté » (art. 50 AI Act), les « Voir aussi », l'auteur (Person), les JSON-LD, le lien Markdown alternatif.
 * Retiré : la photo de bibliothèque et le schéma en constellation (remplacés par une illustration en SVG, sans texte).
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { AiContentDisclaimer } from "@/components/marketing/AiContentDisclaimer";
import {
  SITE_EDITORIAL_DATE,
  SITE_URL,
  buildCollectionPageJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";
import { buildArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";

import { HUB_AIDE } from "./contenu-2027";
import { paragraphes, themesDe, type ArticleAide, type ThemeAide } from "./donnees";

const url = (slug: string) => `/centre-aide/${slug}`;
const urlTheme = (slug: string) => `/centre-aide/categorie/${slug}`;

function Lien({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={`/fr${href}`} prefetch={false}>
      {children}
    </Link>
  );
}

function Illustration() {
  return (
    <svg
      className="ai-ill"
      viewBox="0 0 320 240"
      width="320"
      height="240"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="40"
        y="30"
        width="240"
        height="170"
        rx="18"
        fill="var(--color-paper)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <rect x="64" y="58" width="120" height="14" rx="7" fill="var(--color-terracotta)" />
      <rect x="64" y="88" width="190" height="10" rx="5" fill="var(--color-sand-deep)" />
      <rect x="64" y="110" width="190" height="10" rx="5" fill="var(--color-sand-deep)" />
      <rect x="64" y="132" width="140" height="10" rx="5" fill="var(--color-sand-deep)" />
      <circle
        cx="244"
        cy="176"
        r="30"
        fill="var(--color-pep-safran)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <path
        d="M233 168c0-8 6-12 12-12s12 4 12 11c0 9-12 9-12 17m0 8v2"
        fill="none"
        stroke="var(--color-mocha)"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ArticleCarte({ a }: { a: ArticleAide }) {
  return (
    <li>
      <Lien href={url(a.slug)}>
        <span className="ai-th">{a.categorie}</span>
        <strong>{a.titre}</strong>
        <span className="ai-ex">{a.extrait}</span>
      </Lien>
    </li>
  );
}

export function CorpsHubAide2027({ articles }: { articles: ReadonlyArray<ArticleAide> }) {
  const themes = themesDe(articles);
  const pageJsonLd = buildCollectionPageJsonLd({
    locale: "fr",
    path: "/centre-aide",
    name: "Centre d'aide · Axion-IA.com",
    speakable: { selectors: ["[data-aeo='help-intro']"] },
  });
  const liste = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Articles d'aide Axion-IA.com",
    itemListElement: articles.map((a, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/fr${url(a.slug)}`,
      name: a.titre,
    })),
  };
  return (
    <CadrePage2027 cle="aide">
      <FeuillePage2027 cle="aide" />
      <JsonLd graphe={[pageJsonLd, liste]} />
      <section className="ai-hero" aria-labelledby="ai-h1">
        <div className="p27-in ai-hero-g">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Centre d'aide", href: "/centre-aide" },
              ]}
            />
            <Titre id="ai-h1" niveau={1} texte={HUB_AIDE.h1} />
            <p className="ai-intro" data-aeo="help-intro" data-en-bref>
              {HUB_AIDE.intro}
            </p>
          </div>
          <div className="ai-vis">
            <Illustration />
          </div>
        </div>
      </section>

      <section className="ai-sec" aria-labelledby="ai-themes">
        <div className="p27-in">
          <Titre id="ai-themes" niveau={2} texte="Les thèmes" />
          <ul className="ai-tuiles">
            {themes.map((t: ThemeAide) => (
              <li key={t.slug}>
                <Lien href={urlTheme(t.slug)}>
                  <strong>{t.nom}</strong>
                  <span>
                    {t.articles.length} article{t.articles.length > 1 ? "s" : ""}
                  </span>
                </Lien>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="ai-sec ai-sec--sable" aria-labelledby="ai-questions">
        <div className="p27-in">
          <Titre id="ai-questions" niveau={2} texte="Toutes les questions" />
          <ul className="ai-cartes">
            {articles.map((a) => (
              <ArticleCarte key={a.slug} a={a} />
            ))}
          </ul>
        </div>
      </section>

      <section className="ai-sec" aria-labelledby="ai-loin">
        <div className="p27-in">
          <Titre id="ai-loin" niveau={2} texte="Pour aller plus loin" />
          <ul className="ai-plus">
            {HUB_AIDE.pourAllerPlusLoin.map((l) => (
              <li key={l.href}>
                <Lien href={l.href}>{l.libelle}</Lien>
              </li>
            ))}
          </ul>
          <p className="ai-nonc">
            Question non couverte ? <Lien href="/contact">Contactez-nous</Lien>.
          </p>
        </div>
      </section>
    </CadrePage2027>
  );
}

export function CorpsThemeAide2027({
  slug,
  nom,
  articles,
  tousThemes,
}: {
  slug: string;
  nom: string;
  articles: ReadonlyArray<ArticleAide>;
  tousThemes: ReadonlyArray<ThemeAide>;
}) {
  const n = articles.length;
  const collection = buildCollectionPageJsonLd({
    locale: "fr",
    path: urlTheme(slug),
    name: `${nom} — Aide Axion-IA.com`,
    inLanguage: "fr",
    isPartOf: { "@type": "WebSite", name: "Axion-IA.com", url: SITE_URL },
    speakable: { selectors: ["[data-aeo='category-desc']"] },
    hasPart: articles.map((a) => ({
      "@type": "Article",
      headline: a.titre,
      description: a.extrait,
      url: `${SITE_URL}/fr${url(a.slug)}`,
    })),
  });
  const liste = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Centre d'aide · ${nom}`,
    numberOfItems: n,
    itemListElement: articles.map((a, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: a.titre,
      url: `${SITE_URL}/fr${url(a.slug)}`,
    })),
  };
  const autres = tousThemes.filter((t) => t.slug !== slug);
  return (
    <CadrePage2027 cle="aide">
      <FeuillePage2027 cle="aide" />
      <JsonLd graphe={[collection, liste]} />
      <section className="ai-hero" aria-labelledby="ai-h1">
        <div className="p27-in ai-hero-g">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Centre d'aide", href: "/centre-aide" },
                { nom, href: urlTheme(slug) },
              ]}
            />
            <Titre id="ai-h1" niveau={1} texte={{ avant: "Catégorie ", accent: nom }} />
            <p className="ai-intro" data-aeo="category-desc" data-en-bref>
              {n} article{n > 1 ? "s" : ""} d&apos;aide dans cette catégorie. Réponses courtes,
              sources vérifiées, mise à jour régulière.
            </p>
            <p className="ai-act">
              <Link className="p27-btn" href="/fr/centre-aide" prefetch={false}>
                Tout le centre d&apos;aide
              </Link>
            </p>
          </div>
          <div className="ai-vis">
            <Illustration />
          </div>
        </div>
      </section>
      <section className="ai-sec" aria-labelledby="ai-arts">
        <div className="p27-in">
          <Titre id="ai-arts" niveau={2} texte="Les questions du thème" />
          <ul className="ai-cartes">
            {articles.map((a) => (
              <ArticleCarte key={a.slug} a={a} />
            ))}
          </ul>
        </div>
      </section>
      <section className="ai-sec ai-sec--sable" aria-labelledby="ai-autres">
        <div className="p27-in">
          <Titre id="ai-autres" niveau={2} texte="Les autres thèmes" />
          <ul className="ai-plus">
            {autres.map((t) => (
              <li key={t.slug}>
                <Lien href={urlTheme(t.slug)}>{t.nom}</Lien>
              </li>
            ))}
            <li>
              <Lien href="/contact">Poser une question</Lien>
            </li>
          </ul>
        </div>
      </section>
    </CadrePage2027>
  );
}

export function CorpsArticleAide2027({
  article,
  voirAussi,
}: {
  article: ArticleAide;
  voirAussi: ReadonlyArray<ArticleAide>;
}) {
  const a = article;
  const article_ld = buildArticleJsonLd({
    title: a.titre,
    description: a.extrait,
    slug: a.slug,
    locale: "fr",
    publishedAt: SITE_EDITORIAL_DATE,
    updatedAt: SITE_EDITORIAL_DATE,
    urlSegment: "centre-aide",
    section: a.categorie,
  });
  const page_ld = buildWebPageJsonLd({
    locale: "fr",
    path: url(a.slug),
    name: a.titre,
    mainEntity: {
      "@type": "Question",
      name: a.titre,
      acceptedAnswer: { "@type": "Answer", text: a.extrait || a.corps.slice(0, 300) },
    },
  });
  const personne = buildPersonWilliamsJsonLd("fr");
  return (
    <CadrePage2027 cle="aide-article">
      <FeuillePage2027 cle="aide" />
      <link rel="alternate" type="text/markdown" href={`/api/markdown/centre-aide/${a.slug}`} />
      <JsonLd graphe={[article_ld, page_ld, personne]} />
      <section className="ai-hero" aria-labelledby="ai-h1">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Centre d'aide", href: "/centre-aide" },
              { nom: a.categorie, href: urlTheme(a.categorieSlug) },
              { nom: a.titre, href: url(a.slug) },
            ]}
          />
          <p className="ai-chip">{a.categorie}</p>
          <Titre id="ai-h1" niveau={1} texte={a.titre} />
          <ul className="ai-pastilles">
            <li>Lecture {a.lectureMin} min</li>
            <li>Réponse courte</li>
            <li>Mise à jour trimestrielle</li>
          </ul>
        </div>
      </section>
      <section className="ai-sec" aria-label="La réponse">
        <div className="p27-in ai-art">
          {a.extrait ? (
            <aside className="ai-bref tldr-answer" role="doc-tip" data-aeo="tldr" data-en-bref>
              <p className="ai-bref-t">En bref</p>
              <p>{a.extrait}</p>
            </aside>
          ) : null}
          <div className="ai-corps">
            {paragraphes(a.corps).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <AiContentDisclaimer locale="fr" />
        </div>
      </section>
      <section className="ai-sec ai-sec--sable" aria-labelledby="ai-voir">
        <div className="p27-in">
          <Titre id="ai-voir" niveau={2} texte="Voir aussi" />
          <ul className="ai-plus">
            {voirAussi.map((o) => (
              <li key={o.slug}>
                <Lien href={url(o.slug)}>{o.titre}</Lien>
              </li>
            ))}
            <li>
              <Lien href="/centre-aide">Tout le centre d&apos;aide</Lien>
            </li>
            <li>
              <Lien href="/transparence">Transparence sur l&apos;IA</Lien>
            </li>
            <li>
              <Lien href="/contact">Poser une question</Lien>
            </li>
          </ul>
        </div>
      </section>
    </CadrePage2027>
  );
}
