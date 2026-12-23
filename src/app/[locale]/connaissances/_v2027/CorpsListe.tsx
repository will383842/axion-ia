import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CHIFFRES_PUBLICS } from "@/content/chiffres-publics";
import { buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";
import { extractKeyFact, type KeyFact } from "@/lib/knowledge/article-enrich";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import { AppelFinal2027, Feuille2027, Heros2027, typoFr } from "../../actualites/_v2027/commun";
import { kbFilItems, kbPagePath } from "../_views/fil-kb";
import {
  BREF_CONNAISSANCES_2027,
  DESCRIPTION_CONNAISSANCES_2027,
  FAQ_CONNAISSANCES_2027,
  NB_A_LIRE_EN_PREMIER,
  TITRE_CONNAISSANCES_PAGE_2027,
  libelleType2027,
} from "./contenu-2027";

export interface FicheListee {
  slug: string;
  title: string;
  excerpt: string | null;
  type: string;
  publishedAt: Date | null;
  readingTime: number | null;
}

function Meta({ f }: { f: FicheListee }) {
  return (
    <p className="ac-meta">
      {f.readingTime ? <span>{f.readingTime} min</span> : null}
      {f.publishedAt ? (
        <time dateTime={f.publishedAt.toISOString()}>
          {f.publishedAt.toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })}
        </time>
      ) : null}
    </p>
  );
}

function Tuile({ f, fait, teinte }: { f: FicheListee; fait: KeyFact | null; teinte: string }) {
  return (
    <article className={`ac-tuile${teinte}`}>
      <p className="ac-cat">{libelleType2027(f.type, f.slug)}</p>
      {fait ? <p className="ac-nb">{fait.value}</p> : null}
      <h3 className="ac-t">
        <Link href={`/fr/connaissances/${f.slug}`} prefetch={false}>
          {typoFr(titreAffichable(f.title))}
        </Link>
      </h3>
      {!fait && f.excerpt ? <p className="ac-chapo">{typoFr(f.excerpt)}</p> : null}
      <Meta f={f} />
    </article>
  );
}

/**
 * Liste de la base de connaissances v2027 (page 1 et suivantes) : corps serveur. `KbListingView` calcule la page, le
 * total et les fiches (mêmes règles de 404 et de pagination qu'avant) ; ce corps ne fait que les présenter.
 * Les 48 fiches de la page restent toutes liées, et la chaîne précédent / suivant est conservée (GEO-088).
 */
export function CorpsConnaissances2027({
  page,
  totalPages,
  parPage,
  items,
}: {
  page: number;
  parPage: number;
  totalPages: number;
  items: ReadonlyArray<FicheListee>;
}) {
  const premier = page === 1;
  const aLire = premier ? items.slice(0, NB_A_LIRE_EN_PREMIER) : [];
  const reste = premier ? items.slice(NB_A_LIRE_EN_PREMIER) : items;
  const faits = new Map(
    items.map((f) => [
      f.slug,
      extractKeyFact({ type: f.type, title: f.title, excerpt: f.excerpt }),
    ]),
  );
  const chemin = kbPagePath(page);
  const aPrecedent = page > 1;
  const aSuivant = page < totalPages;
  const nom =
    page > 1 ? `${TITRE_CONNAISSANCES_PAGE_2027} (page ${page})` : TITRE_CONNAISSANCES_PAGE_2027;
  const chiffreHero = CHIFFRES_PUBLICS.find((c) => c.id === "insee-ia-hausse-1-an");
  const maj = items.find((f) => f.publishedAt)?.publishedAt ?? null;

  return (
    <CadrePage2027 cle="connaissances">
      <Feuille2027 />
      {aPrecedent ? <link rel="prev" href={`/fr${kbPagePath(page - 1)}`} /> : null}
      {aSuivant ? <link rel="next" href={`/fr${kbPagePath(page + 1)}`} /> : null}
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: chemin,
            // `@id` propre à chaque page du hub : deux pages ne revendiquent pas la même entité.
            id: `${SITE_URL}/fr${chemin}#collection`,
            name: nom,
            inLanguage: "fr-FR",
            isPartOf: { "@id": `${SITE_URL}/fr#website` },
            description: DESCRIPTION_CONNAISSANCES_2027,
            speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
            ...(maj ? { dateModified: maj.toISOString().slice(0, 10) } : {}),
            hasPart: items.slice(0, 12).map((f) => ({
              "@type": "Article",
              headline: f.title,
              url: `${SITE_URL}/fr/connaissances/${f.slug}`,
              ...(f.publishedAt ? { datePublished: f.publishedAt.toISOString() } : {}),
            })),
          }),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Fiches de la base de connaissances",
            numberOfItems: items.length,
            // Position ABSOLUE dans la collection, pas relative à la page.
            itemListElement: items.map((f, i) => ({
              "@type": "ListItem",
              position: (page - 1) * parPage + i + 1,
              name: f.title,
              url: `${SITE_URL}/fr/connaissances/${f.slug}`,
            })),
          },
        ]}
      />
      <Heros2027
        fond="peche"
        fil={[
          { nom: "Accueil", href: "/" },
          ...kbFilItems(page).map((i) => ({ nom: i.label, href: i.href })),
        ]}
        // Première page : pas de lien de retour, il répéterait l'« Accueil » du fil d'Ariane.
        {...(page > 1 ? { retour: { nom: "Connaissances", href: "/connaissances" } } : {})}
        titre={{ avant: "Base de connaissances IA\u00a0: ", accent: "des repères pour décider" }}
        bref={BREF_CONNAISSANCES_2027}
        bas={
          <>
            <p className="ac-pastille">Une fiche, un chiffre, une source</p>
            <form className="ac-rech" role="search" action="/fr/recherche" method="get">
              <label className="ac-sr" htmlFor="ac-q">
                Rechercher une fiche
              </label>
              <input
                id="ac-q"
                name="q"
                type="search"
                placeholder="Un mot, un chiffre"
                autoComplete="off"
              />
              <button className="p27-btn" type="submit">
                Chercher
              </button>
            </form>
          </>
        }
        droite={
          premier && chiffreHero ? (
            <div
              className="ac-chiffre"
              role="img"
              aria-label={`Exemple de fiche : ${chiffreHero.valeur} ${chiffreHero.unite} de hausse du taux d’usage de l’IA en un an, entreprises de 10 salariés ou plus, Insee ${chiffreHero.annee}`}
            >
              <p className="ac-nb" aria-hidden="true">
                {chiffreHero.valeur} pts
              </p>
              <div aria-hidden="true">
                <p>
                  de hausse du taux d’usage de l’IA en un an (entreprises de 10 salariés ou plus).
                </p>
                <p className="ac-meta">Insee, {chiffreHero.annee}</p>
              </div>
            </div>
          ) : undefined
        }
        maj={
          maj ? (
            <>
              Mis à jour le{" "}
              <time dateTime={maj.toISOString().slice(0, 10)}>
                {maj.toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            </>
          ) : undefined
        }
      />

      {aLire.length > 0 ? (
        <Section fond="sable" id="fiches" etiquette="t-fiches">
          <Titre
            niveau={2}
            texte={{ avant: "Les fiches à lire en ", accent: "premier" }}
            id="t-fiches"
          />
          <ul className="ac-grille ac-grille--3">
            {aLire.map((f, i) => (
              <li key={f.slug}>
                <Tuile
                  f={f}
                  fait={faits.get(f.slug) ?? null}
                  teinte={
                    faits.get(f.slug)
                      ? i % 3 === 1
                        ? " ac-tuile--sombre"
                        : i % 3 === 2
                          ? " ac-tuile--brique"
                          : ""
                      : ""
                  }
                />
              </li>
            ))}
          </ul>
          <p className="ac-plus-fiches">
            <a className="p27-btn" href="#liste">
              Voir toutes les fiches
            </a>
          </p>
        </Section>
      ) : null}

      <Section id="liste" etiquette="t-liste">
        <Titre
          niveau={2}
          texte={
            premier
              ? { avant: "Parcourir ", accent: "les fiches" }
              : { avant: "Les fiches, ", accent: `page ${page}` }
          }
          id="t-liste"
        />
        {items.length === 0 ? (
          <p className="ac-vide">
            Aucune fiche publiée pour le moment. Les premières arrivent prochainement.
          </p>
        ) : (
          <ul className="ac-grille ac-grille--3">
            {reste.map((f) => (
              <li key={f.slug}>
                <Tuile f={f} fait={null} teinte="" />
              </li>
            ))}
          </ul>
        )}
        {totalPages > 1 ? (
          <nav className="ac-pages" aria-label="Pagination des connaissances">
            {aPrecedent ? (
              <Link className="ac-btn-contour" href={`/fr${kbPagePath(page - 1)}`} prefetch={false}>
                ← Précédent
              </Link>
            ) : (
              <span />
            )}
            <span>
              Page {page} sur {totalPages}
            </span>
            {aSuivant ? (
              <Link className="ac-btn-contour" href={`/fr${kbPagePath(page + 1)}`} prefetch={false}>
                Suivant →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </Section>

      {premier ? (
        <Section fond="sable" id="faq" etiquette="t-faq">
          <Titre
            niveau={2}
            texte={{ avant: "Questions sur la base de ", accent: "connaissances" }}
            id="t-faq"
          />
          <Faq id="faq-connaissances" questions={FAQ_CONNAISSANCES_2027} />
        </Section>
      ) : null}

      <AppelFinal2027
        titre={{ avant: "Passer de la lecture à ", accent: "votre entreprise" }}
        depuis="connaissances"
      />
    </CadrePage2027>
  );
}
