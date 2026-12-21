/**
 * Vue d'ensemble de la FAQ par sujet v2027 (`/fr/faq/par-thematique`) : composant SERVEUR, aucun JavaScript client.
 * Mêmes sujets et mêmes comptes que le hub ; aucune réponse affichée, donc aucun `FAQPage` (règle du 16/12).
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  SITE_URL,
  buildCollectionPageJsonLd,
  buildPageImageGraphJsonLd,
  buildPrimaryImageOfPage,
} from "@/lib/seo";

import { AppelFinal, Feuille, Fleche, LienFleche, adresse } from "./commun";
import {
  CHEMIN_FAQ,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  TEINTE_THEME,
  THEMATIQUES,
} from "./contenu-2027";
import { THEMES, QUESTIONS, questionsDuTheme } from "./donnees-2027";
import { ICONE_THEME, Pic } from "./icones";

const CHEMIN = `${CHEMIN_FAQ}/par-thematique`;

export function jsonLdThematiques() {
  const primaryImageOfPage = buildPrimaryImageOfPage(CHEMIN);
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: CHEMIN,
      name: "La FAQ de l’IA en entreprise, par sujet",
      description: THEMATIQUES.descriptionMeta,
      dateModified: DATE_MAJ_ISO,
      breadcrumb: { "@id": `${SITE_URL}/fr${CHEMIN}#breadcrumb` },
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
      extra: {
        about: { "@id": `${SITE_URL}/#organization` },
        ...(primaryImageOfPage ? { primaryImageOfPage } : {}),
      },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: THEMES.map((t, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: t.label,
          url: `${SITE_URL}/fr${CHEMIN}/${t.slug}`,
        })),
      },
    }),
    buildPageImageGraphJsonLd({ locale: "fr", path: CHEMIN }),
  ];
}

export function CorpsThematiques2027() {
  return (
    <CadrePage2027 cle="faq-thematique">
      <Feuille />
      <JsonLd graphe={jsonLdThematiques()} />

      <section className="fq-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "FAQ", href: "/faq" },
              { nom: "Par sujet", href: "/faq/par-thematique" },
            ]}
          />
          <div className="fq-hero-in">
            <div className="fq-hero-t">
              <Titre niveau={1} texte={THEMATIQUES.h1} id="hero-heading" />
              <div className="fq-carte-bref">
                <b>En bref</b>
                <p className="fq-bref" data-en-bref>
                  {THEMATIQUES.enBref}
                </p>
              </div>
              <p className="fq-pastille">
                <b>{QUESTIONS.length}</b> réponses, <b>{THEMES.length}</b> sujets
              </p>
              <div className="fq-actions-h">
                <Link className="fq-voir-btn" href={adresse("/faq")} prefetch={false}>
                  Toutes les questions
                  <Fleche />
                </Link>
                <LienFleche href="/contact">Poser une question</LienFleche>
              </div>
              <p className="fq-rss">
                <a className="fq-lien" href="/fr/faq/feed.xml">
                  <Pic nom="rss" className="fq-fl" />
                  Suivre les nouvelles réponses (RSS)
                </a>
              </p>
              <p className="fq-maj">
                Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
              </p>
            </div>
          </div>
        </div>
      </section>

      <Section fond="sable" id="sujets" etiquette="titre-sujets">
        <Titre niveau={2} texte={THEMATIQUES.sujets} id="titre-sujets" />
        <ul className="fq-tuiles">
          {THEMES.map((t) => {
            const n = questionsDuTheme(t.slug).length;
            return (
              <li key={t.slug} className={t.slug === "general" ? "fq-large" : undefined}>
                <Link
                  href={adresse(`${CHEMIN}/${t.slug}`)}
                  prefetch={false}
                  className={`fq-t-${TEINTE_THEME[t.slug] ?? "sable"}`}
                >
                  <span className="fq-n" aria-hidden="true">
                    {n}
                  </span>
                  <span className="fq-ic">
                    <Pic nom={ICONE_THEME[t.slug] ?? "help"} />
                  </span>
                  <b>{t.label}</b>
                  <small>
                    <span>{n} questions</span>
                    <Fleche />
                  </small>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <AppelFinal depuis="faq-sujets" />
    </CadrePage2027>
  );
}
