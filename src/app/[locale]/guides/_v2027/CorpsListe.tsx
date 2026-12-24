import Link from "next/link";
import { Heros2027, Visuel, dateLongue, typoFr } from "@/app/[locale]/actualites/_v2027/commun";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { Feuilles2027, FinNuit2027, Scene2027 } from "@/components/pages-2027/ressources/commun";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import { altImagePourLocale } from "@/lib/image-alt-fr";
import { estUrlPhotoUnsplash, photoAffichable } from "@/lib/images/photo-unsplash";
import { buildCollectionPageJsonLd, buildItemListJsonLd, SITE_URL } from "@/lib/seo";
import {
  altIllustrationParCategorie,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import type { GuideSummaryView } from "@/server/content-gen/guides/loader";
import {
  BREF_GUIDES_2027,
  DESCRIPTION_GUIDES_2027,
  FAQ_GUIDES_2027,
  VIDE_GUIDES_2027,
} from "./contenu-2027";

function image(g: GuideSummaryView): { src: string; alt: string; photo: boolean } {
  if (
    g.featuredImage &&
    photoAffichable(g.featuredImage, { nom: g.photographerName, url: g.photographerUrl })
  ) {
    return {
      src: g.featuredImage,
      alt: altImagePourLocale(g.featuredImageAlt, g.title, "fr"),
      photo: true,
    };
  }
  return {
    src: urlIllustrationArticle(null),
    alt: altIllustrationParCategorie(null),
    photo: false,
  };
}

/** Liste des guides v2027 : corps serveur, aucun JavaScript client. Chaque guide publié garde son lien. */
export function CorpsGuides2027({ guides }: { guides: ReadonlyArray<GuideSummaryView> }) {
  const url = `${SITE_URL}/fr/guides`;
  const maj = guides.reduce<Date | null>((m, g) => (!m || g.updatedAt > m ? g.updatedAt : m), null);
  return (
    <CadrePage2027 cle="guides">
      <Feuilles2027 />
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: "/guides",
            id: `${url}#collection`,
            name: "Guides IA pour dirigeants",
            inLanguage: "fr-FR",
            isPartOf: { "@id": `${SITE_URL}/fr#website` },
            description: DESCRIPTION_GUIDES_2027,
            abstract: BREF_GUIDES_2027,
            speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
            ...(guides.length > 0 ? { mainEntity: { "@id": `${url}#guides` } } : {}),
            ...(maj ? { dateModified: maj.toISOString().slice(0, 10) } : {}),
          }),
          guides.length > 0
            ? {
                ...buildItemListJsonLd({
                  locale: "fr",
                  path: "/guides",
                  name: "Guides piliers",
                  items: guides.map((g, i) => ({
                    position: i + 1,
                    name: g.title,
                    url: `${SITE_URL}/fr/guides/${g.slug}`,
                    description: g.excerpt || g.title,
                  })),
                }),
                "@id": `${url}#guides`,
              }
            : null,
        ]}
      />
      <Heros2027
        fond="peche"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Guides", href: "/guides" },
        ]}
        retour={{ nom: "Accueil", href: "" }}
        titre={{ avant: "Guides IA pour dirigeants\u00a0: ", accent: "piloter plutôt que subir" }}
        bref={BREF_GUIDES_2027}
        bas={<p className="ac-pastille">Étapes claires · exemples concrets</p>}
        maj={
          maj ? (
            <>
              Mis à jour le <time dateTime={maj.toISOString().slice(0, 10)}>{dateLongue(maj)}</time>
            </>
          ) : undefined
        }
        droite={
          <Scene2027
            nom="formation"
            alt="Illustration : une salle de formation avec un tableau et des chaises"
            prioritaire
          />
        }
      />

      <Section fond="sable" id="piliers" etiquette="t-piliers">
        <Titre niveau={2} texte={{ avant: "Les guides ", accent: "piliers" }} id="t-piliers" />
        {guides.length === 0 ? (
          <>
            <p className="ac-vide">{VIDE_GUIDES_2027}</p>
            <p className="ac-act">
              <Link className="ac-lien" href="/fr/blog" prefetch={false}>
                Lire le blog
              </Link>
              <Link className="ac-lien" href="/fr/stack-ia" prefetch={false}>
                Voir les outils IA
              </Link>
              <Link className="ac-lien" href="/fr/connaissances" prefetch={false}>
                Parcourir la base de connaissances
              </Link>
            </p>
          </>
        ) : (
          <ul className="ac-grille">
            {guides.map((g) => {
              const im = image(g);
              return (
                <li key={g.slug}>
                  <article className="ac-carte">
                    <Link
                      href={`/fr/guides/${g.slug}`}
                      prefetch={false}
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <Visuel
                        src={im.src}
                        alt=""
                        tailles="(min-width: 1024px) 45vw, (min-width: 640px) 45vw, 100vw"
                      />
                    </Link>
                    <div className="ac-txt">
                      <p className="ac-cat">Guide</p>
                      <h3 className="ac-t">
                        <Link href={`/fr/guides/${g.slug}`} prefetch={false}>
                          {typoFr(g.title)}
                        </Link>
                      </h3>
                      {g.excerpt ? <p className="ac-chapo">{typoFr(g.excerpt)}</p> : null}
                      <p className="ac-src">{g.readingTimeMinutes} min de lecture</p>
                      {im.photo && estUrlPhotoUnsplash(g.featuredImage) ? (
                        <UnsplashCreditTexte
                          photographerName={g.photographerName}
                          className="ac-credit"
                        />
                      ) : null}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section id="faq" etiquette="t-faq">
        <Titre niveau={2} texte={{ avant: "Questions sur les ", accent: "guides" }} id="t-faq" />
        <Faq id="faq-guides" questions={FAQ_GUIDES_2027} premiereOuverte />
      </Section>

      <FinNuit2027
        titre={{ avant: "Un cadrage ", accent: "personnalisé", apres: "\u00a0?" }}
        depuis="guides"
        ligne="Un échange, en visio ou par téléphone, gratuit et sans engagement."
      />
    </CadrePage2027>
  );
}
