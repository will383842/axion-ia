/**
 * Page ville v2027 (`/fr/implantations/[region]/[ville]`) : composant SERVEUR, aucun JavaScript client. Source :
 * maquette maquette-implantations-ville.html (Rennes). Textes locaux = `journee-ia-locale` (testés sur toutes les
 * villes) ; aucune donnée sans source (INSEE) ; PAS de FAQPage (D7 : les questions restent visibles) ; aucune fausse
 * présence locale (« nous venons dans votre entreprise ») ; ville d'une région d'outre-mer : aucun prix ; ville
 * hors maillage (Grenoble) : jamais citée ailleurs, sa propre page reste telle quelle.
 */
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { PRESTATIONS } from "@/components/nav/v2027/nav-registre";
import { VilleCommunesProches } from "@/components/ville/VilleCommunesProches";
import { VilleFicheLocale } from "@/components/ville/VilleFicheLocale";
import { getRegion } from "@/content/regions";
import type { Ville } from "@/content/villes";
import { ficheLocale } from "@/content/villes/fiches-locales";
import { VILLES_HORS_MAILLAGE } from "@/content/villes/villes-indexees";
import { liensReference } from "@/content/villes/page-de-reference";
import {
  aVille,
  enBrefVille,
  estOutreMer,
  faqVille,
  h1Ville,
  libelleDepartement,
  paragrapheHeroVille,
  secteursLisibles,
} from "@/content/villes/journee-ia-locale";
import { fmtPopulation } from "@/lib/intl";
import { SignaturePageLocale } from "@/components/local/SignaturePageLocale";
import { SourceChiffre } from "@/components/local/SourceChiffre";
import { sourcePopulationVille, sourceSecteurs } from "@/content/sources-locales";

import { AppelFinal, BandeauPrix, Feuille, Fil, LienFleche, Moments, adresse } from "./commun";
import { MOMENTS_VILLE } from "./contenu-2027";
import { jsonLdVille } from "./jsonld-2027";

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
    ...faqVille(ville),
    ...(brute ? brute.faqLocale.filter((f) => !aEcarter(`${f.q} ${f.a}`, ville.slug)) : []),
  ].map((f) => ({
    q: f.q,
    r: f.a,
  }));
  const cheminRegion = `/implantations/${region.slug}`;
  const liensVille = liensReference(ville);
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
      <div className="im-pg">
        <Section fond="peche" etiquette="hero-heading">
          <Fil items={fil} />
          <p className="im-chip">{`Implantations · ${region.nameFr} · ${ville.nameFr}`}</p>
          <Titre niveau={1} id="hero-heading" texte={h1Ville(ville)} />
          <p className="im-appui">{paragrapheHeroVille(ville)}</p>
          <p className="im-reperes">
            {fmtPopulation(ville.population, "fr")} habitants · {libelleDepartement(ville)} ·{" "}
            {region.nameFr}
          </p>
          <div className="im-actions">
            <BoutonAppel depuis={`ville-${ville.slug}-haut`.slice(0, 60)} micro />
          </div>
        </Section>

        <Section etiquette="journee-titre">
          <Titre niveau={2} id="journee-titre" texte={`La Journée IA ${a}`} />
          <Moments moments={MOMENTS_VILLE} />
          <LienFleche href="/journee-ia">Voir le déroulé complet de la Journée IA</LienFleche>
        </Section>

        {enBref.length > 0 ? (
          <Section fond="sable" etiquette="bref-titre">
            <h2 id="bref-titre" className="im-h2">
              {`La Journée IA ${a}, en bref`}
            </h2>
            <div data-en-bref className="im-bref">
              {enBref.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            {secteurSource ? <SourceChiffre source={secteurSource} className="p27-micro" /> : null}
          </Section>
        ) : null}

        {fiche ? (
          <Section etiquette="fiche-locale">
            <div id="fiche-locale">
              <VilleFicheLocale fiche={fiche} />
            </div>
          </Section>
        ) : null}

        <Section etiquette="prix-titre">
          <h2 id="prix-titre" className="im-sr">
            Le prix de la Journée IA {a}
          </h2>
          <BandeauPrix outreMer={outreMer} />
        </Section>

        <Section fond="sable" etiquette="prestations-titre">
          <Titre niveau={2} id="prestations-titre" texte="Nos prestations" />
          <p className="im-appui">La Journée IA pour commencer, puis la suite qui vous convient.</p>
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
          <h2 id="reperes-titre" className="im-h2">
            {ville.nameFr}, en repères
          </h2>
          <ul className="im-chiffres">
            <li>
              <strong>{fmtPopulation(ville.population, "fr")}</strong>
              <span>habitants</span>
            </li>
            <li>
              <strong>{libelleDepartement(ville)}</strong>
              <span>département</span>
            </li>
          </ul>
          <SourceChiffre source={sourcePopulationVille(ville.inseeCode)} className="p27-micro" />
          <LienFleche href={cheminRegion}>{`Toute la région ${region.nameFr}`}</LienFleche>
        </Section>

        <VilleCommunesProches ville={ville} isFr />

        <Section fond="sable" etiquette="faq-titre">
          <Titre niveau={2} id="faq-titre" texte={`Questions sur la Journée IA ${a}`} />
          <Faq id="faq-ville" questions={faq} jsonLd={false} />
        </Section>

        <Section fond="mocha" etiquette="appel-titre" appelFinal>
          <AppelFinal
            titre={`Une journée chez vous, ${a}\u00a0: parlons-en\u00a0?`}
            depuis={`ville-${ville.slug}-bas`.slice(0, 60)}
            titreId="appel-titre"
          />
        </Section>
        <SignaturePageLocale className="p27-micro im-signature" />
      </div>
    </CadrePage2027>
  );
}
