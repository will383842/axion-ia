/**
 * Corps v2027 du centre d'aide : hub, thème, article. Serveur seulement, sans JavaScript client.
 * Gardé de l'ancienne version : toutes les URL, les H1, l'extrait « En bref » (`data-aeo="tldr"`), le découpage en paragraphes,
 * le bandeau « contenu IA-assisté » (art. 50 AI Act), les « Voir aussi », l'auteur (Person), les JSON-LD, le lien Markdown alternatif.
 * Retiré : la photo de bibliothèque et le schéma en constellation (remplacés par une illustration en SVG, sans texte).
 * Mise en page : maquettes 38-legal-aide du 19/12/2026 (pictogrammes, blocs d'étapes, bloc final sombre). Seul JavaScript
 * client : le champ de recherche du hub (`RechercheAide.tsx`), fichier à part.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  SITE_EDITORIAL_DATE,
  SITE_URL,
  buildCollectionPageJsonLd,
  buildQAPageJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";
import { buildArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";

import { FINALE_AIDE, HUB_AIDE, MAJ_AIDE } from "./contenu-2027";
import { paragraphes, themesDe, type ArticleAide, type ThemeAide } from "./donnees";
import { FlecheAide, PicAide } from "./icones-aide";
import { RechercheAide } from "./RechercheAide";
import { THEMES_VISUEL } from "./structure-2027";

const url = (slug: string) => `/centre-aide/${slug}`;
const urlTheme = (slug: string) => `/centre-aide/categorie/${slug}`;

function Lien({
  href,
  children,
  classe,
}: {
  href: string;
  children: React.ReactNode;
  classe?: string;
}) {
  return (
    <Link href={`/fr${href}`} prefetch={false} className={classe}>
      {children}
    </Link>
  );
}

function Illustration() {
  return (
    <svg
      className="ai-ill"
      viewBox="0 0 320 280"
      width="320"
      height="280"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="30"
        y="30"
        width="190"
        height="120"
        rx="26"
        fill="var(--color-paper)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <path
        d="M70 150l-6 38 40-38"
        fill="var(--color-paper)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M105 82c0-12 9-20 21-20s21 7 21 18c0 9-6 13-12 17-5 3-7 6-7 12m0 12v3"
        fill="none"
        stroke="var(--color-terracotta)"
        strokeWidth="11"
        strokeLinecap="round"
      />
      <rect
        x="120"
        y="160"
        width="170"
        height="92"
        rx="24"
        fill="var(--color-pep-safran)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <path
        d="m150 206 16 16 34-36"
        fill="none"
        stroke="var(--color-mocha)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="214" y="200" width="56" height="9" rx="4.5" fill="var(--color-mocha)" />
      <rect x="214" y="218" width="40" height="9" rx="4.5" fill="var(--color-mocha)" />
    </svg>
  );
}

const VISUEL_DEFAUT = { icone: "chat", teinte: "sable" } as const;
const visuelTheme = (slug: string) => THEMES_VISUEL[slug] ?? VISUEL_DEFAUT;

function ArticleCarte({ a, avecTheme = true }: { a: ArticleAide; avecTheme?: boolean }) {
  const t = visuelTheme(a.categorieSlug);
  return (
    <li>
      <Lien href={url(a.slug)}>
        <span className={`ai-pt tt-${t.teinte}`}>
          <PicAide nom={t.icone} />
        </span>
        <span className="ai-tx">
          {avecTheme ? <small>{a.categorie}</small> : null}
          <b>{a.titre}</b>
          <span className="ai-ex">{a.extrait}</span>
        </span>
        <FlecheAide />
      </Lien>
    </li>
  );
}

/** Dernier bloc sombre des trois pages (maquette) : un lien « Nous écrire », aucun second « Réserver un appel ». */
function Finale() {
  return (
    <section className="ai-nuit" aria-labelledby="t-final">
      <div className="p27-in">
        <Titre id="t-final" niveau={2} texte={FINALE_AIDE.titre} />
        <p className="ai-st">{FINALE_AIDE.appui}</p>
        <p className="ai-actions">
          <Link className="ai-btn" href="/fr/contact" prefetch={false}>
            Nous écrire
            <FlecheAide />
          </Link>
        </p>
      </div>
    </section>
  );
}

export function CorpsHubAide2027({ articles }: { articles: ReadonlyArray<ArticleAide> }) {
  const themes = themesDe(articles);
  const pageJsonLd = buildCollectionPageJsonLd({
    locale: "fr",
    path: "/centre-aide",
    name: "Centre d'aide · Axion-IA.com",
    speakable: { selectors: ["#ai-h1", "[data-en-bref]"] },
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
      <section className="ai-hero ai-hero--hub" aria-labelledby="ai-h1">
        <div className="p27-in ai-hero-g">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Centre d’aide", href: "/centre-aide" },
              ]}
            />
            <p className="ai-chip">
              <span className="ai-icm">
                <PicAide nom="chat" />
              </span>
              Centre d’aide
            </p>
            <Titre id="ai-h1" niveau={1} texte={HUB_AIDE.h1} />
            <p className="ai-intro" data-aeo="help-intro" data-en-bref>
              {HUB_AIDE.intro}
            </p>
            <ul className="ai-chiffres">
              <li>
                <b>{articles.length}</b>
                <span>questions</span>
              </li>
              <li>
                <b>{themes.length}</b>
                <span>thèmes</span>
              </li>
            </ul>
            <RechercheAide />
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
            {themes.map((t: ThemeAide) => {
              const v = visuelTheme(t.slug);
              return (
                <li key={t.slug}>
                  <Lien href={urlTheme(t.slug)} classe={`tt-${v.teinte}`}>
                    <span className="ai-ic">
                      <PicAide nom={v.icone} />
                    </span>
                    <span className="ai-tx">
                      <b>{t.nom}</b>
                      <small>
                        {t.articles.length} article{t.articles.length > 1 ? "s" : ""}
                        <FlecheAide />
                      </small>
                    </span>
                  </Lien>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="ai-sec ai-sec--sable" aria-labelledby="ai-questions">
        <div className="p27-in">
          <Titre id="ai-questions" niveau={2} texte="Toutes les questions" />
          <ul className="ai-liste" id="a-liste">
            {articles.map((a) => (
              <ArticleCarte key={a.slug} a={a} />
            ))}
          </ul>
        </div>
      </section>

      <section className="ai-sec" aria-labelledby="ai-loin">
        <div className="p27-in">
          <Titre id="ai-loin" niveau={2} texte="Pour aller plus loin" />
          <ul className="ai-liste ai-liste--liens">
            {HUB_AIDE.pourAllerPlusLoin.map((l) => (
              <li key={l.href}>
                <Lien href={l.href}>
                  <span className="ai-tx">
                    <b>{l.libelle}</b>
                  </span>
                  <FlecheAide />
                </Lien>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <Finale />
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
  const v = THEMES_VISUEL[slug];
  const visuel = visuelTheme(slug);
  const intro =
    v?.intro ??
    `${n} article${n > 1 ? "s" : ""} d'aide dans cette catégorie. Réponses courtes, sources vérifiées.`;
  const collection = buildCollectionPageJsonLd({
    locale: "fr",
    path: urlTheme(slug),
    name: `${nom} — Aide Axion-IA.com`,
    inLanguage: "fr",
    isPartOf: { "@type": "WebSite", name: "Axion-IA.com", url: SITE_URL },
    dateModified: MAJ_AIDE.iso,
    speakable: { selectors: ["#ai-h1", "[data-en-bref]"] },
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
                { nom: "Centre d’aide", href: "/centre-aide" },
                { nom, href: urlTheme(slug) },
              ]}
            />
            <p className="ai-chip">
              <span className="ai-icm">
                <PicAide nom={visuel.icone} />
              </span>
              Centre d’aide
            </p>
            <Titre id="ai-h1" niveau={1} texte={{ accent: nom }} />
            <p className="ai-intro" data-aeo="category-desc" data-en-bref>
              {intro}
            </p>
            <p className="ai-act">
              <Link className="ai-bt" href="/fr/centre-aide" prefetch={false}>
                Tout le centre d’aide
              </Link>
            </p>
          </div>
          <div className="ai-vis">
            <div className={`ai-gros tt-${visuel.teinte}`}>
              <PicAide nom={visuel.icone} />
            </div>
          </div>
        </div>
      </section>
      <section className="ai-sec" aria-labelledby="ai-arts">
        <div className="p27-in">
          <Titre id="ai-arts" niveau={2} texte="Les questions" />
          <ul className="ai-liste">
            {articles.map((a) => (
              <ArticleCarte key={a.slug} a={a} avecTheme={false} />
            ))}
          </ul>
        </div>
      </section>
      <section className="ai-sec ai-sec--sable" aria-labelledby="ai-autres">
        <div className="p27-in">
          <Titre id="ai-autres" niveau={2} texte="Les autres thèmes" />
          <ul className="ai-puces">
            {autres.map((t) => {
              const o = visuelTheme(t.slug);
              return (
                <li key={t.slug}>
                  <Lien href={urlTheme(t.slug)} classe={`tt-${o.teinte}`}>
                    <span className="ai-ic">
                      <PicAide nom={o.icone} />
                    </span>
                    {t.nom}
                  </Lien>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      <Finale />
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
  const s = a.structure;
  const visuel = visuelTheme(a.categorieSlug);
  const article_ld = buildArticleJsonLd({
    title: a.titre,
    description: a.extrait,
    slug: a.slug,
    locale: "fr",
    publishedAt: SITE_EDITORIAL_DATE,
    // La date affichée sur la page.
    updatedAt: MAJ_AIDE.iso,
    urlSegment: "centre-aide",
    section: a.categorie,
  });
  // Même fabrique que l'ancienne page : WebPage + Question (texte, URL, auteur, date), sans perte de champ.
  const page_ld = {
    ...buildWebPageJsonLd({
      locale: "fr",
      path: url(a.slug),
      // Même @id que le `mainEntityOfPage` de l'article : une seule identité de page.
      id: `${SITE_URL}/fr${url(a.slug)}`,
      name: a.titre,
      description: a.extrait,
      datePublished: SITE_EDITORIAL_DATE,
      dateModified: MAJ_AIDE.iso,
      speakable: { selectors: ["#ai-h1", "[data-en-bref]"] },
    }),
    ...buildQAPageJsonLd({
      locale: "fr",
      path: url(a.slug),
      question: a.titre,
      acceptedAnswer: { text: a.extrait || a.corps.slice(0, 300) },
      datePublished: SITE_EDITORIAL_DATE,
    }),
  };
  const personne = buildPersonWilliamsJsonLd("fr");
  const bref = s?.bref ?? a.extrait;
  return (
    <CadrePage2027 cle="aide-article">
      <FeuillePage2027 cle="aide" />
      <link rel="alternate" type="text/markdown" href={`/api/markdown/centre-aide/${a.slug}`} />
      <JsonLd graphe={[article_ld, page_ld, personne]} />
      <section className="ai-hero" aria-labelledby="ai-h1">
        <div className="p27-in ai-hero-g">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Centre d’aide", href: "/centre-aide" },
                { nom: a.categorie, href: urlTheme(a.categorieSlug) },
                { nom: a.titre, href: url(a.slug) },
              ]}
            />
            <p className="ai-chip">
              <span className="ai-icm">
                <PicAide nom={s?.icone ?? visuel.icone} />
              </span>
              {a.categorie}
            </p>
            <Titre id="ai-h1" niveau={1} texte={a.titre} />
            <ul className="ai-chiffres">
              <li>
                <b>{a.lectureMin} min</b>
                <span>de lecture</span>
              </li>
              <li>
                <b>
                  <time dateTime={MAJ_AIDE.iso}>{MAJ_AIDE.lisible}</time>
                </b>
                <span>
                  mise à jour · <Lien href="/equipe/williams">Williams Jullin</Lien>
                </span>
              </li>
            </ul>
          </div>
          <div className="ai-vis">
            <div className={`ai-gros tt-${s?.teinte ?? visuel.teinte}`}>
              <PicAide nom={s?.icone ?? visuel.icone} />
            </div>
          </div>
        </div>
      </section>
      <section className="ai-sec" aria-label="La réponse">
        <div className="p27-in ai-art">
          {bref ? (
            <aside className="ai-bref tldr-answer" role="doc-tip" data-aeo="tldr">
              <p className="ai-bref-t">En bref</p>
              <p data-en-bref>{bref}</p>
            </aside>
          ) : null}
          {s ? (
            <div className="ai-txt">
              {s.blocs.map((b) => (
                <div key={b.titre.avant + b.titre.accent}>
                  <Titre niveau={2} texte={b.titre} />
                  <ol className={b.numerote ? "ai-et" : "ai-et ai-et--sans-n"}>
                    {b.items.map((it) => (
                      <li key={it.titre}>
                        <span className={`ai-pt tt-${it.teinte}`}>
                          <PicAide nom={it.icone} taille={28} />
                        </span>
                        <div>
                          <b>{it.titre}</b>
                          <span className="ai-d">{it.detail}</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                  {b.note ? <p className="ai-note">{b.note}</p> : null}
                </div>
              ))}
            </div>
          ) : (
            <div className="ai-corps">
              {paragraphes(a.corps).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
          <details className="ai-ia" open>
            <summary>Contenu IA-assisté</summary>
            <p>
              Cet article a été rédigé avec l’aide de l’IA, puis contrôlé automatiquement avant
              publication (contrôle éditorial) ; les chiffres sont vérifiés après la mise en ligne.
              Conformément à l’article 50 du Règlement européen sur l’IA (AI Act 2024/1689).{" "}
              <Lien href="/transparence">Voir la transparence IA →</Lien>
            </p>
          </details>
        </div>
      </section>
      <section className="ai-sec ai-sec--sable" aria-labelledby="ai-voir">
        <div className="p27-in">
          <Titre id="ai-voir" niveau={2} texte="Voir aussi" />
          <ul className="ai-liste">
            {voirAussi.map((o) => (
              <ArticleCarte key={o.slug} a={o} />
            ))}
          </ul>
        </div>
      </section>
      <Finale />
    </CadrePage2027>
  );
}
