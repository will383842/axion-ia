import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FOUNDER } from "@/lib/brand";
import { SITE_URL, urlCarteParDefaut } from "@/lib/seo";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { buildArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { fetchPublicKbBySlug } from "@/lib/knowledge/public-fetch";
import { getServiceForEntrySlug } from "@/lib/knowledge/readers";
import { getServiceCta } from "@/lib/knowledge/service-binding";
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
import {
  domaineSource,
  extraitPropre,
  familleVisuelle,
  htmlAffichable,
  phrasePorteuse,
  phrasesDuFait,
  pourcentageDuChiffre,
  prefixeFamille,
  texteAffichable,
  texteDuFait,
  titreDeFiche,
} from "@/lib/knowledge/visuel-fiche";
import {
  findRelatedArticles,
  segmentForArticleType,
  type RelatedArticleItem,
} from "@/server/content-gen/links/related-articles";
import { AppelFinal2027, Feuille2027, dateLongue, typoFr } from "../../../actualites/_v2027/commun";
import { MENTION_IA_FICHE_2027 } from "../../_v2027/contenu-2027";
import { FeuilleVisuel2027, PictoFamille, TuileFiche, libelleFiche } from "../../_v2027/visuel";

/** Le H1 change de taille selon sa longueur (feuille `connaissances-visuel.css`). */
const TITRE_COURT_MAX = 60;
const TITRE_MOYEN_MAX = 110;
const TITRE_LONG_MAX = 170;
/** « En bref » porte les deux phrases d'un fait qui n'en compte que deux, si elles tiennent dans cette longueur. */
const BREF_DEUX_PHRASES_MAX = 320;
/** Rayon de l'anneau du pourcentage (repère du SVG : 160 × 160). */
const RAYON = 68;
const TOUR = 2 * Math.PI * RAYON;

const LIBELLE_ARTICLE: Readonly<Record<string, string>> = {
  blog: "Article",
  guides: "Guide",
  news: "Actualité",
};

export type FicheDetail = NonNullable<Awaited<ReturnType<typeof fetchPublicKbBySlug>>>;

/** Articles connexes : un bloc de fin de page ne doit jamais faire tomber la fiche. */
async function articlesConnexes(slug: string, titre: string): Promise<RelatedArticleItem[]> {
  try {
    return await findRelatedArticles({
      currentSlug: slug,
      currentTitle: titre,
      locale: "fr",
      limit: 4,
    });
  } catch {
    return [];
  }
}

/** Anneau d'un pourcentage : la part colorée est la valeur réelle du chiffre (0 à 100). Décor du grand chiffre. */
function Anneau({ pourcent }: { pourcent: number }) {
  return (
    <svg
      className="kv-anneau"
      viewBox="0 0 160 160"
      width="160"
      height="160"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="kv-anneau-fond" cx="80" cy="80" r={RAYON} />
      <circle
        className="kv-anneau-part"
        cx="80"
        cy="80"
        r={RAYON}
        strokeDasharray={`${((pourcent / 100) * TOUR).toFixed(1)} ${TOUR.toFixed(1)}`}
        transform="rotate(-90 80 80)"
      />
    </svg>
  );
}

/**
 * Fiche de connaissance v2027, version visuelle : corps serveur, aucun JavaScript client. Mêmes données, même
 * assainissement du corps et mêmes lecteurs que l'ancienne page. Rien n'est inventé : la carte d'identité, le grand
 * chiffre, « En bref » et les points clés sont fabriqués avec le texte, le chiffre, la source et la date de la fiche.
 * Blocs (charte § 8 bis) : en-tête à deux colonnes avec chiffre clé (B3), réponse courte (B2), points numérotés (B4),
 * tuiles à pictogramme (B10), note de transparence (B20). Aucune FAQ : la base n'en porte pas.
 */
export async function CorpsConnaissance2027({ entry }: { entry: FicheDetail }) {
  const slug = entry.slug;
  const famille = familleVisuelle(slug, String(entry.type));
  const libelle = libelleFiche(String(entry.type), slug);
  const importee = prefixeFamille(slug) !== null;

  // Fiche courte (un seul paragraphe) : ses phrases font le titre, « En bref » et les points clés.
  const faitBrut = texteDuFait(entry.body);
  const fait = faitBrut ? texteAffichable(faitBrut) : null;
  const phrases = fait ? phrasesDuFait(fait) : [];
  const titre = titreDeFiche(entry.title, faitBrut);
  // Fil d'Ariane, JSON-LD et texte alternatif : le titre court, toujours arrêté à un mot entier.
  const titreFil = texteAffichable(titreAffichable(entry.title));
  const longueur =
    titre.length <= TITRE_COURT_MAX
      ? "court"
      : titre.length <= TITRE_MOYEN_MAX
        ? "moyen"
        : titre.length <= TITRE_LONG_MAX
          ? "long"
          : "tres-long";

  const chiffre = extractKeyFact({
    type: entry.type,
    title: entry.title,
    excerpt: entry.excerpt,
  });
  const pourcent = chiffre ? pourcentageDuChiffre(chiffre.value) : null;
  // Légende du chiffre : la phrase qui le porte, sauf si c'est déjà le titre.
  const porteuse = chiffre
    ? extraitPropre(
        texteAffichable(phrasePorteuse(fait ?? entry.excerpt ?? entry.title, chiffre.value)),
        150,
      )
    : null;
  const legende = porteuse && !porteuse.startsWith(titre.slice(0, 40)) ? porteuse : null;

  // Une mention « Source : X » qui répète le libellé d'un lien n'est pas une seconde source.
  const toutes = extractSources(entry.body);
  const liens = new Set(toutes.filter((x) => x.href).map((x) => x.label.toLowerCase()));
  const sources = toutes.filter((x) => x.href || !liens.has(x.label.toLowerCase()));
  const citations = sourcesToCitations(sources);
  const { html: brut, toc } = buildToc(sanitizeTiptapHtml(entry.body));
  const html = htmlAffichable(prefixerLiensInternes(brut, "fr"));
  const [liees, connexes, service] = await Promise.all([
    findRelatedKbEntries(slug, { limit: 6 }),
    articlesConnexes(slug, entry.title),
    getServiceForEntrySlug(slug),
  ]);
  const prestation = service ? getServiceCta(service) : null;

  // « En bref » : phrases d'origine. Fiche courte : la première phrase ; les deux quand le fait n'en compte que deux
  // et qu'elles restent courtes. Fiche longue : son extrait, s'il ne répète pas le titre.
  const extrait = entry.excerpt ? extraitPropre(texteAffichable(entry.excerpt), 300) : "";
  const deux = `${phrases[0] ?? ""} ${phrases[1] ?? ""}`;
  const nbBref = phrases.length === 2 && deux.length <= BREF_DEUX_PHRASES_MAX ? 2 : 1;
  const bref = fait
    ? phrases.slice(0, nbBref).join(" ") || fait
    : extrait && !extrait.startsWith(titreFil.replace(/…$/, "").slice(0, 24))
      ? extrait
      : null;
  // La suite du fait : chaque phrase restante, une fois. Deux phrases ou plus : points clés numérotés. Une seule : un
  // paragraphe. Ainsi le fait est entier dans la page, et aucune phrase n'y est écrite trois fois (titre compris).
  const suite = fait ? phrases.slice(nbBref) : [];
  const points = suite.length >= 2 ? suite : [];

  // Date de vérification : pour une fiche importée, la date de publication est celle où le fait a été vérifié.
  const verifiee = importee ? entry.publishedAt : null;
  const modifiee = entry.updatedAt && entry.updatedAt.getTime() !== entry.publishedAt?.getTime();
  const aLateral = sources.length > 0 || prestation !== null || toc.length >= 3;
  const premiereSource = sources[0] ?? null;

  const description = extrait || titreFil;
  const articleJsonLd = {
    ...buildArticleJsonLd({
      // `headline` : la phrase entière si elle tient dans 110 caractères, sinon le titre arrêté à un mot entier.
      title: titre.length <= 110 ? titre : titreFil,
      description,
      slug,
      locale: "fr",
      publishedAt: entry.publishedAt ?? entry.updatedAt,
      updatedAt: entry.updatedAt,
      section: "Connaissances IA",
      urlSegment: "connaissances",
      imageUrl: urlCarteParDefaut(`/connaissances/${slug}`),
      imageAlt: `Carte d'aperçu de la fiche « ${titreFil} », Axion-IA.com`,
      ...(entry.readingTime ? { readingTimeMinutes: entry.readingTime } : {}),
      ...(entry.wordCount ? { wordCount: entry.wordCount } : {}),
      ...(citations.length > 0 ? { citations } : {}),
    }),
    inLanguage: "fr-FR",
    // La fiche appartient à la base de connaissances (même `@id` que la liste), pas à un blog.
    isPartOf: {
      "@type": "CollectionPage",
      "@id": `${SITE_URL}/fr/connaissances#collection`,
      name: "Base de connaissances IA",
    },
    about: { "@type": "Thing", name: famille.libelle },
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
  const connexesJsonLd =
    connexes.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "À lire aussi",
          numberOfItems: connexes.length,
          itemListElement: connexes.map((a, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${SITE_URL}/fr/${segmentForArticleType(a.type ?? "blog")}/${a.slug}`,
            name: a.title,
          })),
        }
      : null;

  return (
    <CadrePage2027 cle="connaissances">
      <Feuille2027 />
      <FeuilleVisuel2027 />
      <link rel="alternate" type="text/markdown" href={`/api/markdown/connaissances/${slug}`} />
      <JsonLd graphe={[articleJsonLd, buildPersonWilliamsJsonLd("fr"), connexesJsonLd]} />
      <article>
        <header
          className="p27-sec p27-sec--peche kv-tete"
          aria-labelledby="hero-heading"
          data-titre={longueur}
        >
          <div className="p27-in kv-tete-g">
            <div className="kv-tete-txt">
              <FilAriane
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: "Connaissances", href: "/connaissances" },
                  { nom: titreFil, href: `/connaissances/${slug}` },
                ]}
              />
              <p className={`kv-fam kv-fam--pastille kv-t--${famille.teinte}`}>
                <span className="kv-ico">
                  <PictoFamille famille={famille} taille={22} />
                </span>
                {libelle}
              </p>
              <Titre niveau={1} texte={typoFr(titre)} id="hero-heading" />
              <p className="kv-by">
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
              </p>
            </div>

            {/* Carte d'identité du repère : chiffre de la fiche (avec anneau si c'est un pourcentage) ou pictogramme de famille. */}
            <figure className={`kv-carte kv-t--${famille.teinte}`}>
              {chiffre ? (
                <div
                  className="kv-visuel kv-visuel--chiffre"
                  role="img"
                  aria-label={`${chiffre.value} : ${legende ?? titreFil}`}
                  {...(chiffre.value.length > 7 ? { "data-long": "" } : {})}
                >
                  {pourcent !== null ? <Anneau pourcent={pourcent} /> : null}
                  <p className="kv-grand">{chiffre.value}</p>
                </div>
              ) : (
                <div className="kv-visuel kv-visuel--picto" aria-hidden="true">
                  <PictoFamille famille={famille} taille={112} />
                </div>
              )}
              <figcaption className="kv-legende">
                {legende ?? (chiffre ? "Le chiffre de cette fiche" : "Carte d’identité du repère")}
              </figcaption>
              <dl className="kv-id">
                <div>
                  <dt>Famille</dt>
                  <dd>{libelle}</dd>
                </div>
                {premiereSource ? (
                  <div>
                    <dt>Source</dt>
                    <dd>
                      {domaineSource(premiereSource.href) ??
                        extraitPropre(texteAffichable(premiereSource.label), 40)}
                    </dd>
                  </div>
                ) : null}
                {verifiee ? (
                  <div>
                    <dt>Vérifiée le</dt>
                    <dd>
                      <time dateTime={verifiee.toISOString().slice(0, 10)}>
                        {dateLongue(verifiee)}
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
            </figure>
          </div>
        </header>

        <div className="p27-sec">
          <div className="p27-in">
            <div className={aLateral ? "kv-corps kv-corps--lat" : "kv-corps"}>
              <div className="kv-principal">
                {bref ? (
                  <section className="kv-bref" aria-labelledby="t-bref">
                    <h2 id="t-bref" className="kv-etiquette">
                      En bref
                    </h2>
                    <p data-en-bref data-aeo="answer">
                      {typoFr(bref)}
                    </p>
                  </section>
                ) : null}
                {points.length >= 2 ? (
                  <section className="kv-points" aria-labelledby="t-points">
                    <h2 id="t-points" className="kv-etiquette">
                      Les points clés
                    </h2>
                    <ol>
                      {points.map((p) => (
                        <li key={p}>
                          <p>{typoFr(p)}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}
                {suite.length === 1 ? <p className="kv-suite">{typoFr(suite[0] ?? "")}</p> : null}
                {/* Fiche courte : son texte est déjà là, entier, une fois (« En bref » puis la suite). */}
                {fait ? null : (
                  <div className="ac-art" dangerouslySetInnerHTML={{ __html: html }} />
                )}
                <p className="kv-ia">
                  <strong>Rédaction.</strong> {MENTION_IA_FICHE_2027}{" "}
                  <Link href="/fr/transparence" prefetch={false}>
                    Notre transparence sur l’IA
                  </Link>
                </p>
              </div>

              {aLateral ? (
                <aside className="kv-aside" aria-label="Source, prestation liée et sommaire">
                  {sources.length > 0 ? (
                    <section className="kv-boite" aria-labelledby="t-source">
                      <h2 id="t-source" className="kv-etiquette">
                        {sources.length > 1 ? "Sources" : "Source"}
                      </h2>
                      <ul className="kv-sources">
                        {sources.map((s) => (
                          <li key={`${s.label}-${s.href ?? ""}`}>
                            <span className="kv-src-nom">{texteAffichable(s.label)}</span>
                            {s.href ? (
                              <a
                                className="kv-src-lien"
                                href={s.href}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {domaineSource(s.href) ?? "Ouvrir la source"}
                                <span className="kv-sr"> (nouvel onglet)</span>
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
                                  <path d="M7 17 17 7M9 7h8v8" />
                                </svg>
                              </a>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                      {verifiee ? (
                        <p className="kv-verif">
                          Vérifiée le{" "}
                          <time dateTime={verifiee.toISOString().slice(0, 10)}>
                            {dateLongue(verifiee)}
                          </time>
                        </p>
                      ) : null}
                    </section>
                  ) : null}
                  {prestation ? (
                    <section className="kv-boite kv-boite--presta" aria-labelledby="t-presta">
                      <h2 id="t-presta" className="kv-etiquette">
                        Prestation liée
                      </h2>
                      <p className="kv-presta-nom">
                        {prestation.labelFr.replace(/^Découvrir /, "")}
                      </p>
                      <p className="kv-presta-note">Sur devis, après un échange.</p>
                      <Link
                        className="kv-lien-fort"
                        href={`/fr${prestation.href}`}
                        prefetch={false}
                      >
                        Voir la prestation
                        <span className="kv-sr">
                          {" "}
                          {prestation.labelFr.replace(/^Découvrir /, "")}
                        </span>
                      </Link>
                    </section>
                  ) : null}
                  {toc.length >= 3 ? (
                    <nav className="kv-boite kv-som" aria-labelledby="t-som">
                      <h2 id="t-som" className="kv-etiquette">
                        Dans cette fiche
                      </h2>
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
          <ul className="kv-grille kv-grille--3">
            {liees.map((f) => (
              <li key={f.slug}>
                <TuileFiche f={f} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {connexes.length > 0 ? (
        <Section id="a-lire" etiquette="t-a-lire">
          <Titre niveau={2} texte={{ avant: "À lire ", accent: "aussi" }} id="t-a-lire" />
          <ul className={connexes.length >= 4 ? "kv-grille kv-grille--4" : "kv-grille"}>
            {connexes.map((a) => (
              <li key={`${a.type ?? "blog"}-${a.slug}`}>
                <article className="kv-tuile kv-tuile--article">
                  <p className="kv-fam">{LIBELLE_ARTICLE[a.type ?? "blog"] ?? "Article"}</p>
                  <h3 className="kv-titre">
                    <Link
                      href={`/fr/${segmentForArticleType(a.type ?? "blog")}/${a.slug}`}
                      prefetch={false}
                    >
                      {typoFr(texteAffichable(a.title))}
                    </Link>
                  </h3>
                  {a.excerpt ? (
                    <p className="kv-extrait">
                      {typoFr(extraitPropre(texteAffichable(a.excerpt), 130))}
                    </p>
                  ) : null}
                  <p className="kv-source">
                    {[a.publishedAt, a.readingTime].filter(Boolean).join(" · ")}
                  </p>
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
