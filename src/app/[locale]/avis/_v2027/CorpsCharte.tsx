import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { buildWebPageJsonLd } from "@/lib/seo";
import { AppelFinalAvis, Bouton, CadreAvis, HeroAvis, VoirAussi } from "./commun";
import { REGLES } from "./contenu-2027";
import { ReglesAvis } from "./famille";
import { RUBRIQUES } from "@/lib/reviews/charte-rubriques";
import { DESCRIPTION_CHARTE, TITRE_CHARTE } from "./meta-2027";

const ancre = (i: number) => `rubrique-${i + 1}`;

/**
 * Charte des avis v2027 : page STATIQUE (aucune lecture de la base), toujours en ligne. Les dix rubriques sont
 * reprises MOT POUR MOT (`src/lib/reviews/charte-rubriques.ts`, source unique avec la page actuelle). Repliées au téléphone,
 * toutes ouvertes à l'ordinateur (CSS) ; leur texte est dans le HTML dans tous les cas.
 */
export function CorpsCharte2027() {
  return (
    <CadreAvis>
      <JsonLd
        graphe={[
          buildWebPageJsonLd({
            locale: "fr",
            path: "/avis/charte",
            name: TITRE_CHARTE,
            description: DESCRIPTION_CHARTE,
            speakable: { selectors: ["#av-h1", "[data-en-bref]"] },
          }),
        ]}
      />
      <HeroAvis
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Avis clients", href: "/avis" },
          { nom: "Comment nous contrôlons les avis", href: "/avis/charte" },
        ]}
        titre={{ avant: "Comment nous ", accent: "contrôlons", apres: " les avis" }}
        intro="Nos règles, en clair : qui peut déposer un avis, comment il est relu, ce qui est publié et pendant combien de temps. Une note basse n’est jamais une raison de refuser un avis."
        visuel="charte"
        introTel="Nos règles, en clair."
      >
        <Bouton href="/fr/avis/deposer">Déposer un avis</Bouton>
      </HeroAvis>

      <Section fond="sable" etiquette="av-resume">
        <Titre
          niveau={2}
          texte={{ avant: "L’essentiel en ", accent: "quatre règles" }}
          id="av-resume"
        />
        <ReglesAvis regles={REGLES} />
      </Section>

      <Section etiquette="av-rubriques">
        <Titre niveau={2} texte={{ avant: "Les ", accent: "dix rubriques" }} id="av-rubriques" />
        <div className="av-charte">
          <nav className="av-sommaire av-tel-non" aria-label="Sommaire de la charte">
            <ol>
              {RUBRIQUES.map((r, i) => (
                <li key={r.titre}>
                  <a href={`#${ancre(i)}`}>{r.titre}</a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="av-rubriques">
            {RUBRIQUES.map((r, i) => (
              <details key={r.titre} className="av-rub" id={ancre(i)}>
                <summary>
                  <h3>{r.titre}</h3>
                </summary>
                {r.corps.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </details>
            ))}
          </div>
        </div>
      </Section>

      <VoirAussi
        liens={[
          { href: "/fr/avis/deposer", nom: "Déposer un avis" },
          { href: "/fr/contact", nom: "Contact" },
          { href: "/fr/journee-ia", nom: "La Journée IA" },
        ]}
      />
      <AppelFinalAvis />
    </CadreAvis>
  );
}
