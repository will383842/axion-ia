/**
 * `/implementation/par-fonction` v2027. Idée visuelle propre à la page : LE PLAN DE L'ENTREPRISE. Le héros est un plan
 * d'étage vu de dessus, une pièce par fonction ; la liste reprend ce plan en grand, huit pièces de tailles inégales,
 * chacune un lien. Serveur seulement. Feuille : `implementation-par-fonction.css`.
 */
import Link from "next/link";

import { AffichesDeLaPage } from "@/components/affiches/AffichesDeLaPage";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { CHEMIN_FONCTION, CHEMIN_HUB, FONCTIONS, HUB } from "../../_v2027/contenu-2027";
import {
  CHEMIN_TECHNO,
  FAQ_FONCTION,
  H2_FAQ_FONCTION,
  INDEX_FONCTIONS,
} from "../../_v2027/contenu-briques-2027";
import { grapheIndex } from "../../_v2027/jsonld-briques-2027";
import { Picto } from "../../_v2027/pictos";
import { EnBref, FaqImp, FeuillesImp, FinImp, HeroImp } from "../../_v2027/famille/kit";

const m = INDEX_FONCTIONS;

/** Plan d'étage : huit pièces, une par fonction (décoratif, les liens sont dans la liste). */
function Plan() {
  return (
    <div className="pf-plan" aria-hidden="true">
      <span className="pf-soleil" />
      <div className="pf-murs">
        {FONCTIONS.map((f, i) => (
          <span key={f.slug} className={`pf-piece pf-p${i + 1} pf-${f.teinte}`}>
            <Picto nom={f.icone} />
            <b>{f.tuiles.length}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

export function CorpsParFonction2027() {
  return (
    <CadrePage2027 cle="mise-en-place-index">
      <FeuillesImp page="par-fonction" />
      <JsonLd graphe={grapheIndex("fonction")} />
      <HeroImp
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: HUB.nomFil, href: CHEMIN_HUB },
          { nom: m.nomFil, href: CHEMIN_FONCTION },
        ]}
        titre={m.h1}
        appui={m.appui}
        depuis="mise-en-place-fonction-hero"
        visuel={<Plan />}
      />
      <EnBref texte={m.enBref} />

      <Section id="fonctions" etiquette="t-fn">
        <Titre niveau={2} large id="t-fn" texte={m.h2Liste} />
        <div className="pf-etage">
          {FONCTIONS.map((f, i) => (
            <Link
              key={f.slug}
              className={`pf-salle pf-s${i + 1} pf-${f.teinte}`}
              href={`/fr${CHEMIN_FONCTION}/${f.slug}`}
              prefetch={false}
              aria-label={`${f.nom}, ${f.tuiles.length} tâches`}
            >
              <span className="pf-pic">
                <Picto nom={f.icone} />
              </span>
              <span className="pf-nb">
                <b>{f.tuiles.length}</b> tâches
              </span>
              <span className="pf-nom">{f.nom}</span>
              <span className="pf-acc">{f.carte}</span>
              <span className="pf-coches">
                {f.coches.map((c) => (
                  <i key={c}>{c}</i>
                ))}
              </span>
              <span className="pf-porte">
                <Picto nom="i-arrow" />
              </span>
            </Link>
          ))}
        </div>
      </Section>

      <AffichesDeLaPage chemin="/implementation/par-fonction" />

      <FaqImp id="faq-par-fonction" titre={H2_FAQ_FONCTION} questions={FAQ_FONCTION} />

      <FinImp
        titre={m.fin}
        depuis="mise-en-place-fonction-fin"
        liens={[
          { href: `/fr${CHEMIN_HUB}`, libelle: HUB.nomFil },
          { href: `/fr${CHEMIN_TECHNO}`, libelle: "Par technologie" },
        ]}
      />
    </CadrePage2027>
  );
}
