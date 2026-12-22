/**
 * `/implementation/par-techno` v2027. Idée visuelle propre à la page : LE MUR DE BRIQUES. Le héros est un mur de neuf
 * briques posées en quinconce, la dernière en train d'être posée ; la liste est le même mur en grand, chaque brique
 * est un lien. Serveur seulement. Feuille : `implementation-par-techno.css`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { BRIQUES, CHEMIN_FONCTION, CHEMIN_HUB, HUB } from "../../_v2027/contenu-2027";
import { CHEMIN_TECHNO, FAQ_TECHNO, INDEX_TECHNO } from "../../_v2027/contenu-briques-2027";
import { grapheIndex } from "../../_v2027/jsonld-briques-2027";
import { Picto } from "../../_v2027/pictos";
import { EnBref, FaqImp, FeuillesImp, FinImp, HeroImp, Raccord } from "../../_v2027/famille/kit";

const m = INDEX_TECHNO;

/** Mur de neuf briques en quinconce (décoratif, les liens sont dans la liste). */
function Mur() {
  return (
    <div className="pt-mur" aria-hidden="true">
      {BRIQUES.map((b, i) => (
        <span key={b.slug} className={`pt-b pt-b${i + 1}`}>
          <Picto nom={b.icone} />
        </span>
      ))}
      <span className="pt-sol" />
    </div>
  );
}

export function CorpsParTechno2027() {
  return (
    <CadrePage2027 cle="mise-en-place-index">
      <FeuillesImp page="par-techno" />
      <JsonLd graphe={grapheIndex("techno")} />
      <HeroImp
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: HUB.nomFil, href: CHEMIN_HUB },
          { nom: m.nomFil, href: CHEMIN_TECHNO },
        ]}
        titre={m.h1}
        appui={m.appui}
        depuis="mise-en-place-techno-hero"
        visuel={<Mur />}
        sens="visuel-gauche"
      />
      <EnBref texte={m.enBref} />

      <Raccord de="ivoire" vers="mocha" forme="arche" />
      <Section id="briques" etiquette="t-br" fond="mocha">
        <Titre niveau={2} large id="t-br" texte={m.h2Liste} />
        <nav className="pt-grand" aria-label="Les neuf briques de mise en place">
          {BRIQUES.map((b, i) => (
            <Link
              key={b.slug}
              className={`pt-brique pt-g${i + 1}`}
              href={`/fr${CHEMIN_HUB}/${b.slug}`}
              prefetch={false}
              aria-label={b.nom}
            >
              <span className="pt-pic">
                <Picto nom={b.icone} />
              </span>
              <span className="pt-nom">{b.nom}</span>
              <span className="pt-mv" aria-hidden="true">
                <span>
                  <Picto nom={b.de[0]} />
                  {b.de[1]}
                </span>
                <span className="pt-fl">
                  <Picto nom="i-arrow" />
                </span>
                <span>
                  <Picto nom={b.vers[0]} />
                  {b.vers[1]}
                </span>
              </span>
              <span className="pt-sr">{b.apercu}</span>
            </Link>
          ))}
        </nav>
      </Section>
      <Raccord de="mocha" vers="ivoire" forme="vague" />

      <FaqImp
        id="faq-par-techno"
        titre={{ avant: "Réponses ", accent: "directes", apres: "" }}
        questions={FAQ_TECHNO}
      />

      <FinImp
        titre={m.fin}
        depuis="mise-en-place-techno-fin"
        liens={[
          { href: `/fr${CHEMIN_HUB}`, libelle: HUB.nomFil },
          { href: `/fr${CHEMIN_FONCTION}`, libelle: "Par fonction" },
        ]}
      />
    </CadrePage2027>
  );
}
