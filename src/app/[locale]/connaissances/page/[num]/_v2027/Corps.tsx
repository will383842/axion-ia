/**
 * Page N (N ≥ 2) de la base de connaissances v2027, « le tiroir à fiches » : un tiroir de fiches à onglets ouvert
 * à la bonne page, puis les fiches comme des fiches de classeur, l'onglet coloré selon leur type.
 * Corps SERVEUR, aucun JavaScript client. Mêmes fiches, même découpage (48 par page), mêmes adresses et même 404
 * hors bornes que `KbListingView` ; les 48 fiches restent toutes liées et la chaîne précédent / suivant est gardée
 * (GEO-088). Sous le titre de la liste : les rubriques (ancres vers les groupes de la page) ; les fiches sont regroupées
 * par famille. Style : `public/refonte/pages/connaissances-page.css` (classes `kp-`) et, pour les rubriques et les
 * bandeaux de famille, `connaissances-visuel.css` (classes `kv-`).
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { paginationWindow } from "@/components/blog/BlogPagination";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { extractKeyFact } from "@/lib/knowledge/article-enrich";
import { countPublicKbEntries, fetchPublicKbList } from "@/lib/knowledge/public-fetch";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import {
  extraitPropre,
  familleVisuelle,
  nomCourtSource,
  nomDeFiche,
  texteAffichable,
} from "@/lib/knowledge/visuel-fiche";
import { buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";
import { kbFilItems, kbPagePath } from "../../../_views/fil-kb";
import {
  FeuilleVisuel2027,
  GroupesFamille,
  PictoFamille,
  Rubriques,
  grouperParFamille,
} from "../../../_v2027/visuel";
import {
  brefKbPage2027,
  descriptionMetaKbPage2027,
  h1KbPage2027,
  onglet2027,
} from "./contenu-2027";

/** Fiches par page : la même valeur que `KB_PAR_PAGE` de la vue d'origine (pagination inchangée). */
export const KB_PAR_PAGE_2027 = 48;
/** Une fiche sur huit est mise en avant (carte sombre, chiffre en grand quand la fiche en porte un). */
const PAS_VEDETTE = 8;

interface Fiche {
  slug: string;
  title: string;
  excerpt: string | null;
  type: string;
  publishedAt: Date | null;
  readingTime: number | null;
  /** Nom de la première source citée (pied de la carte) ; absent ou `null` : pas de source affichée. */
  source?: string | null;
}

/** Titre d'une fiche à l'écran (carte, tiroir) : court, jamais coupé au milieu d'un mot, nom de marque complet. */
const titreFiche = (f: Fiche): string => texteAffichable(titreAffichable(f.title));
/** Nom d'une fiche dans le JSON-LD : le même que le H1 de sa page (110 caractères au plus). */
const nomFiche = (f: Fiche): string => nomDeFiche(f.title, f.excerpt);

function Fleche({ retour = false }: { retour?: boolean }) {
  return (
    <svg
      className="kp-fl"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={retour ? "M19 12H5m6-6-6 6 6 6" : "M5 12h14m-6-6 6 6-6 6"} />
    </svg>
  );
}

function CarteFiche({ f, rang, vedette }: { f: Fiche; rang: number; vedette: boolean }) {
  const o = onglet2027(f.type, f.slug);
  const fait = vedette
    ? extractKeyFact({ type: f.type, title: f.title, excerpt: f.excerpt })
    : null;
  // Classe assemblée hors du JSX : dans `className`, Prettier (extension Tailwind) retire l'espace devant la variante.
  const classe = ["kp-fiche", `kp-t--${o.teinte}`, ...(vedette ? ["kp-fiche--vedette"] : [])].join(
    " ",
  );
  return (
    <article className={classe}>
      <p className="kp-onglet">
        <span className="kp-rang" aria-hidden="true">
          {rang}
        </span>
        <PictoFamille famille={familleVisuelle(f.slug, f.type)} taille={16} />
        {o.nom}
      </p>
      <div className="kp-corps">
        {fait ? <p className="kp-nb">{fait.value}</p> : null}
        <h4 className="kp-ft">
          <Link href={`/fr/connaissances/${f.slug}`} prefetch={false}>
            {titreFiche(f)}
          </Link>
        </h4>
        {vedette && !fait && f.excerpt ? (
          <p className="kp-chapo">{texteAffichable(extraitPropre(f.excerpt, 160))}</p>
        ) : null}
        {/* Pied : la source, pas la date (la même sur toutes les fiches d'un import). */}
        <p className="kp-meta">
          {f.source ? <span>Source : {texteAffichable(nomCourtSource(f.source))}</span> : null}
          {f.readingTime ? <span>{f.readingTime} min</span> : null}
        </p>
      </div>
    </article>
  );
}

export async function CorpsConnaissancesPage2027({ page }: { page: number }) {
  const total = await countPublicKbEntries();
  const totalPages = Math.max(1, Math.ceil(total / KB_PAR_PAGE_2027));
  // Hors bornes : 404 franc, sauf au build stub (la base y rend 0 fiche ; l'ISR repeuple, cf. GEO-061 et GEO-088).
  const auBuildStub = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
  if (page > totalPages && !auBuildStub) notFound();

  const debut = (page - 1) * KB_PAR_PAGE_2027;
  const items: ReadonlyArray<Fiche> = await fetchPublicKbList({
    take: KB_PAR_PAGE_2027,
    skip: debut,
  });
  const chemin = kbPagePath(page);
  const precedent = `/fr${kbPagePath(page - 1)}`;
  const suivant = page < totalPages ? `/fr${kbPagePath(page + 1)}` : null;
  const maj = items.find((f) => f.publishedAt)?.publishedAt ?? null;
  // Pas de fourchette « fiches X à Y sur Z » sans fiche (page au-delà du total, au build stub).
  const bref = brefKbPage2027(
    page,
    items.length > 0
      ? { de: debut + 1, a: debut + items.length, total: Math.max(total, debut + items.length) }
      : null,
  );
  // Les onglets du tiroir : les types de fiche réellement présents sur la page, dans l'ordre d'apparition.
  const onglets = [
    ...new Map(
      items.map((f) => [onglet2027(f.type, f.slug).nom, onglet2027(f.type, f.slug)]),
    ).values(),
  ];
  const groupes = grouperParFamille(items);
  // L'ordre AFFICHÉ, groupe après groupe : le numéro de chaque carte, l'ItemList et `hasPart` le suivent.
  const affichees = groupes.flatMap((g) => g.fiches);
  const premiere = affichees[0];
  const rangDe = new Map(affichees.map((f, i) => [f.slug, i]));
  // La mise en avant reste tirée de l'ordre de la base (une fiche sur huit, les mêmes qu'avant le regroupement).
  const rangBase = new Map(items.map((f, i) => [f.slug, i]));
  const estVedette = (f: Fiche) => (rangBase.get(f.slug) ?? 1) % PAS_VEDETTE === 0;

  return (
    <CadrePage2027 cle="connaissances">
      <FeuillePage2027 cle="connaissances-page" />
      <FeuilleVisuel2027 />
      <link rel="prev" href={precedent} />
      {suivant ? <link rel="next" href={suivant} /> : null}
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: chemin,
            // `@id` propre à chaque page : deux pages ne revendiquent pas la même entité.
            id: `${SITE_URL}/fr${chemin}#collection`,
            name: `Base de connaissances IA (page ${page})`,
            inLanguage: "fr-FR",
            isPartOf: { "@id": `${SITE_URL}/fr#website` },
            description: descriptionMetaKbPage2027(page),
            abstract: bref,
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
            name: `Fiches de la base de connaissances, page ${page}`,
            numberOfItems: affichees.length,
            // Position ABSOLUE dans la collection, pas relative à la page, dans l'ordre affiché.
            itemListElement: affichees.map((f, i) => ({
              "@type": "ListItem",
              position: debut + i + 1,
              name: nomFiche(f),
              url: `${SITE_URL}/fr/connaissances/${f.slug}`,
            })),
          },
        ]}
      />

      <section className="kp-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              ...kbFilItems(page).map((i) => ({ nom: i.label, href: i.href })),
            ]}
          />
          <div className="kp-hero-g">
            <div className="kp-tete">
              <Titre niveau={1} id="hero-heading" texte={h1KbPage2027(page)} />
              <p className="kp-appui">
                {items.length > 0
                  ? `Les fiches ${debut + 1} à ${debut + items.length} : un chiffre, une méthode ou une définition chacune.`
                  : "Les fiches de cette page arrivent bientôt."}
              </p>
            </div>
            {/* Le tiroir : décor (la première fiche est liée dans la liste, juste en dessous). */}
            <div className="kp-tiroir" aria-hidden="true">
              <ul className="kp-intercalaires">
                {onglets.slice(0, 5).map((o) => (
                  <li key={o.nom} className={`kp-t--${o.teinte}`}>
                    <span>{o.nom}</span>
                  </li>
                ))}
              </ul>
              <div
                className={`kp-devant kp-t--${premiere ? onglet2027(premiere.type, premiere.slug).teinte : "sable"}`}
              >
                <p className="kp-devant-o">
                  {premiere ? onglet2027(premiere.type, premiere.slug).nom : "Fiche"} · n°{" "}
                  {debut + 1}
                </p>
                <p className="kp-devant-t">
                  {premiere ? titreFiche(premiere) : "La base se remplit"}
                </p>
                <p className="kp-devant-l">
                  <i />
                  <i />
                  <i />
                </p>
              </div>
              <div className="kp-facade">
                <span className="kp-etiq">
                  Page {page} <small>sur {totalPages}</small>
                </span>
                <span className="kp-poignee" />
              </div>
            </div>
            <div className="kp-actions">
              <a className="p27-btn" href="#liste">
                Parcourir les fiches
              </a>
              <Link className="kp-retour" href={precedent} prefetch={false}>
                <Fleche retour /> Page précédente
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Section fond="sable" id="liste" etiquette="t-liste">
        <div className="kp-entete">
          <Titre
            niveau={2}
            id="t-liste"
            texte={{ avant: "Les fiches, ", accent: `page ${page}`, apres: ` sur ${totalPages}` }}
          />
          <p className="kp-bref" data-en-bref>
            {bref}
          </p>
          <Rubriques groupes={groupes} />
        </div>
        {items.length === 0 ? (
          <p className="kp-vide">Aucune fiche sur cette page pour le moment.</p>
        ) : (
          <GroupesFamille
            groupes={groupes}
            classeGrille="kp-grille"
            classeLi={(f) => (estVedette(f) ? "kp-large" : undefined)}
            rendre={(f) => (
              <CarteFiche
                f={f}
                rang={debut + (rangDe.get(f.slug) ?? 0) + 1}
                vedette={estVedette(f)}
              />
            )}
          />
        )}
        <nav className="kp-pages" aria-label="Pagination des connaissances">
          <Link className="kp-pg kp-pg--voisin" rel="prev" href={precedent} prefetch={false}>
            <Fleche retour /> Précédent
          </Link>
          <ul>
            {paginationWindow(page, totalPages).map((item, i) =>
              item === "ellipsis" ? (
                <li key={`e${i}`} aria-hidden="true" className="kp-pg-sep">
                  …
                </li>
              ) : (
                <li key={item}>
                  {item === page ? (
                    <span className="kp-pg kp-pg--cur" aria-current="page">
                      <span className="kp-sr">Page </span>
                      {item}
                    </span>
                  ) : (
                    <Link className="kp-pg" href={`/fr${kbPagePath(item)}`} prefetch={false}>
                      <span className="kp-sr">Page </span>
                      {item}
                    </Link>
                  )}
                </li>
              ),
            )}
          </ul>
          {suivant ? (
            <Link
              className="kp-pg kp-pg--voisin kp-pg--suite"
              rel="next"
              href={suivant}
              prefetch={false}
            >
              Suivant <Fleche />
            </Link>
          ) : (
            <span className="kp-pg-fin">Fin de la base</span>
          )}
        </nav>
      </Section>

      <Section fond="peche" id="chercher" etiquette="t-chercher">
        <div className="kp-chercher">
          <Titre niveau={2} id="t-chercher" texte={{ avant: "Un mot, ", accent: "une fiche" }} />
          <form className="kp-rech" role="search" action="/fr/recherche" method="get">
            <label className="kp-sr" htmlFor="kp-q">
              Rechercher une fiche
            </label>
            <input
              id="kp-q"
              name="q"
              type="search"
              placeholder="Un mot, un chiffre"
              autoComplete="off"
            />
            <button className="p27-btn" type="submit">
              Chercher
            </button>
          </form>
        </div>
      </Section>

      <Section fond="mocha" id="appel-final" etiquette="t-fin">
        <div className="kp-fin">
          <Titre niveau={2} id="t-fin" texte={{ avant: "De la fiche à ", accent: "vos marges" }} />
          <p className="kp-fin-st">
            Un échange, en visio ou par téléphone, gratuit et sans engagement.
          </p>
          <BoutonAppel depuis="connaissances-page" />
        </div>
      </Section>
    </CadrePage2027>
  );
}
