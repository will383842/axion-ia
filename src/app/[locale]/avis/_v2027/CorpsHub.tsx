import Link from "next/link";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { ReviewFilters as BarreFiltres } from "@/components/reviews/ReviewFilters";
import { clientSectorLabel } from "@/content/sectors";
import { getVilleCore } from "@/content/villes/core";
import { buildCollectionPageJsonLd, buildItemListJsonLd, SITE_URL } from "@/lib/seo";
import { getOffre } from "@/lib/reviews/offres";
import { slugFacetteOffre } from "@/lib/reviews/offre-avis";
import { orgAggregateJsonLd } from "@/server/reviews/jsonld";
import type { AggregateRatingData, PublicReview } from "@/server/reviews/queries";
import {
  AppelFinalAvis,
  Bouton,
  CadreAvis,
  GrilleAvis,
  HeroAvis,
  LienDiscret,
  VoirAussi,
} from "./commun";
import { ETAPES, FAQ_HUB, REGLES } from "./contenu-2027";

type Facette = { key: string; count: number };

const joli = (slug: string) =>
  slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

export interface PropsHub {
  avis: ReadonlyArray<PublicReview>;
  /** Avis qui répondent aux filtres en cours. */
  total: number;
  /** Tous les avis publiés, sans filtre : le seul nombre annoncé en tête. */
  totalPublies: number;
  page: number;
  pages: number;
  /** Note moyenne : déjà filtrée par le seuil de 5 avis (sinon null). */
  agg: AggregateRatingData | null;
  services: ReadonlyArray<Facette>;
  secteurs: ReadonlyArray<Facette>;
  villes: ReadonlyArray<Facette>;
  departements: ReadonlyArray<Facette>;
  filtres: { note?: string; service?: string; secteur?: string; q?: string };
}

function lienPage(filtres: PropsHub["filtres"], p: number): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filtres)) if (v) qs.set(k, v);
  if (p > 1) qs.set("page", String(p));
  const s = qs.toString();
  return `/fr/avis${s ? `?${s}` : ""}`;
}

const noteFr = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 1 });

/** Hub v2027. Serveur seulement. Seuls les avis publiés sont rendus ; aucune note si moins de 5 avis. */
export function CorpsHub2027(p: PropsHub) {
  const collection = buildCollectionPageJsonLd({
    locale: "fr",
    path: "/avis",
    name: "Avis clients Axion-IA.com",
    description:
      "Retours d'expérience clients sur les services IA d'Axion-IA.com (audit, formation, mise en place, accompagnement, sites web augmentés).",
  });
  const liste = p.avis.length
    ? buildItemListJsonLd({
        locale: "fr",
        path: "/avis",
        name: "Avis clients Axion-IA.com",
        items: p.avis.map((r, i) => ({
          position: i + 1,
          name: r.title ?? `Avis de ${r.authorFirstName} ${r.authorLastInitial}`,
          url: `${SITE_URL}/fr/avis/${r.slug}`,
        })),
      })
    : null;
  const filtreActif = Object.values(p.filtres).some(Boolean);
  // Le nom accentué vient des avis affichés, puis de la liste des communes ; à défaut, il est refait depuis l'adresse.
  const nomVille = (slug: string) =>
    p.avis.find((r) => r.citySlug === slug)?.cityName ?? getVilleCore(slug)?.nameFr ?? joli(slug);
  return (
    <CadreAvis>
      <JsonLd graphe={[collection, liste, orgAggregateJsonLd(p.agg)]} />
      <HeroAvis
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Avis clients", href: "/avis" },
        ]}
        titre={{ avant: "Avis clients ", accent: "Axion-IA.com" }}
        intro="Les retours d’expérience de nos clients, relus à la main avant publication. Les avis positifs comme les avis négatifs."
        introTel="Relus à la main, positifs comme négatifs."
        chiffres={[
          {
            n: String(p.totalPublies),
            t: p.totalPublies > 1 ? "avis publiés à ce jour" : "avis publié à ce jour",
          },
          // Visible dès que `AggregateRating` est émis (même agrégat) : le balisage suit toujours la page.
          ...(p.agg
            ? [{ n: `${noteFr(p.agg.ratingValue)}/5`, t: "note moyenne de ces avis" }]
            : []),
          { n: "15 jours", t: "ouvrés au plus pour publier ou refuser" },
          { n: "5 ans", t: "d’affichage" },
        ]}
      >
        <Bouton href="/fr/avis/deposer">Déposer un avis</Bouton>
        <LienDiscret href="/fr/avis/charte">Comment nous contrôlons les avis</LienDiscret>
      </HeroAvis>

      <Section etiquette="av-liste">
        <Titre niveau={2} texte={{ avant: "Tous les ", accent: "avis" }} id="av-liste" />
        {p.services.length ? (
          <ul className="av-puces av-tel-non" aria-label="Avis par prestation">
            {p.services.map((f) => (
              <li key={f.key}>
                <Link
                  href={`/fr/avis/service/${slugFacetteOffre(f.key as never)}`}
                  prefetch={false}
                >
                  {getOffre(f.key)?.libelle ?? f.key} <span>{f.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <details className="av-filtres" open={filtreActif}>
          <summary>Filtrer les avis</summary>
          <BarreFiltres values={p.filtres} resetHref="/fr/avis" />
        </details>
        <p className="av-compte" aria-live="polite">
          {p.total} avis
        </p>
        {p.avis.length ? (
          <GrilleAvis avis={p.avis} />
        ) : (
          <div className="av-aucun">
            <p>Aucun avis ne correspond à ces critères.</p>
            <LienDiscret href="/fr/avis">Voir tous les avis</LienDiscret>
          </div>
        )}
        {p.pages > 1 ? (
          <nav className="av-pages" aria-label="Pagination des avis">
            {p.page > 1 ? (
              <Link href={lienPage(p.filtres, p.page - 1)} prefetch={false} rel="prev">
                ← Précédent
              </Link>
            ) : null}
            <span>
              Page {p.page} / {p.pages}
            </span>
            {p.page < p.pages ? (
              <Link href={lienPage(p.filtres, p.page + 1)} prefetch={false} rel="next">
                Suivant →
              </Link>
            ) : null}
          </nav>
        ) : null}
      </Section>

      <Section fond="sable" etiquette="av-regles">
        <Titre
          niveau={2}
          texte={{ avant: "Ce que nous ", accent: "respectons", apres: " pour chaque avis" }}
          id="av-regles"
        />
        <p className="av-tel-non">Quatre règles, écrites noir sur blanc dans la charte des avis.</p>
        <ul className="av-tuiles">
          {REGLES.map((r) => (
            <li key={r.t}>
              <b>{r.t}</b>
              <span>{r.d}</span>
            </li>
          ))}
        </ul>
      </Section>

      {p.villes.length || p.departements.length || p.secteurs.length ? (
        <Section etiquette="av-facettes">
          <Titre
            niveau={2}
            texte={{ avant: "Parcourir par ", accent: "lieu ou métier" }}
            id="av-facettes"
          />
          <details className="av-plie" open>
            <summary>Ville, département, secteur</summary>
            {p.villes.length ? (
              <>
                <h3 className="av-h3">Par ville</h3>
                <ul className="av-puces">
                  {p.villes.map((f) => (
                    <li key={f.key}>
                      <Link href={`/fr/avis/ville/${f.key}`} prefetch={false}>
                        {nomVille(f.key)} <span>{f.count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {p.departements.length ? (
              <>
                <h3 className="av-h3">Par département</h3>
                <ul className="av-puces">
                  {p.departements.map((f) => (
                    <li key={f.key}>
                      <Link href={`/fr/avis/departement/${f.key}`} prefetch={false}>
                        Dép. {f.key} <span>{f.count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {p.secteurs.length ? (
              <>
                <h3 className="av-h3">Par secteur d’activité</h3>
                <ul className="av-puces">
                  {p.secteurs.map((f) => (
                    <li key={f.key}>
                      <Link href={`/fr/avis/secteur/${f.key}`} prefetch={false}>
                        {clientSectorLabel(f.key)} <span>{f.count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </details>
        </Section>
      ) : null}

      <Section fond="peche" etiquette="av-etapes">
        <Titre niveau={2} texte={{ avant: "Comment ", accent: "ça marche" }} id="av-etapes" />
        <ol className="av-etapes av-etapes--ligne">
          {ETAPES.map((e, i) => (
            <li key={e.t}>
              <i>{i + 1}</i>
              <div>
                <b>{e.t}</b>
                <span>{e.d}</span>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section fond="sable" etiquette="av-faq">
        <Titre
          niveau={2}
          texte={{ avant: "Vos questions sur les ", accent: "avis clients" }}
          id="av-faq"
        />
        <Faq id="faq-avis" questions={FAQ_HUB} />
      </Section>

      <VoirAussi
        fond="ivoire"
        liens={[
          { href: "/fr/avis/charte", nom: "Comment nous contrôlons les avis" },
          { href: "/fr/avis/deposer", nom: "Déposer un avis" },
          { href: "/fr/journee-ia", nom: "La Journée IA" },
          { href: "/fr/contact", nom: "Contact" },
        ]}
      />
      <AppelFinalAvis />
    </CadreAvis>
  );
}
