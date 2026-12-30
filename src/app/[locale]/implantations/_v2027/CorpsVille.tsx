/**
 * Page ville v2027 (`/fr/implantations/[region]/[ville]`) : composant SERVEUR, aucun JavaScript client. Source :
 * maquette maquette-implantations-ville.html (Rennes). Textes locaux = `journee-ia-locale` (testés sur toutes les
 * villes) ; aucune donnée sans source (INSEE) ; PAS de FAQPage (D7 : les questions restent visibles) ; aucune fausse
 * présence locale (« nous venons dans votre entreprise ») ; ville d'une région d'outre-mer : aucun prix ; ville
 * hors maillage (Grenoble) : jamais citée ailleurs, sa propre page reste telle quelle.
 * Blocs repris de l'ancienne page, avec ses composants et ses lectures (articles, vidéo, infographies, avis,
 * collaborateurs, image de la ville, galerie) : chacun ne rend rien sans contenu réel. Fonds : `.im-alt` alterne ivoire
 * et sable sur les sections réellement rendues.
 */
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { PRESTATIONS } from "@/components/nav/v2027/nav-registre";
import { CollaborateursProches } from "@/components/equipe/CollaborateursProches";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { LienImageVille } from "@/components/galerie/LienImageVille";
import { BlocAvis } from "@/components/reviews/BlocAvis";
import { EncartEnVideo } from "@/components/videos/EncartEnVideo";
import { VilleCommunesProches } from "@/components/ville/VilleCommunesProches";
import { VilleFicheLocale } from "@/components/ville/VilleFicheLocale";
import { getRegion } from "@/content/regions";
import { type Ville, isVilleIndexable } from "@/content/villes";
import { ficheLocale } from "@/content/villes/fiches-locales";
import { hasVilleHeroImage } from "@/content/villes/hero-images-map";
import { VILLES_HORS_MAILLAGE } from "@/content/villes/villes-indexees";
import { liensReference } from "@/content/villes/page-de-reference";
import {
  aVille,
  codeDepartement,
  enBrefVille,
  estOutreMer,
  faqVille,
  h1Ville,
  libelleDepartement,
  paragrapheHeroVille,
  secteursLisibles,
} from "@/content/villes/journee-ia-locale";
import { fmtPopulation } from "@/lib/intl";
import { porteeVille } from "@/lib/reviews/portees";
import { THEME_GENERIQUE_VILLES } from "@/server/videos/encarts";
import { SignaturePageLocale } from "@/components/local/SignaturePageLocale";
import { SourceChiffre } from "@/components/local/SourceChiffre";
import { sourcePopulationVille, sourceSecteurs } from "@/content/sources-locales";
import { avecEspacesInsecables } from "@/lib/cas-concrets/typographie";

import { ArticlesVille } from "./ArticlesVille";
import {
  AppelFinal,
  BandeauPrix,
  Feuille,
  Fil,
  LienFleche,
  LienJourneeIa,
  Moments,
  adresse,
} from "./commun";
import { MOMENTS_VILLE } from "./contenu-2027";
import { jsonLdVille } from "./jsonld-2027";
import {
  CarteLocale,
  HerosLocal,
  PhotoVille,
  PlaqueDepartements,
  avecAccent,
} from "./PiecesLocales";

/**
 * Formules d'avant le registre encore présentes dans les fiches locales rédigées (données partagées, hors périmètre de
 * la refonte : à corriger par la session content-gen). Une fiche, ou une question de fiche, qui en porte une n'est
 * PAS rendue par le nouveau corps (PC-D14) ; l'ancienne page, elle, ne change pas.
 */
const FORMULES_ANCIENNES = new RegExp(
  ["diagnostic\\sia", "45[\\s\\u00a0\\u202f]?min", "de 2 à 250 sal"].join("|"),
  "i",
);
/** Ville hors maillage : jamais citée par la fiche d'une AUTRE ville ; sa propre page garde sa fiche et ses questions. */
const citeUneVilleHorsMaillage = (texte: string, slug: string): boolean =>
  [...VILLES_HORS_MAILLAGE].some((v) => v !== slug && texte.toLowerCase().includes(v));
const aEcarter = (texte: string, slug: string): boolean =>
  FORMULES_ANCIENNES.test(texte) || citeUneVilleHorsMaillage(texte, slug);

/** Secteurs de la ville, tels que les données les portent (jamais inventés). */
function secteursDeLaVille(ville: Ville): ReadonlyArray<string> {
  const verifies = ville.economicData?.topSectorsNaf?.map((s) => s.label) ?? [];
  return secteursLisibles(verifies.length > 0 ? verifies : (ville.copy?.topSectorsNaf ?? []));
}

export function CorpsVille2027({ ville }: { ville: Ville }) {
  const region = getRegion(ville.region);
  if (!region) return null;
  const outreMer = estOutreMer(region.slug);
  const secteurSource = sourceSecteurs(ville);
  const a = aVille(ville.nameFr);
  const brute = ville.copy ? ficheLocale(ville.slug) : undefined;
  const fiche = brute && !aEcarter(JSON.stringify(brute), ville.slug) ? brute : undefined;
  const enBref = ville.copy
    ? enBrefVille(ville, region, secteursDeLaVille(ville), secteurSource !== null)
    : [];
  const faq = [
    ...faqVille(ville, Boolean(fiche)),
    ...(brute ? brute.faqLocale.filter((f) => !aEcarter(`${f.q} ${f.a}`, ville.slug)) : []),
  ].map((f) => ({
    q: f.q,
    r: f.a,
  }));
  const cheminRegion = `/implantations/${region.slug}`;
  const liensVille = liensReference(ville);
  // Même règle que l'ancienne page : galerie et collaborateurs seulement sur une page de ville indexée.
  const indexee = Boolean(ville.copy) && isVilleIndexable(ville.slug);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Implantations", href: "/implantations" },
    { nom: region.nameFr, href: cheminRegion },
    { nom: ville.nameFr, href: `${cheminRegion}/${ville.slug}` },
  ];
  return (
    <CadrePage2027 cle="ville">
      <Feuille />
      <JsonLd graphe={jsonLdVille(ville, region)} />
      <div className="im-pg im-loc">
        <HerosLocal
          fil={<Fil items={fil} />}
          visuel={
            <>
              {hasVilleHeroImage(ville.slug) ? (
                <PhotoVille slug={ville.slug} nom={ville.nameFr} />
              ) : (
                <PlaqueDepartements codes={[codeDepartement(ville)]} />
              )}
              {indexee ? (
                <div className="im-galerie">
                  <LienImageVille villeSlug={ville.slug} villeNom={ville.nameFr} />
                </div>
              ) : null}
            </>
          }
        >
          <p className="im-chip">{`Implantations · ${region.nameFr} · ${ville.nameFr}`}</p>
          <Titre niveau={1} id="hero-heading" texte={avecAccent(h1Ville(ville), a)} />
          <p className="im-appui">{paragrapheHeroVille(ville)}</p>
          <p className="im-reperes">
            {fmtPopulation(ville.population, "fr")} habitants · {libelleDepartement(ville)} ·{" "}
            {region.nameFr}
          </p>
          <div className="im-actions">
            <BoutonAppel depuis={`ville-${ville.slug}-haut`.slice(0, 60)} micro />
          </div>
        </HerosLocal>

        <div className="im-alt">
          <Section etiquette="journee-titre">
            <Titre
              niveau={2}
              large
              id="journee-titre"
              texte={{ avant: "La Journée IA ", accent: a }}
            />
            <Moments moments={MOMENTS_VILLE} />
            <LienJourneeIa slug={ville.slug} rang={0} />
          </Section>

          {enBref.length > 0 ? (
            <Section etiquette="bref-titre">
              <div className="im-bref-g">
                <Titre
                  niveau={2}
                  large
                  id="bref-titre"
                  texte={{ avant: `La Journée IA ${a}, `, accent: "en bref" }}
                />
                <div>
                  <div data-en-bref className="im-bref">
                    {enBref.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                  {secteurSource ? (
                    <SourceChiffre source={secteurSource} className="p27-micro" />
                  ) : null}
                </div>
              </div>
            </Section>
          ) : null}

          {fiche ? (
            <Section>
              <div id="fiche-locale">
                <VilleFicheLocale fiche={fiche} accent />
              </div>
            </Section>
          ) : null}
        </div>

        <CarteLocale
          lieu={a}
          nom={ville.nameFr}
          geo={ville.geo}
          regionSlug={region.slug}
          genre="ville"
        />

        <div className="im-alt">
          <Section fond="encre" etiquette="prix-titre">
            <h2 id="prix-titre" className="im-sr">
              Le prix de la Journée IA {a}
            </h2>
            <BandeauPrix outreMer={outreMer} />
          </Section>

          <Section etiquette="prestations-titre">
            <Titre
              niveau={2}
              id="prestations-titre"
              texte={{ avant: "Nos ", accent: "prestations" }}
            />
            <p className="im-appui">
              La Journée IA pour commencer, puis la suite qui vous convient.
            </p>
            <ul className="im-prestations">
              {PRESTATIONS.map((p) => (
                <li key={p.id}>
                  <Link href={adresse(p.href)} prefetch={false}>
                    <strong>{p.fr}</strong>
                    <span>{p.descCourteFr}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {liensVille.length > 0 ? (
              <>
                <p className="im-appui">{`Nos pages détaillées ${a} :`}</p>
                <ul>
                  {liensVille.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={adresse(l.href)}
                        prefetch={false}
                        className="im-lien"
                        data-cta-tracking="ville_page_reference"
                      >
                        {l.ancre}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </Section>

          <Section etiquette="reperes-titre">
            <Titre
              niveau={2}
              large
              id="reperes-titre"
              texte={{ avant: `${ville.nameFr}, en `, accent: "repères" }}
            />
            <ul className="im-chiffres">
              <li>
                <strong>{fmtPopulation(ville.population, "fr")}</strong>
                <span>habitants</span>
              </li>
              <li>
                <strong>{libelleDepartement(ville)}</strong>
                <span>département</span>
              </li>
              <li>
                <strong>{ville.inseeCode}</strong>
                <span>code INSEE</span>
              </li>
            </ul>
            <SourceChiffre source={sourcePopulationVille(ville.inseeCode)} className="p27-micro" />
            <LienFleche href={cheminRegion}>{`Toute la région ${region.nameFr}`}</LienFleche>
          </Section>

          <VilleCommunesProches ville={ville} isFr accent />

          {ville.copy ? (
            <>
              <EncartEnVideo theme={THEME_GENERIQUE_VILLES} />
              <ArticlesVille slug={ville.slug} />
              <InfographiesDeLaPage chemin={`/fr${cheminRegion}/${ville.slug}`} locale="fr" />
            </>
          ) : null}
          {indexee ? (
            <CollaborateursProches regionSlug={region.slug} citySlug={ville.slug} />
          ) : null}

          <Section etiquette="faq-titre">
            <div className="im-faq-g">
              <Titre
                niveau={2}
                id="faq-titre"
                texte={{ avant: "Questions sur la Journée IA ", accent: a }}
              />
              <Faq id="faq-ville" questions={avecEspacesInsecables(faq)} jsonLd={false} />
            </div>
            <LienJourneeIa slug={ville.slug} rang={1} />
          </Section>

          {ville.copy ? <BlocAvis portee={porteeVille(ville.slug, ville.departement)} /> : null}
        </div>

        <AppelFinal
          titre={{
            avant: `Une journée dans vos locaux, ${a}\u00a0: `,
            accent: "parlons-en",
            apres: "\u00a0?",
          }}
          depuis={`ville-${ville.slug}-bas`.slice(0, 60)}
          titreId="appel-titre"
        />
        <SignaturePageLocale className="p27-micro im-signature" />
      </div>
    </CadrePage2027>
  );
}
