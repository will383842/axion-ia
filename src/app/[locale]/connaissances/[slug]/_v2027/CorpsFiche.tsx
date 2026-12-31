import Link from "next/link";
import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import {
  FeuillesPartenairesHorsBlog,
  FinParrainage,
} from "@/components/partenaires/EncartsParrainage";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FOUNDER } from "@/lib/brand";
import { SITE_URL, buildWebPageJsonLd, urlCarteParDefaut } from "@/lib/seo";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { buildArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { fetchPublicKbBySlug } from "@/lib/knowledge/public-fetch";
import { getServiceForEntrySlug } from "@/lib/knowledge/readers";
import { getServiceCta } from "@/lib/knowledge/service-binding";
import { sanitizeTiptapHtml } from "@/lib/knowledge/tiptap-sanitize";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import { findRelatedKbEntries } from "@/lib/knowledge/related-entries";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";
import { couperPourSysteme } from "@/lib/partenaires/placement";
import {
  buildToc,
  extractKeyFact,
  extractSources,
  sourcesToCitations,
} from "@/lib/knowledge/article-enrich";
import {
  H1_MAX,
  blocsDuFait,
  domaineSource,
  estFaitImporte,
  extraitPropre,
  faitDuCorps,
  familleVisuelle,
  htmlAffichable,
  legendeChiffre,
  nomDeFiche,
  nomCourtSource,
  pourcentage,
  texteAffichable,
} from "@/lib/knowledge/visuel-fiche";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import { AppelFinal2027, Feuille2027, dateLongue } from "../../../actualites/_v2027/commun";
import { MENTION_IA_FICHE_2027, libelleType2027 } from "../../_v2027/contenu-2027";
import {
  Anneau,
  FeuilleVisuel2027,
  PictoFamille,
  TuileFiche,
  afficher,
  extraitRepeteLeTitre,
} from "../../_v2027/visuel";

/**
 * Paliers de taille du H1 (feuille `connaissances-visuel.css`). Une fiche importée a un titre de 110 caractères au
 * plus (`H1_MAX`) : court ou moyen. Le palier long ne sert qu'à un titre rédigé à la main, non coupé, plus long.
 */
const TITRE_LARGE_MAX = 60;
const TITRE_MOYEN_MAX = H1_MAX;

const LIBELLE_ARTICLE: Readonly<Record<string, string>> = {
  blog: "Article",
  guides: "Guide",
  news: "Actualité",
};

function FlecheSortante() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 16 18 6M10 6h8v8" />
    </svg>
  );
}

export type FicheDetail = NonNullable<Awaited<ReturnType<typeof fetchPublicKbBySlug>>>;

/**
 * Fiche de connaissance v2027 : corps serveur, aucun JavaScript client. Mêmes données que l'ancienne page (corps
 * assaini, sources, fiches liées, articles connexes, prestation rattachée, Article + Person) ; le rendu est visuel :
 * en-tête en deux colonnes avec la « carte d'identité du repère », « En bref », points clés, colonne Source et
 * Prestation liée. Tout visuel vient des données de la fiche ; aucune phrase n'est réécrite, aucune FAQ n'est inventée.
 */
export async function CorpsConnaissance2027({
  entry,
  maintenant = new Date(),
}: {
  entry: FicheDetail;
  /** Date de référence des primes partenaires (essais). */
  maintenant?: Date;
}) {
  const slug = entry.slug;
  const famille = familleVisuelle(slug, entry.type);
  const typeLabel = libelleType2027(String(entry.type), slug);
  // Fiche « simple » (un paragraphe + sa source) : le fait est rendu en « En bref » et points clés, une seule fois.
  const texteFait = faitDuCorps(entry.body);
  // Le même nom que dans les listes (ItemList, hasPart), calculé des mêmes données : titre et résumé.
  const titre = nomDeFiche(entry.title, entry.excerpt ?? texteFait);
  const titreFil = afficher(titreAffichable(entry.title));
  const fait = extractKeyFact({ type: entry.type, title: entry.title, excerpt: entry.excerpt });
  // Le corps importé cite sa source deux fois (le lien, puis la mention « Source : ») : une seule ligne par nom.
  const toutes = extractSources(entry.body);
  const sources = toutes.filter(
    (s) =>
      s.href !== null || !toutes.some((autre) => autre.href !== null && autre.label === s.label),
  );
  const citations = sourcesToCitations(sources).map((c) => ({
    url: c.url,
    title: texteAffichable(c.title),
  }));
  const { html: brut, toc } = buildToc(sanitizeTiptapHtml(entry.body));
  const html = htmlAffichable(prefixerLiensInternes(brut, "fr"));
  const [liees, service, articles] = await Promise.all([
    findRelatedKbEntries(slug, { limit: 6 }),
    getServiceForEntrySlug(slug),
    findRelatedArticles({ currentSlug: slug, currentTitle: entry.title, locale: "fr", limit: 4 }),
  ]);
  const prestation = service ? getServiceCta(service) : null;

  const resume = entry.excerpt?.trim() ?? "";
  const blocs = texteFait ? blocsDuFait(texteFait) : null;
  // Corps riche : « En bref » = le résumé, coupé à la phrase, seulement s'il ne répète pas le titre.
  const brefRiche =
    !blocs && resume && !extraitRepeteLeTitre(entry.title, resume)
      ? extraitPropre(resume, 320)
      : "";
  const enBref = blocs ? blocs.enBref.join(" ") : brefRiche;
  const points = blocs?.points ?? [];

  const part = fait ? pourcentage(fait.value) : null;
  const legendeBrute = fait ? legendeChiffre(texteFait ?? resume, fait.value, 110) : null;
  // Légende du chiffre : la phrase d'origine qui le porte, raccourcie. Masquée quand elle est le titre tout entier.
  const sansFin = (t: string) => t.replace(/[.…]$/u, "");
  const legende =
    legendeBrute && sansFin(texteAffichable(legendeBrute)) !== sansFin(titre) ? legendeBrute : null;
  const source = sources[0] ?? null;
  // Valeur longue (« 2,5 milliards d'euros ») : taille réduite pour tenir dans la carte.
  const classeChiffre = [
    "kv-id-nb",
    ...(fait && fait.value.length > 8 ? ["kv-id-nb--long"] : []),
  ].join(" ");
  const importee = estFaitImporte(slug);
  const modifiee = entry.updatedAt && entry.updatedAt.getTime() !== entry.publishedAt?.getTime();
  const palier =
    titre.length <= TITRE_LARGE_MAX ? "court" : titre.length <= TITRE_MOYEN_MAX ? "moyen" : "long";

  const description = texteAffichable(extraitPropre(resume || titre, 300));
  const articleJsonLd = {
    ...buildArticleJsonLd({
      // Le titre affiché, entier à la phrase (la fabrique borne `headline` à 110 caractères, au mot).
      title: titre,
      description,
      slug,
      locale: "fr",
      publishedAt: entry.publishedAt ?? entry.updatedAt,
      updatedAt: entry.updatedAt,
      section: "Connaissances IA",
      urlSegment: "connaissances",
      imageUrl: urlCarteParDefaut(`/connaissances/${slug}`),
      imageAlt: `Carte d'aperçu de la fiche « ${titre} », Axion-IA.com`,
      ...(entry.readingTime ? { readingTimeMinutes: entry.readingTime } : {}),
      ...(entry.wordCount ? { wordCount: entry.wordCount } : {}),
      ...(citations.length > 0 ? { citations } : {}),
    }),
    // Ce qui est vrai et disponible : les sources sur lesquelles la fiche s'appuie. Pas de `about` : le libellé de
    // la fiche (« Fiche chiffre », « Règlement ») dit son format, pas son sujet.
    ...(citations.length > 0
      ? {
          isBasedOn: citations.map((c) => ({
            "@type": "CreativeWork",
            name: c.title,
            url: c.url,
          })),
        }
      : {}),
  };
  // La page elle-même (l'article la cite par `mainEntityOfPage`) : date, passages à lire, article porté.
  const pageJsonLd = buildWebPageJsonLd({
    locale: "fr",
    path: `/connaissances/${slug}`,
    id: `${SITE_URL}/fr/connaissances/${slug}`,
    name: titre,
    description,
    dateModified: entry.updatedAt.toISOString(),
    mainEntity: { "@id": `${SITE_URL}/fr/connaissances/${slug}#article` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
  const lireAussi = articles.map((a) => ({
    href: `/fr/${segmentForArticleType(a.type ?? "blog")}/${a.slug}`,
    titre: a.title,
    extrait: a.excerpt ? extraitPropre(a.excerpt, 150) : "",
    nature: LIBELLE_ARTICLE[a.type ?? "blog"] ?? "Article",
    lecture: a.readingTime,
  }));
  const lireAussiJsonLd =
    lireAussi.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "À lire aussi",
          numberOfItems: lireAussi.length,
          itemListElement: lireAussi.map((a, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${SITE_URL}${a.href}`,
            name: texteAffichable(a.titre),
          })),
        }
      : null;
  const aLateral = sources.length > 0 || prestation !== null || toc.length >= 3;
  const classeCorps = ["ac-corps", aLateral ? "ac-corps--lat" : ""].filter(Boolean).join(" ");
  // Encarts partenaires : APRÈS le JSON-LD et le sommaire, jamais dans la colonne ; aucun sur une fiche vide.
  const encarts =
    parrainageActif() && (enBref !== "" || (!blocs && html.replace(/<[^>]*>/g, "").trim() !== ""));
  const coupe = encarts && !blocs ? couperPourSysteme(html) : null;

  return (
    <CadrePage2027 cle="connaissances">
      <Feuille2027 />
      <FeuilleVisuel2027 />
      <link rel="alternate" type="text/markdown" href={`/api/markdown/connaissances/${slug}`} />
      <JsonLd
        graphe={[pageJsonLd, articleJsonLd, buildPersonWilliamsJsonLd("fr"), lireAussiJsonLd]}
      />
      <article>
        <header className="p27-sec p27-sec--peche ac-top kv-top" aria-labelledby="hero-heading">
          <div className="p27-in kv-top-g">
            <div>
              <FilAriane
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: "Connaissances", href: "/connaissances" },
                  // BreadcrumbList : le même nom que le H1. À l'écran : le titre raccourci (une ligne).
                  { nom: titre, nomVisible: titreFil, href: `/connaissances/${slug}` },
                ]}
              />
              <p className={`kv-pastille kv-t--${famille.teinte}`}>
                <span className="kv-bulle">
                  <PictoFamille famille={famille} taille={20} />
                </span>
                {typeLabel}
              </p>
              <div className={`kv-h1 kv-h1--${palier}`}>
                <Titre niveau={1} texte={afficher(titre)} id="hero-heading" />
              </div>
              <p className="ac-by kv-by">
                <span>
                  Par{" "}
                  <Link href={`/fr${FOUNDER.pagePath}`} prefetch={false}>
                    {FOUNDER.fullName}
                  </Link>
                  {FOUNDER.jobTitleFr ? `, ${FOUNDER.jobTitleFr}` : null}
                </span>
                {modifiee ? (
                  <span>
                    Mise à jour le{" "}
                    <time dateTime={entry.updatedAt.toISOString()}>
                      {dateLongue(entry.updatedAt)}
                    </time>
                  </span>
                ) : null}
              </p>
            </div>

            {/* Carte d'identité du repère : un visuel fabriqué des données de la fiche (charte B3, chiffre clé seul). */}
            <figure className={`kv-id kv-t--${famille.teinte}`}>
              {fait ? (
                <div
                  className="kv-id-v kv-id-v--chiffre"
                  role="img"
                  aria-label={`Chiffre de la fiche : ${fait.value}${source ? `. Source : ${texteAffichable(nomCourtSource(source.label))}` : ""}`}
                >
                  {part !== null ? <Anneau pourcent={part} /> : null}
                  <p className={classeChiffre} aria-hidden="true">
                    {fait.value}
                  </p>
                </div>
              ) : (
                <div className="kv-id-v kv-id-v--picto" aria-hidden="true">
                  <span className="kv-id-bulle">
                    <PictoFamille famille={famille} taille={96} />
                  </span>
                </div>
              )}
              <figcaption className="kv-id-c">
                {legende ? <p className="kv-id-leg">{afficher(legende)}</p> : null}
                <dl className="kv-id-dl">
                  <div>
                    <dt>Famille</dt>
                    <dd>{typeLabel}</dd>
                  </div>
                  {source ? (
                    <div>
                      <dt>Source</dt>
                      <dd>{afficher(nomCourtSource(source.label))}</dd>
                    </div>
                  ) : null}
                  {entry.publishedAt ? (
                    <div>
                      <dt>{importee ? "Vérifiée le" : "Publiée le"}</dt>
                      <dd>
                        <time dateTime={entry.publishedAt.toISOString()}>
                          {dateLongue(entry.publishedAt)}
                        </time>
                      </dd>
                    </div>
                  ) : null}
                  {entry.readingTime ? (
                    <div>
                      <dt>Lecture</dt>
                      <dd>{entry.readingTime} min</dd>
                    </div>
                  ) : null}
                </dl>
              </figcaption>
            </figure>
          </div>
        </header>

        <div className="p27-sec">
          <div className="p27-in">
            <div className={classeCorps}>
              <div className="kv-col">
                {enBref ? (
                  <section className="kv-bref" aria-labelledby="t-bref">
                    <h2 id="t-bref">En bref</h2>
                    <p data-en-bref data-aeo="answer">
                      {afficher(enBref)}
                    </p>
                  </section>
                ) : null}
                {points.length >= 2 ? (
                  <section className="kv-pts" aria-labelledby="t-points">
                    <h2 id="t-points">Les points clés</h2>
                    <ol>
                      {points.map((p) => (
                        <li key={p} data-aeo="key-point">
                          <p>{afficher(p)}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}
                {/* Corps riche (titres, listes, liens) : rendu tel quel. Fiche simple : le fait est déjà ci-dessus. */}
                {encarts ? <FeuillesPartenairesHorsBlog /> : null}
                {blocs ? null : coupe === null ? (
                  <div className="ac-art" dangerouslySetInnerHTML={{ __html: html }} />
                ) : (
                  <>
                    <div className="ac-art" dangerouslySetInnerHTML={{ __html: coupe[0] }} />
                    <EncartSystemeIo maintenant={maintenant} feuille={false} />
                    <div className="ac-art" dangerouslySetInnerHTML={{ __html: coupe[1] }} />
                  </>
                )}
                {encarts ? <FinParrainage maintenant={maintenant} cible feuille={false} /> : null}
                <div className="ac-ia kv-ia">
                  <p>
                    <strong>Rédaction.</strong> {MENTION_IA_FICHE_2027}
                  </p>
                  <Link className="ac-lien" href="/fr/transparence" prefetch={false}>
                    Notre transparence sur l’IA
                  </Link>
                </div>
              </div>
              {aLateral ? (
                <aside className="ac-aside" aria-label="Source et suite de la fiche">
                  {sources.length > 0 ? (
                    <section className="kv-carte kv-src" aria-labelledby="t-source">
                      <h2 id="t-source">{sources.length > 1 ? "Sources" : "Source"}</h2>
                      <ul>
                        {sources.map((s) => {
                          const domaine = domaineSource(s.href);
                          return (
                            <li key={`${s.label}-${s.href ?? ""}`}>
                              <p className="kv-src-nom">{afficher(s.label)}</p>
                              {s.href ? (
                                <a
                                  className="kv-src-a"
                                  href={s.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {domaine ?? "Ouvrir la source"}
                                  <FlecheSortante />
                                  <span className="kv-sr"> (nouvel onglet)</span>
                                </a>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                      {importee && entry.publishedAt ? (
                        <p className="kv-src-date">
                          Vérifiée le{" "}
                          <time dateTime={entry.publishedAt.toISOString()}>
                            {dateLongue(entry.publishedAt)}
                          </time>
                        </p>
                      ) : null}
                    </section>
                  ) : null}
                  {prestation ? (
                    <section className="kv-carte kv-presta" aria-labelledby="t-presta">
                      <h2 id="t-presta">Prestation liée</h2>
                      <p className="kv-presta-nom">
                        {prestation.labelFr.replace(/^Découvrir /, "")}
                      </p>
                      {/* La mention de prix n'est écrite que pour la mise en place : les autres prestations ont
                          leur propre règle (la Journée IA a un prix public), dite sur leur page. */}
                      {service === "implementation" ? <p>Sur devis, après un échange.</p> : null}
                      <Link className="kv-presta-a" href={`/fr${prestation.href}`} prefetch={false}>
                        {prestation.labelFr}
                      </Link>
                    </section>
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
          <ul className="kv-grille">
            {liees.map((f) => (
              <li key={f.slug}>
                <TuileFiche f={f} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {lireAussi.length > 0 ? (
        <Section id="a-lire-aussi" etiquette="t-lire">
          <Titre niveau={2} texte={{ avant: "À lire ", accent: "aussi" }} id="t-lire" />
          {/* Bloc tournant (change à chaque publication) : exclu de l'empreinte du texte principal. */}
          <ul className="kv-grille kv-grille--4" data-seo-volatil="true">
            {lireAussi.map((a) => (
              <li key={a.href}>
                <article className="kv-tuile kv-tuile--article">
                  <p className="kv-tete">
                    <span className="kv-fam">{a.nature}</span>
                  </p>
                  <h3 className="kv-tt">
                    <Link href={a.href} prefetch={false}>
                      {afficher(a.titre)}
                    </Link>
                  </h3>
                  {a.extrait ? <p className="kv-chapo">{afficher(a.extrait)}</p> : null}
                  {a.lecture ? <p className="kv-pied">{a.lecture}</p> : null}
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
