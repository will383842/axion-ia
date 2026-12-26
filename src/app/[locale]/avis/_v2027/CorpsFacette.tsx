import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { buildCollectionPageJsonLd } from "@/lib/seo";
import { datePublicationAffichee } from "@/lib/reviews/dates";
import { reviewAuthorName } from "@/lib/reviews/display";
import type { PublicReview } from "@/server/reviews/queries";
import {
  AppelFinalFamille,
  EtoilesAvis,
  FeuilleFamilleAvis,
  GrilleAvisFamille,
  Guillemet,
  LIENS_AVIS,
  ReglesAvis,
  VoirAussiFamille,
} from "./famille";
import { SCENES_FACETTE, type GenreFacette } from "./visuels-facette";

/**
 * Facette (prestation, ville, secteur, département) v2027. Idée visuelle : le lieu ou l'objet de la facette (une rue
 * d'entreprises, un fond de plan, une devanture, un dossier de prestation) sur lequel est posé le DERNIER avis publié,
 * penché, avec le nombre d'avis en pastille. Chronologique, aucune note moyenne (jamais de note inventée sous le
 * seuil). Le seuil de 3 avis est vérifié par la page avant d'arriver ici. Feuilles : `avis-famille.css`, `avis-facette.css`.
 */
export function CorpsFacette2027({
  genre = "ville",
  repere,
  etiquette,
  titre,
  intro,
  nom,
  chemin,
  avis,
  total,
}: {
  /** Genre de facette : choisit la scène du premier écran. */
  genre?: GenreFacette;
  /** Mot court posé sur la scène (numéro du département, nom du secteur ou de la prestation). */
  repere?: string;
  etiquette: string;
  titre: { avant: string; accent: string };
  intro: string;
  /** Libellé du dernier maillon du fil d'Ariane. */
  nom: string;
  /** Chemin sans locale (ex. `/avis/ville/lyon`). */
  chemin: string;
  avis: ReadonlyArray<PublicReview>;
  total: number;
}) {
  const dernier = avis[0];
  const mot = total > 1 ? "avis publiés" : "avis publié";
  return (
    <CadrePage2027 cle="avis-facette">
      <FeuilleFamilleAvis />
      <FeuillePage2027 cle="avis-facette" />
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: chemin,
            name: `${titre.avant}${titre.accent}`,
            description: intro,
            speakable: { selectors: ["#av-h1", "[data-en-bref]"] },
            ...(avis[0] ? { dateModified: datePublicationAffichee(avis[0]).toISOString() } : {}),
          }),
        ]}
      />
      <section className={`avm-hero avq-hero avq-hero--${genre}`} aria-labelledby="av-h1">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Avis clients", href: "/avis" },
              { nom, href: chemin },
            ]}
          />
          <div className="avm-hero-g">
            <div className="avm-hero-t">
              <p className="avm-chip">{etiquette}</p>
              <Titre niveau={1} texte={titre} id="av-h1" />
              <p className="avm-appui" data-en-bref>
                <span className="avm-pc">{intro}</span>{" "}
                <span className="avm-tel">
                  {total} {mot}, relus un à un avant publication.
                </span>
              </p>
              <div className="avm-actions">
                <BoutonAppel depuis="avis-facette" />
                <a className="avm-lien" href="#av-liste">
                  Lire les avis
                </a>
              </div>
            </div>
            <figure className="avq-scene" aria-hidden="true">
              {SCENES_FACETTE[genre]}
              {repere ? <span className="avq-repere">{repere}</span> : null}
              <span className="avq-compte">
                <b>{total}</b>
                {mot}
              </span>
              {dernier ? (
                <span className="avq-extrait">
                  <Guillemet />
                  <EtoilesAvis note={dernier.rating} taille={18} />
                  <span className="avq-extrait-x">{dernier.title ?? dernier.comment}</span>
                  <span className="avq-extrait-q">{reviewAuthorName(dernier)}</span>
                </span>
              ) : null}
            </figure>
          </div>
        </div>
      </section>

      <Section id="av-liste" etiquette="av-liste-t">
        <div className="avq-tete">
          <Titre niveau={2} texte={{ avant: "Les ", accent: "avis clients" }} id="av-liste-t" />
          <p className="avq-ordre">
            <b>{total}</b> {mot}, du plus récent au plus ancien
          </p>
        </div>
        <GrilleAvisFamille avis={avis} une />
      </Section>

      <Section fond="peche" etiquette="av-regles-t">
        <div className="avq-regles">
          <Titre
            niveau={2}
            texte={{ avant: "Des avis ", accent: "contrôlés", apres: ", jamais triés par note" }}
            id="av-regles-t"
          />
          <ReglesAvis />
        </div>
      </Section>

      <VoirAussiFamille liens={LIENS_AVIS} />
      <AppelFinalFamille />
    </CadrePage2027>
  );
}
