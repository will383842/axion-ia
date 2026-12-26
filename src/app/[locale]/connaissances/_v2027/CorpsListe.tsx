import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CHIFFRES_PUBLICS } from "@/content/chiffres-publics";
import { buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";
import { nomDeFiche } from "@/lib/knowledge/visuel-fiche";
import { AppelFinal2027, Feuille2027, Heros2027 } from "../../actualites/_v2027/commun";
import { kbFilItems, kbPagePath } from "../_views/fil-kb";
import {
  BREF_CONNAISSANCES_2027,
  DESCRIPTION_CONNAISSANCES_2027,
  FAQ_CONNAISSANCES_2027,
  NB_A_LIRE_EN_PREMIER,
  TITRE_CONNAISSANCES_PAGE_2027,
} from "./contenu-2027";
import {
  FeuilleVisuel2027,
  GroupesFamille,
  Rubriques,
  TuileFiche,
  grouperParFamille,
} from "./visuel";

export interface FicheListee {
  slug: string;
  title: string;
  excerpt: string | null;
  type: string;
  publishedAt: Date | null;
  readingTime: number | null;
  /** Nom de la première source citée (pied de la tuile) ; absent ou `null` : pas de pied. */
  source?: string | null;
}

/** Nom d'une fiche dans le JSON-LD : le même que le H1 de sa page (110 caractères au plus, jamais de mot coupé). */
const nomFiche = (f: FicheListee): string => nomDeFiche(f.title, f.excerpt);

/**
 * Liste de la base de connaissances v2027 (page 1 et suivantes) : corps serveur. `KbListingView` calcule la page, le
 * total et les fiches (mêmes règles de 404 et de pagination qu'avant) ; ce corps ne fait que les présenter.
 * Les 48 fiches de la page restent toutes liées, une fois chacune, et la chaîne précédent / suivant est conservée
 * (GEO-088). Sous le héros : les rubriques (ancres vers les groupes de la page, aucun paramètre d'adresse, aucun
 * JavaScript) ; les fiches sont regroupées par famille, chaque groupe sous son bandeau.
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
  // Mise en avant seulement s'il reste des fiches à parcourir ensuite : chaque fiche est liée une fois.
  const aLire =
    premier && items.length > NB_A_LIRE_EN_PREMIER ? items.slice(0, NB_A_LIRE_EN_PREMIER) : [];
  const reste = items.slice(aLire.length);
  const groupes = grouperParFamille(reste);
  // L'ordre AFFICHÉ : les fiches à lire en premier, puis les groupes par famille. L'ItemList et `hasPart` le suivent.
  const affichees = [...aLire, ...groupes.flatMap((g) => g.fiches)];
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
      <FeuilleVisuel2027 />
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
            hasPart: affichees.slice(0, 12).map((f) => ({
              "@type": "Article",
              headline: nomFiche(f),
              url: `${SITE_URL}/fr/connaissances/${f.slug}`,
              ...(f.publishedAt ? { datePublished: f.publishedAt.toISOString() } : {}),
            })),
          }),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Fiches de la base de connaissances",
            numberOfItems: affichees.length,
            // Position ABSOLUE dans la collection, pas relative à la page, dans l'ordre affiché.
            itemListElement: affichees.map((f, i) => ({
              "@type": "ListItem",
              position: (page - 1) * parPage + i + 1,
              name: nomFiche(f),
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
            <form className="ac-rech kv-rech" role="search" action="/fr/recherche" method="get">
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

      {groupes.length > 0 ? (
        // Rubriques : pastilles de famille (charte B2, pastilles sous la réponse courte), ancres vers les groupes.
        <div className="p27-sec kv-rub-sec">
          <div className="p27-in">
            <Rubriques groupes={groupes} />
          </div>
        </div>
      ) : null}

      {aLire.length > 0 ? (
        <Section fond="sable" id="fiches" etiquette="t-fiches">
          <Titre
            niveau={2}
            texte={{ avant: "Les fiches à lire en ", accent: "premier" }}
            id="t-fiches"
          />
          {/* Une grande tuile et quatre petites (charte B10, tuiles à pictogramme : vedette + suivantes). */}
          <ul className="kv-une">
            {aLire.map((f, i) => (
              <li key={f.slug}>
                <TuileFiche f={f} {...(i === 0 ? { variante: "une" as const } : {})} />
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
          <GroupesFamille groupes={groupes} rendre={(f) => <TuileFiche f={f} niveau={4} />} />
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
        sansCartePied
      />
    </CadrePage2027>
  );
}
