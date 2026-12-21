import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { buildCollectionPageJsonLd } from "@/lib/seo";
import type { PublicReview } from "@/server/reviews/queries";
import {
  AppelFinalAvis,
  Bouton,
  CadreAvis,
  GrilleAvis,
  HeroAvis,
  LienDiscret,
  VoirAussi,
} from "./commun";

/**
 * Facette (prestation, ville, secteur, département) v2027 : même corps pour les quatre. Chronologique, aucune note
 * moyenne (jamais de note inventée sous le seuil). Le seuil de 3 avis est vérifié par la page avant d'arriver ici.
 */
export function CorpsFacette2027({
  etiquette,
  titre,
  intro,
  introTel,
  nom,
  chemin,
  avis,
  total,
}: {
  etiquette: string;
  titre: { avant: string; accent: string };
  intro: string;
  introTel: string;
  /** Libellé du dernier maillon du fil d'Ariane. */
  nom: string;
  /** Chemin sans locale (ex. `/avis/ville/lyon`). */
  chemin: string;
  avis: ReadonlyArray<PublicReview>;
  total: number;
}) {
  return (
    <CadreAvis>
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: chemin,
            name: `${titre.avant}${titre.accent}`,
            description: intro,
          }),
        ]}
      />
      <HeroAvis
        etiquette={etiquette}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Avis clients", href: "/avis" },
          { nom, href: chemin },
        ]}
        titre={titre}
        intro={intro}
        introTel={introTel}
        chiffres={[{ n: String(total), t: total > 1 ? "avis publiés" : "avis publié" }]}
      >
        <Bouton href="/fr/avis/deposer">Déposer un avis</Bouton>
        <LienDiscret href="/fr/avis">Tous les avis</LienDiscret>
      </HeroAvis>
      <Section etiquette="av-liste">
        <Titre niveau={2} texte={{ avant: "Les ", accent: "avis clients" }} id="av-liste" />
        <GrilleAvis avis={avis} />
        <p className="av-compte">
          <LienDiscret href="/fr/avis/charte">Comment nous contrôlons les avis</LienDiscret>
        </p>
      </Section>
      <VoirAussi
        liens={[
          { href: "/fr/avis", nom: "Tous les avis clients" },
          { href: "/fr/avis/charte", nom: "Comment nous contrôlons les avis" },
          { href: "/fr/avis/deposer", nom: "Déposer un avis" },
        ]}
      />
      <AppelFinalAvis />
    </CadreAvis>
  );
}
