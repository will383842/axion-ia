/**
 * Fiche d'un livre (`/fr/livres/[slug]`) v2027, conçue sans maquette (accord de Will du 22/12/2026).
 * Composant SERVEUR, aucun JavaScript. Idée visuelle : LE LIVRE OUVERT. La jaquette est un volume posé (tranche,
 * pages, ombre colorée) ; l'extrait se lit sur une double page avec son marque-page ; le résumé est feuilleté.
 * Rien n'est retiré de l'ancienne fiche : réponse, résumé entier, extraits, auteur, catégories, éditeur, JSON-LD.
 * CSS : `public/refonte/pages/livre-fiche.css` (préfixe `lvf-`, sous `.p27`, jetons seulement).
 */
import Link from "next/link";

import { CadreSansMaquette } from "@/components/pages-2027/sans-maquette/Cadre";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { estPublie, type Livre } from "@/content/livres";
import { buildWebPageJsonLd } from "@/lib/seo";
import { dateModifiedDeChemin } from "@/lib/seo/fraicheur";
import { buildLivreJsonLd, livreUrl } from "@/lib/seo/livre-jsonld";

import { LIBELLES, titreExtrait } from "./contenu-2027";

const ANCRE_EXTRAIT = "extrait";

export function CorpsFicheLivre2027({ livre }: { livre: Livre }) {
  const publie = estPublie(livre);
  const j = livre.jackets.product;
  const [chapo, ...suite] = livre.summary;
  // La dernière phrase du résumé est mise en exergue (elle reste dans le résumé, au même endroit du texte).
  const chute = suite.length > 1 ? suite[suite.length - 1] : undefined;
  const corps = chute === undefined ? suite : suite.slice(0, -1);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Livres", href: "/livres" },
    { nom: livre.title, href: `/livres/${livre.slug}` },
  ];

  const dateRayon = dateModifiedDeChemin("/livres", "fr");
  const pageJsonLd = buildWebPageJsonLd({
    locale: "fr",
    path: `/livres/${livre.slug}`,
    name: `${livre.title} : ${livre.subtitle}`,
    description: livre.reponse ?? livre.hook,
    // Le catalogue ne porte pas de date par livre : celle du rayon, lue à la même source que les autres pages.
    ...(dateRayon ? { dateModified: dateRayon } : {}),
    mainEntity: { "@id": `${livreUrl(livre)}#book` },
    speakable: { selectors: ["#lvf-h1", "[data-en-bref]"] },
  });

  return (
    <CadreSansMaquette cle="livre-fiche">
      <JsonLd graphe={[pageJsonLd, buildLivreJsonLd(livre)]} />

      {/* 1. Premier écran : le volume posé */}
      <section className="lvf-hero" aria-labelledby="lvf-h1">
        <div className="p27-in">
          <FilAriane items={fil} />
          <div className="lvf-hero-g">
            <figure className="lvf-volume">
              <span className="lvf-disque" aria-hidden="true" />
              <span className="lvf-livre">
                <picture>
                  <source srcSet={j.avif} type="image/avif" />
                  <img
                    src={j.webp}
                    alt={livre.coverAlt}
                    width={j.width}
                    height={j.height}
                    fetchPriority="high"
                    decoding="async"
                    sizes="(min-width: 900px) 360px, 52vw"
                  />
                </picture>
              </span>
              <figcaption className="lvf-pilule">
                {publie ? LIBELLES.enVente : LIBELLES.aParaitre}
              </figcaption>
            </figure>

            <div className="lvf-hero-t">
              <h1 id="lvf-h1" className="p27-h p27-h--1">
                {livre.title}
                <span className="lvf-deux"> : </span>
                <em className="p27-acc">{livre.subtitle}</em>
              </h1>
              <p className="lvf-auteur">
                <strong>{livre.author.name}</strong>
                {livre.author.url === null ? null : (
                  <>
                    <span className="lvf-sep" aria-hidden="true">
                      {" · "}
                    </span>
                    <Link href={livre.author.url} prefetch={false}>
                      {LIBELLES.ficheAuteur}
                    </Link>
                  </>
                )}
              </p>
              <div className="lvf-actions">
                {publie && livre.publication.amazonUrl !== null ? (
                  <a className="p27-btn" href={livre.publication.amazonUrl} rel="nofollow noopener">
                    {LIBELLES.amazon}
                  </a>
                ) : (
                  <a className="p27-btn" href={`#${ANCRE_EXTRAIT}`}>
                    {LIBELLES.extrait}
                  </a>
                )}
              </div>
              {publie ? null : <p className="lvf-etat">{LIBELLES.pasEnVente}</p>}
              <p className="lvf-reponse" data-en-bref>
                {livre.reponse ?? livre.hook}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. L'accroche de la quatrième de couverture, en grand (bande sombre courte) */}
      <Section fond="mocha" etiquette="lvf-t-accroche">
        <blockquote className="lvf-accroche">
          <span className="lvf-guillemet" aria-hidden="true">
            «
          </span>
          <p id="lvf-t-accroche">{livre.hook}</p>
        </blockquote>
      </Section>

      {/* 3. Le résumé, feuilleté */}
      <Section fond="sable" id="contenu" etiquette="lvf-t-contenu">
        <div className="lvf-resume">
          <div className="lvf-resume-t">
            <Titre niveau={2} id="lvf-t-contenu" texte={LIBELLES.contenu} />
            {chapo ? <p className="lvf-chapo">{chapo}</p> : null}
            <dl className="lvf-colophon" aria-label={LIBELLES.colophon}>
              <div>
                <dt>Éditeur</dt>
                <dd>{livre.publisher}</dd>
              </div>
              <div>
                <dt>Édition</dt>
                <dd>{livre.editionLabel}</dd>
              </div>
              {livre.pageCount === null ? null : (
                <div className="lvf-colophon-p">
                  <dt>Pages</dt>
                  <dd>{livre.pageCount}</dd>
                </div>
              )}
            </dl>
          </div>
          {corps.length > 0 || chute !== undefined ? (
            <details className="lvf-suite">
              <summary>{LIBELLES.suite}</summary>
              <ol className="lvf-feuillets">
                {corps.map((paragraphe, i) => (
                  <li key={paragraphe.slice(0, 48)}>
                    <span className="lvf-folio" aria-hidden="true">
                      {i + 1}
                    </span>
                    <p>{paragraphe}</p>
                  </li>
                ))}
              </ol>
              {chute === undefined ? null : <p className="lvf-chute">{chute}</p>}
            </details>
          ) : null}
        </div>
      </Section>

      {/* 4. Les extraits : une double page par extrait */}
      <section className="lvf-extraits" id={ANCRE_EXTRAIT}>
        <div className="p27-in">
          {livre.excerpts.map((extrait, i) => (
            <article key={extrait.title} className="lvf-double" aria-labelledby={`lvf-ex-${i}`}>
              <div className="lvf-page lvf-page--g">
                <span className="lvf-marque" aria-hidden="true">
                  {LIBELLES.marquePage}
                </span>
                <Titre niveau={2} id={`lvf-ex-${i}`} texte={titreExtrait(extrait.title)} />
                <p className="lvf-source">
                  {livre.title}, {livre.author.name}
                </p>
              </div>
              <div className="lvf-page lvf-page--d">
                {extrait.body.map((paragraphe) => (
                  <p key={paragraphe.slice(0, 48)}>{paragraphe}</p>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 5. L'auteur et les catégories */}
      <Section id="auteur" etiquette="lvf-t-auteur">
        <div className="lvf-bas">
          <div className="lvf-bio">
            <Titre niveau={2} id="lvf-t-auteur" texte={LIBELLES.auteur} />
            <p className="lvf-bio-n">{livre.author.name}</p>
            <p className="lvf-bio-p">{livre.authorBio}</p>
            {livre.author.url === null ? null : (
              <Link className="lvf-lien" href={livre.author.url} prefetch={false}>
                {LIBELLES.voirAuteur}
              </Link>
            )}
          </div>
          {livre.categories.length === 0 ? null : (
            <aside className="lvf-rayons" aria-labelledby="lvf-t-cat">
              <h2 id="lvf-t-cat" className="lvf-rayons-h">
                {LIBELLES.categories}
              </h2>
              <ul>
                {livre.categories.map((categorie) => (
                  <li key={categorie}>{categorie}</li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </Section>

      {/* 6. Appel final, discret, et retour à l'étagère */}
      <Section fond="peche" id="echanger" etiquette="lvf-t-fin">
        <div className="lvf-fin">
          <Titre niveau={2} id="lvf-t-fin" texte={LIBELLES.appel} />
          <p className="lvf-fin-p">{LIBELLES.appelTexte}</p>
          <div className="lvf-fin-a">
            <BoutonAppel depuis={`livre-${livre.slug}-bas`} />
            <Link className="lvf-lien lvf-lien--sombre" href="/fr/livres" prefetch={false}>
              {LIBELLES.retour}
            </Link>
          </div>
        </div>
      </Section>
    </CadreSansMaquette>
  );
}
