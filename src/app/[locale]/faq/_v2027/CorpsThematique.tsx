/**
 * Une page thématique de la FAQ v2027 : TOUTES les questions du thème, avec leurs réponses complètes visibles
 * (donc `FAQPage` identique au texte). Composant SERVEUR, aucun JavaScript client.
 * Dérogation N13 (4 à 26 questions par page thème) : voir la description de la PR.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { AppelFinal, Feuille, LienFleche, adresse } from "./commun";
import { TEINTE_THEME } from "./contenu-2027";
import { THEMES, questionsDuTheme, themeParSlug } from "./donnees-2027";
import { jsonLdThematique } from "./jsonld-2027";

export function CorpsThematique2027({ slug }: { slug: string }) {
  const theme = themeParSlug(slug);
  if (!theme) return null;
  const questions = questionsDuTheme(slug);
  const autres = THEMES.filter((t) => t.slug !== slug);

  return (
    <CadrePage2027 cle="faq-thematique">
      <Feuille />
      <JsonLd graphe={jsonLdThematique(slug)} />

      <section className="fq-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "FAQ", href: "/faq" },
              { nom: theme.label, href: `/faq/par-thematique/${slug}` },
            ]}
          />
          <div className="fq-hero-t">
            <Titre niveau={1} texte={theme.h1} id="hero-heading" />
            <p className="fq-bref" data-en-bref>
              {theme.bref}
            </p>
          </div>
        </div>
      </section>

      <Section id="questions" etiquette="titre-questions">
        <Titre
          niveau={2}
          texte={{ avant: `${questions.length} questions, `, accent: "toutes les réponses" }}
          id="titre-questions"
          large
        />
        <div className="fq-qr">
          {questions.map((q, i) => (
            <details key={q.id} name="faq-theme" id={`q-${q.id}`} open={i === 0 || undefined}>
              <summary data-faq-q>{q.q}</summary>
              <div className="fq-rep" data-faq-a>
                {q.reponse.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                <LienFleche href={`/faq/${q.id}`} etiquette={`Fiche détaillée : ${q.q}`}>
                  Fiche détaillée
                </LienFleche>
              </div>
            </details>
          ))}
        </div>
      </Section>

      <Section fond="sable" id="autres" etiquette="titre-autres">
        <Titre niveau={2} texte={{ avant: "Les autres ", accent: "sujets" }} id="titre-autres" />
        <ul className="fq-autres">
          {autres.map((t) => (
            <li key={t.slug}>
              <Link
                href={adresse(`/faq/par-thematique/${t.slug}`)}
                prefetch={false}
                className={`fq-t-${TEINTE_THEME[t.slug] ?? "sable"}`}
              >
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
        <p>
          <LienFleche href="/faq">Toutes les questions</LienFleche>
        </p>
      </Section>

      <AppelFinal
        depuis={`faq-${slug}-fin`}
        titre={{ avant: "Votre question n’est pas ", accent: "là", apres: " ?" }}
        appui="Posez-la-nous directement."
      />
    </CadrePage2027>
  );
}
