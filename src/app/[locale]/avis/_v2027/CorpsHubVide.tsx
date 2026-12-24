import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { AppelFinalAvis, Bouton, CadreAvis, HeroAvis, LienDiscret, VoirAussi } from "./commun";
import { ETAPES, REGLES } from "./contenu-2027";

/**
 * Hub /avis quand aucun avis n'est affiché (bouton général éteint ou moins de 3 avis publiés).
 * La page répond 200 (aucune 404 sur le site) : état vide soigné, aucun avis, aucune note,
 * aucun chiffre, aucun JSON-LD d'avis. Serveur seulement.
 */
export function CorpsHubVide2027() {
  return (
    <CadreAvis>
      <HeroAvis
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Avis clients", href: "/avis" },
        ]}
        titre={{ avant: "Avis clients ", accent: "Axion-IA.com" }}
        intro="Les premiers retours de nos clients arrivent ici, relus à la main avant publication, positifs comme négatifs."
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
        <ul className="av-tuiles">
          {REGLES.map((r) => (
            <li key={r.t}>
              <b>{r.t}</b>
              <span>{r.d}</span>
            </li>
          ))}
        </ul>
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

      <VoirAussi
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
