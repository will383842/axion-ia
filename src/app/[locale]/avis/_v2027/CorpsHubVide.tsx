import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { buildCollectionPageJsonLd } from "@/lib/seo";
import { AppelFinalAvis, Bouton, CadreAvis, HeroAvis, LienDiscret } from "./commun";
import { ETAPES, LIENS_HUB, REGLES } from "./contenu-2027";
import { ReglesAvis, VoirAussiFamille } from "./famille";
import { DESCRIPTION_HUB } from "./meta-2027";

/**
 * Hub /avis quand aucun avis n'est affiché (bouton général éteint ou moins de 3 avis publiés).
 * La page répond 200 (aucune 404 sur le site) : état vide soigné, aucun avis, aucune note,
 * aucun chiffre, aucun JSON-LD d'avis. Serveur seulement.
 */
export function CorpsHubVide2027() {
  return (
    <CadreAvis>
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: "/avis",
            name: "Avis clients Axion-IA.com",
            description: DESCRIPTION_HUB,
            speakable: { selectors: ["#av-h1", "[data-en-bref]"] },
          }),
        ]}
      />
      <HeroAvis
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Avis clients", href: "/avis" },
        ]}
        titre={{ avant: "Avis clients ", accent: "Axion-IA.com" }}
        intro="Les premiers retours de nos clients arrivent ici. Chaque avis est relu à la main avant publication, qu’il soit positif ou négatif."
        visuel="vide"
        introTel="Relus à la main, positifs comme négatifs."
      >
        <Bouton href="/fr/avis/deposer">Déposer un avis</Bouton>
        <LienDiscret href="/fr/avis/charte">Comment nous contrôlons les avis</LienDiscret>
      </HeroAvis>

      <Section fond="sable" etiquette="av-regles">
        <Titre
          niveau={2}
          texte={{ avant: "Ce que nous ", accent: "respectons", apres: " pour chaque avis" }}
          id="av-regles"
        />
        <ReglesAvis regles={REGLES} />
      </Section>

      <Section etiquette="av-etapes">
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

      <VoirAussiFamille liens={LIENS_HUB} />
      <AppelFinalAvis />
    </CadreAvis>
  );
}
