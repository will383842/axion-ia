import Link from "next/link";
import { PREMIER_CONTACT } from "@/content/offre";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import { altImagePourLocale } from "@/lib/image-alt-fr";
import { estUrlPhotoUnsplash, photoAffichable } from "@/lib/images/photo-unsplash";
import { buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";
import {
  altIllustrationParCategorie,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import {
  AppelFinal2027,
  Feuille2027,
  Heros2027,
  Pictos2027,
  Visuel,
  dateCourte,
  dateLongue,
  typoFr,
} from "./commun";
import {
  BREF_ACTUALITES_2027,
  DESCRIPTION_ACTUALITES_2027,
  FAQ_ACTUALITES_2027,
  METHODE_ACTUALITES_2027,
} from "./contenu-2027";
import { brevesPubliees, type BreveListee } from "./donnees";

function image(b: BreveListee): { src: string; alt: string; photo: boolean } {
  // F122 : la photo si `featuredImage` existe et qu'elle est affichable (Unsplash : crédit complet),
  // sinon l'illustration de rubrique.
  if (
    b.featuredImage &&
    photoAffichable(b.featuredImage, { nom: b.photographerName, url: b.photographerUrl })
  ) {
    return {
      src: b.featuredImage,
      alt: altImagePourLocale(b.featuredImageAlt, b.title, "fr"),
      photo: true,
    };
  }
  return {
    src: urlIllustrationArticle(b.categorySlug),
    alt: altIllustrationParCategorie(b.categorySlug),
    photo: false,
  };
}

function Ligne({ b }: { b: BreveListee }) {
  return (
    <>
      <p className="ac-src">
        {b.sourceName ? <>Source : {b.sourceName} · </> : null}
        {b.publishedAt ? (
          <time dateTime={b.publishedAt.toISOString()}>{dateCourte(b.publishedAt)}</time>
        ) : null}
      </p>
      {/* Carte déjà cliquable : crédit en texte simple, sans lien imbriqué. */}
      {image(b).photo && estUrlPhotoUnsplash(b.featuredImage) ? (
        <UnsplashCreditTexte photographerName={b.photographerName} className="ac-credit" />
      ) : null}
    </>
  );
}

/** Liste des actualités v2027 : corps serveur ; les brèves sont celles de la base (ISR 1 h), comme l'ancienne page. */
export async function CorpsActualites2027() {
  const breves = await brevesPubliees();
  const une = breves[0];
  const autres = breves.slice(1);
  const maj = breves.find((b) => b.publishedAt)?.publishedAt ?? null;
  const urlListe = `${SITE_URL}/fr/actualites`;

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${urlListe}#itemlist`,
    name: "Dernières brèves d’actualité IA",
    itemListElement: breves.slice(0, 12).map((b, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/fr/actualites/${b.slug}`,
      name: b.title,
    })),
  };

  return (
    <CadrePage2027 cle="actualites">
      <Feuille2027 />
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: "/actualites",
            id: `${urlListe}#collection`,
            name: "Actualités IA pour dirigeants",
            inLanguage: "fr-FR",
            isPartOf: { "@id": `${SITE_URL}/fr#website` },
            description: DESCRIPTION_ACTUALITES_2027,
            abstract: BREF_ACTUALITES_2027,
            speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
            ...(breves.length > 0 ? { mainEntity: { "@id": `${urlListe}#itemlist` } } : {}),
            ...(maj ? { dateModified: maj.toISOString().slice(0, 10) } : {}),
            hasPart: breves.slice(0, 12).map((b) => ({
              "@type": "NewsArticle",
              headline: b.title,
              url: `${SITE_URL}/fr/actualites/${b.slug}`,
              datePublished: b.publishedAt?.toISOString(),
            })),
          }),
          breves.length > 0 ? itemListJsonLd : null,
        ]}
      />
      <Heros2027
        fond="peche"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Actualités", href: "/actualites" },
        ]}
        retour={{ nom: "Accueil", href: "" }}
        titre={{
          avant: "Actualités IA pour dirigeants\u00a0: ",
          accent: "ce qui sert vos résultats",
        }}
        bref={BREF_ACTUALITES_2027}
        bas={
          <>
            <p className="ac-pastille">Sourcé · sans jargon · daté</p>
            <p className="ac-act">
              <Link className="ac-lien" href="/fr/actualites/feed.xml" prefetch={false}>
                Suivre par RSS
              </Link>
            </p>
          </>
        }
        maj={
          maj ? (
            <>
              Mis à jour le <time dateTime={maj.toISOString().slice(0, 10)}>{dateLongue(maj)}</time>
            </>
          ) : undefined
        }
        droite={
          une
            ? (() => {
                const im = image(une);
                return (
                  <article className="ac-une">
                    <Link
                      href={`/fr/actualites/${une.slug}`}
                      prefetch={false}
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <Visuel
                        src={im.src}
                        alt=""
                        prioritaire
                        tailles="(min-width: 900px) 45vw, 100vw"
                      />
                    </Link>
                    <div className="ac-txt">
                      <h2 className="ac-cat">
                        À la une{une.newsCategory ? ` · ${une.newsCategory}` : ""}
                      </h2>
                      <h3 className="ac-t">
                        <Link href={`/fr/actualites/${une.slug}`} prefetch={false}>
                          {typoFr(une.title)}
                        </Link>
                      </h3>
                      {une.excerpt ? <p className="ac-chapo">{typoFr(une.excerpt)}</p> : null}
                      <Ligne b={une} />
                    </div>
                  </article>
                );
              })()
            : undefined
        }
      />

      <Section fond="sable" id="dernieres" etiquette="t-dernieres">
        <Titre niveau={2} texte={{ avant: "Les dernières ", accent: "brèves" }} id="t-dernieres" />
        {breves.length === 0 ? (
          <p className="ac-vide">
            La veille arrive : les premières brèves sont en préparation. En attendant, suivez le
            flux RSS ou lisez le blog.
          </p>
        ) : autres.length === 0 ? null : (
          <ul className="ac-grille ac-grille--3">
            {autres.map((b) => {
              const im = image(b);
              return (
                <li key={b.slug}>
                  <article className="ac-carte">
                    <Link
                      href={`/fr/actualites/${b.slug}`}
                      prefetch={false}
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <Visuel
                        src={im.src}
                        alt=""
                        tailles="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw"
                      />
                    </Link>
                    <div className="ac-txt">
                      {b.newsCategory ? <p className="ac-cat">{b.newsCategory}</p> : null}
                      <h3 className="ac-t">
                        <Link href={`/fr/actualites/${b.slug}`} prefetch={false}>
                          {typoFr(b.title)}
                        </Link>
                      </h3>
                      {b.excerpt ? <p className="ac-chapo">{typoFr(b.excerpt)}</p> : null}
                      <Ligne b={b} />
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
        <p className="ac-act">
          <Link className="ac-lien" href="/fr/blog" prefetch={false}>
            Lire les analyses du blog
          </Link>
        </p>
      </Section>

      <Section id="methode" etiquette="t-methode">
        <Titre
          niveau={2}
          texte={{ avant: "Comment nous ", accent: "choisissons" }}
          id="t-methode"
        />
        <Pictos2027 items={METHODE_ACTUALITES_2027} />
      </Section>

      {breves.length > 0 ? (
        <Section fond="sable" id="faq" etiquette="t-faq">
          <Titre
            niveau={2}
            texte={{ avant: "Questions sur la veille ", accent: "IA" }}
            id="t-faq"
          />
          <Faq id="faq-actualites" questions={FAQ_ACTUALITES_2027} />
        </Section>
      ) : null}

      <AppelFinal2027
        titre={{ avant: "Transformer la veille en ", accent: "décisions" }}
        depuis="actualites"
        micro={false}
        ligne={`La Journée IA repère, dans vos locaux, où l’IA vous fait gagner du temps. Pour commencer : ${PREMIER_CONTACT}.`}
      />
    </CadrePage2027>
  );
}
