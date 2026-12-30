/**
 * Page « Carrières » v2027, corps SERVEUR (aucun JavaScript client : recherche et filtres restent des liens et un
 * formulaire GET, comme l'ancienne page). Rendu seulement si `pageNouvelle(CLE_CARRIERES, locale)`.
 * Idée visuelle : le badge d'équipe au cordon, encore vide, « Votre poste », et le nombre de métiers en grand, avec la répartition vivier / indépendants.
 * Données : mêmes offres, mêmes filtres, mêmes liens et même JSON-LD (ItemList, CollectionPage, FAQPage) que l'ancienne
 * page. Aucune photo de banque d'images (charte § 10) : chaque métier a sa vignette dessinée.
 * CSS : `public/refonte/pages/carrieres.css`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { BlocAvisCollaborateurs } from "@/components/reviews/BlocAvisCollaborateurs";
import {
  CAREER_CATEGORIES,
  CAREER_VERTICALS,
  careerCategoryLabel,
} from "@/content/careers/categories";
import { WORKMODE_LABELS } from "@/lib/careers/format";
import { ligneRepartition } from "@/lib/careers/offre-ouverte";
import { SITE_URL, buildCollectionPageJsonLd } from "@/lib/seo";

import type { JobOffer } from "../../../../../prisma/generated/client";
import { CarteOffre } from "./CarteOffre";
import { CLE_CARRIERES } from "./cles";
import {
  DECOUVRIR,
  DESCRIPTION_JSONLD,
  FAQ,
  FAQ_TITRE,
  FIL,
  FRANCE,
  H1,
  HERO,
  OFFRES,
  POURQUOI,
  SURTITRE,
  WIDGET,
} from "./contenu-2027";
import { Picto, metier } from "./pictos";
import { ApercuWidget, BadgeEquipe } from "./visuels";

export interface FiltresCarrieres {
  category?: string | undefined;
  workMode?: string | undefined;
  q?: string | undefined;
}

/** Même adresse que l'ancien filtre : `/fr/carrieres` + `category`, `workMode`, `q`. */
function lienFiltre(sp: FiltresCarrieres, cat?: string, wm?: string): string {
  const q = new URLSearchParams();
  if (cat) q.set("category", cat);
  if (wm) q.set("workMode", wm);
  if (sp.q) q.set("q", sp.q);
  const s = q.toString();
  return `/fr/carrieres${s ? `?${s}` : ""}#offres`;
}

export async function CorpsCarrieres2027({
  toutes,
  offres,
  filtres,
  villes,
  itemList,
}: {
  /** Toutes les offres publiées (compteur, filtres disponibles). */
  toutes: JobOffer[];
  /** Offres après filtres et recherche. */
  offres: JobOffer[];
  filtres: FiltresCarrieres;
  villes: ReadonlyArray<string>;
  itemList: Record<string, unknown>;
}) {
  const n = toutes.length;
  const categories = Array.from(new Set(toutes.map((o) => o.category)));
  const modes = Array.from(new Set(toutes.map((o) => o.workMode)));
  const collection = buildCollectionPageJsonLd({
    locale: "fr",
    path: "/carrieres",
    id: `${SITE_URL}/fr/carrieres#webpage`,
    name: "Emploi IA · Axion-IA.com",
    description: DESCRIPTION_JSONLD,
    breadcrumb: { "@id": `${SITE_URL}/fr/carrieres#breadcrumb` },
    speakable: { selectors: ["h1", "[data-en-bref]"] },
  });

  return (
    <CadrePage2027 cle={CLE_CARRIERES}>
      <FeuillePage2027 cle="carrieres" />
      <JsonLd graphe={[offres.length > 0 ? itemList : null, collection]} />

      {/* 1. Premier écran (B1) : le nombre de métiers en grand, le badge à remplir */}
      <section className="car-hero" aria-labelledby="car-h1">
        <div className="p27-in">
          <FilAriane items={FIL} />
          <div className="car-hero-g">
            <div className="car-hero-t">
              <p className="car-kick">{SURTITRE}</p>
              <h1 id="car-h1" className="p27-h p27-h--1">
                {H1.debut}
                <span className="car-nw">{H1.insecable}</span>{" "}
                <em className="p27-acc">{H1.accent}</em> <span className="car-nw">{H1.marque}</span>
              </h1>
              {n > 0 ? (
                <p className="car-gros">
                  <b>{n}</b>
                  <span>métier{n > 1 ? "s" : ""}</span>
                  <small className="car-repart">{ligneRepartition(toutes)}</small>
                </p>
              ) : null}
              <p className="car-lead" data-speakable data-en-bref>
                {HERO.enBref}
              </p>
              <div className="car-actions">
                <a className="p27-btn" href="#offres" data-cta="careers-hero-see-offers">
                  {HERO.principal}
                </a>
                <Link
                  className="p27-btn car-btn-contour"
                  href="/fr/carrieres/candidature-spontanee"
                  prefetch={false}
                  data-cta="careers-hero-spontaneous"
                >
                  {HERO.secondaire}
                </Link>
              </div>
            </div>
            <figure className="car-hero-fig">
              <BadgeEquipe libelle={HERO.badge} />
            </figure>
          </div>
        </div>
      </section>

      {/* 2. Pourquoi nous rejoindre (B10, tuiles à pictogramme sur mocha) */}
      <Section fond="mocha" id="pourquoi" etiquette="car-t-pourquoi">
        <div className="car-pq">
          <div className="car-pq-t">
            <Titre niveau={2} id="car-t-pourquoi" texte={POURQUOI.titre} />
            <p className="car-pq-l">{POURQUOI.court}</p>
            <details className="car-plus">
              <summary>{POURQUOI.plus}</summary>
              <p>{POURQUOI.long}</p>
            </details>
          </div>
          <ul className="car-tuiles">
            {POURQUOI.cartes.map((c) => (
              <li key={c.titre}>
                <span className="car-tuile-p">
                  <Picto nom={c.picto} />
                </span>
                <h3>{c.titre}</h3>
                <p>{c.texte}</p>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* 3. Les offres : recherche, filtres, cartes par métier */}
      <Section id="offres" etiquette="car-t-offres">
        <div className="car-offres-tete">
          <Titre niveau={2} id="car-t-offres" texte={OFFRES.titre} />
          <form method="get" action="/fr/carrieres#offres" className="car-rech" role="search">
            {filtres.category ? (
              <input type="hidden" name="category" value={filtres.category} />
            ) : null}
            {filtres.workMode ? (
              <input type="hidden" name="workMode" value={filtres.workMode} />
            ) : null}
            <input
              type="search"
              name="q"
              defaultValue={filtres.q ?? ""}
              placeholder={OFFRES.recherche}
              aria-label={OFFRES.rechercheAria}
            />
            <button type="submit">
              <Picto nom="loupe" />
              <span>{OFFRES.chercher}</span>
            </button>
          </form>
        </div>
        {categories.length > 1 ? (
          <nav aria-label={OFFRES.filtreCategorie} className="car-filtres">
            <Link
              href={lienFiltre(filtres, undefined, filtres.workMode)}
              aria-current={!filtres.category ? "true" : undefined}
              prefetch={false}
            >
              {OFFRES.toutes}
            </Link>
            {categories.map((c) => (
              <Link
                key={c}
                href={lienFiltre(filtres, c, filtres.workMode)}
                aria-current={filtres.category === c ? "true" : undefined}
                prefetch={false}
              >
                {careerCategoryLabel(c, true)}
              </Link>
            ))}
          </nav>
        ) : null}
        {modes.length > 1 ? (
          <nav aria-label={OFFRES.filtreMode} className="car-filtres car-filtres--mode">
            <Link
              href={lienFiltre(filtres, filtres.category, undefined)}
              aria-current={!filtres.workMode ? "true" : undefined}
              prefetch={false}
            >
              {OFFRES.tousLieux}
            </Link>
            {modes.map((w) => (
              <Link
                key={w}
                href={lienFiltre(filtres, filtres.category, w)}
                aria-current={filtres.workMode === w ? "true" : undefined}
                prefetch={false}
              >
                {WORKMODE_LABELS[w]?.fr ?? w}
              </Link>
            ))}
          </nav>
        ) : null}

        {offres.length === 0 ? (
          <div className="car-vide">
            <p>{OFFRES.vide}</p>
            <Link
              className="p27-btn"
              href="/fr/carrieres/candidature-spontanee"
              prefetch={false}
              data-cta="careers-empty-contact"
            >
              {HERO.secondaire}
            </Link>
          </div>
        ) : (
          <div className="car-groupes">
            {CAREER_CATEGORIES.filter((cat) => offres.some((o) => o.category === cat.slug)).map(
              (cat) => {
                const liste = offres.filter((o) => o.category === cat.slug);
                return (
                  <div
                    key={cat.slug}
                    className={`car-groupe ${liste.length > 4 ? "car-groupe--large" : ""}`}
                  >
                    <h3 className="car-groupe-t">
                      <span className={`car-groupe-p car-vig--${metier(cat.slug).teinte}`}>
                        <Picto nom={metier(cat.slug).picto} />
                      </span>
                      {cat.fr}
                      <span className="car-groupe-n" aria-label={`${liste.length} offres`}>
                        {liste.length}
                      </span>
                    </h3>
                    <ul className="car-cartes">
                      {liste.map((o) => (
                        <li key={o.id}>
                          <CarteOffre offre={o} />
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              },
            )}
          </div>
        )}
      </Section>

      {/* 4. Partout en France (B3, un chiffre et ses pastilles ; tampon de lieu D11) */}
      <Section fond="peche" id="partout" etiquette="car-t-partout">
        <div className="car-fr">
          <div className="car-fr-t">
            <Titre niveau={2} id="car-t-partout" texte={FRANCE.titre} />
            <p className="car-fr-n">
              <b>{villes.length}</b>
              <span>{FRANCE.libelleVilles}</span>
            </p>
            <p className="car-fr-l">{FRANCE.texte}</p>
            <p className="car-note">{FRANCE.vivier}</p>
            <p className="car-note">{FRANCE.egalite}</p>
          </div>
          <div className="car-fr-v">
            <span className="car-tampon" aria-hidden="true">
              {FRANCE.tampon}
            </span>
            <ul className="car-villes">
              {villes.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* 5. Questions (B12) */}
      <Section id="questions" etiquette="car-t-faq">
        <div className="car-faq">
          <Titre niveau={2} id="car-t-faq" texte={FAQ_TITRE} />
          <Faq id="faq-carrieres" questions={FAQ} premiereOuverte />
        </div>
      </Section>

      {/* 6. Afficher nos offres sur votre site (B15, carte d'appel inclinée sur safran) */}
      <Section fond="safran" id="integrer-offres" etiquette="car-t-widget">
        <div className="car-wid">
          <div>
            <Titre niveau={2} id="car-t-widget" texte={WIDGET.titre} large />
            <p className="car-wid-l">{WIDGET.texte}</p>
            <ul className="car-coches">
              {WIDGET.atouts.map((a) => (
                <li key={a}>
                  <Picto nom="coche" />
                  {a}
                </li>
              ))}
            </ul>
            <Link
              className="p27-btn car-btn-encre"
              href="/fr/carrieres/widget-builder"
              prefetch={false}
              data-cta="offers-embed-promo-builder"
            >
              {WIDGET.bouton}
            </Link>
            <p className="car-pour">{WIDGET.pour}</p>
            <ul className="car-publics">
              {WIDGET.publics.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <ApercuWidget />
        </div>
      </Section>

      {/* 7. Découvrir Axion-IA.com : maillage vers les prestations, réseaux */}
      <Section fond="mocha" id="decouvrir" etiquette="car-t-dec">
        <div className="car-dec">
          <div>
            <Titre niveau={2} id="car-t-dec" texte={DECOUVRIR.titre} />
            <p className="car-dec-l">{DECOUVRIR.texte}</p>
            <ul className="car-liens">
              {CAREER_VERTICALS.map((v) => (
                <li key={v.href}>
                  <Link href={`/fr${v.href}`} prefetch={false}>
                    {v.fr}
                    <Picto nom="fleche" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="car-suivre">
            <h3>{DECOUVRIR.suivre}</h3>
            <p>{DECOUVRIR.suivreTexte}</p>
            <ul>
              {DECOUVRIR.reseaux.map((r) => (
                <li key={r.nom}>
                  <a href={r.href} target="_blank" rel="noopener noreferrer" aria-label={r.aria}>
                    {r.nom}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>
      <BlocAvisCollaborateurs />
    </CadrePage2027>
  );
}
