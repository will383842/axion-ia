/**
 * Une page thématique de la FAQ v2027 : TOUTES les questions du thème, avec leur réponse abrégée visible (maquette
 * 24-faq ; `FAQPage` identique au texte visible) et un lien vers la fiche. Composant SERVEUR, aucun JavaScript client.
 * Dérogation N13 (4 à 26 questions par page thème) : voir la description de la PR.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { BarreAppel } from "./BarreAppel";
import { AppelFinal, Feuille, Fleche, LienFleche, adresse } from "./commun";
import { DATE_MAJ_ISO, DATE_MAJ_LISIBLE, TEINTE_THEME } from "./contenu-2027";
import { THEMES, questionsDuTheme, resumeReponse, themeParSlug } from "./donnees-2027";
import { ICONE_THEME, Pic } from "./icones";
import { jsonLdThematique } from "./jsonld-2027";

/** Page d'offre liée à chaque thème (lien « Voir … » du héros, maquette 24-faq). */
const OFFRE_THEME: Record<string, { href: string; nom: string }> = {
  interventions: { href: "/formations", nom: "Voir les Formations IA" },
  implementation: { href: "/implementation", nom: "Voir la Mise en place de l’IA" },
  audit: { href: "/audit", nom: "Voir l’Audit IA" },
  pricing: { href: "/tarifs", nom: "Voir les tarifs" },
  // Offre « sites web avec IA » retirée (22/12/2026) : le thème mène à la mise en place.
  "sites-web": { href: "/implementation", nom: "Voir la Mise en place de l’IA" },
  "un-a-un": { href: "/un-a-un", nom: "Voir le Coaching IA" },
  general: { href: "/journee-ia", nom: "Voir la Journée IA" },
  process: { href: "/journee-ia", nom: "Voir la Journée IA" },
};

export function CorpsThematique2027({ slug }: { slug: string }) {
  const theme = themeParSlug(slug);
  if (!theme) return null;
  const questions = questionsDuTheme(slug);
  const autres = THEMES.filter((t) => t.slug !== slug);
  const icone = ICONE_THEME[slug] ?? "help";
  const offre = OFFRE_THEME[slug];

  return (
    <CadrePage2027 cle="faq-thematique">
      <Feuille />
      <JsonLd graphe={jsonLdThematique(slug)} />

      <section className="fq-hero fq-hero--brique fq-hero--them" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "FAQ", href: "/faq" },
              { nom: theme.label, href: `/faq/par-thematique/${slug}` },
            ]}
          />
          <div className="fq-hero-in fq-hero-in--deco">
            <div className="fq-hero-t">
              <Titre niveau={1} texte={theme.h1} id="hero-heading" />
              <div className="fq-carte-bref">
                <b>En bref</b>
                <p className="fq-bref" data-en-bref>
                  {theme.bref}
                </p>
              </div>
              <div className="fq-actions-h">
                <Link className="fq-voir-btn" href={adresse("/faq")} prefetch={false}>
                  Toutes les questions
                  <Fleche />
                </Link>
                {offre ? <LienFleche href={offre.href}>{offre.nom}</LienFleche> : null}
              </div>
              <p className="fq-maj">
                Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
              </p>
            </div>
            <div className="fq-pile" aria-hidden="true">
              <div className="fq-pile-v">
                <Pic nom={icone} />
                <b>{questions.length}</b>
                <span>questions</span>
              </div>
              {questions.slice(0, 3).map((q) => (
                <p key={q.id}>{q.q}</p>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Section fond="sable" id="questions" etiquette="titre-questions">
        <Titre
          niveau={2}
          texte={{ avant: "Les réponses, ", accent: "une par une" }}
          id="titre-questions"
          large
        />
        <div className="fq-th2">
          <nav className="fq-som" aria-labelledby="titre-som">
            <h2 id="titre-som">Sommaire</h2>
            <ol>
              {questions.map((q) => (
                <li key={q.id}>
                  <a href={`#q-${q.id}`}>{q.q}</a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="fq-qr">
            {questions.map((q) => (
              <details key={q.id} name="faq-theme" id={`q-${q.id}`}>
                <summary data-faq-q>
                  <span className="fq-qi" aria-hidden="true">
                    <Pic nom={icone} />
                  </span>
                  <span>{q.q}</span>
                </summary>
                <div className="fq-rep" data-faq-a>
                  <p>{resumeReponse(q)}</p>
                  <LienFleche href={`/faq/${q.id}`} etiquette={`Lire la réponse : ${q.q}`}>
                    Lire la réponse
                  </LienFleche>
                </div>
              </details>
            ))}
          </div>
        </div>
      </Section>

      <Section id="autres" etiquette="titre-autres">
        <Titre niveau={2} texte={{ avant: "Les autres ", accent: "sujets" }} id="titre-autres" />
        <p className="fq-faites">{autres.length} autres sujets, faites défiler</p>
        <ul className="fq-autres">
          {autres.map((t) => (
            <li key={t.slug}>
              <Link
                href={adresse(`/faq/par-thematique/${t.slug}`)}
                prefetch={false}
                className={`fq-t-${TEINTE_THEME[t.slug] ?? "sable"}`}
              >
                <span className="fq-qi" aria-hidden="true">
                  <Pic nom={ICONE_THEME[t.slug] ?? "help"} />
                </span>
                {t.label} <em>{questionsDuTheme(t.slug).length}</em>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <AppelFinal depuis={`faq-${slug}-fin`} />
      <BarreAppel depuis="faq-pouce" />
    </CadrePage2027>
  );
}
