import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { AppelFinal2027, Bref2027, Feuille2027, Heros2027, dateLisible } from "./commun";
import {
  BREF_HUB_2027,
  FAQ_HUB_2027,
  FICHES_2027,
  MAJ_COMPARATIFS_2027,
  REGLES_2027,
  SLUGS_2027,
  insecable,
  titreFiche,
} from "./contenu-2027";
import { jsonLdHub2027 } from "./jsonld-2027";
import { PICTOS_VERSUS, Picto, VisuelTroisVoies } from "./visuels/Visuels";

/** Hub des comparatifs v2027 : corps serveur, aucun JavaScript client. Trois cartes, règle du jeu, FAQ. */
export function CorpsComparatifs2027() {
  return (
    <CadrePage2027 cle="comparatifs">
      <Feuille2027 />
      <JsonLd graphe={jsonLdHub2027()} />
      <Heros2027
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Comparatifs IA", href: "/comparaisons" },
        ]}
        pastille={["Critères publiés", "· sources citées", "· intérêt déclaré"]}
        titre={{
          avant: "Comparatifs IA\u00a0: ",
          accent: "que choisir",
          apres: " pour votre entreprise\u00a0?",
        }}
        appui="Logiciel, prestataire ou équipe interne : les critères et les limites."
        actions={
          <a className="p27-btn" href="#liste">
            Voir les comparatifs
          </a>
        }
        maj={
          <>
            Mis à jour le{" "}
            <time dateTime={MAJ_COMPARATIFS_2027}>{dateLisible(MAJ_COMPARATIFS_2027)}</time>
          </>
        }
        visuel={<VisuelTroisVoies />}
      />
      <Bref2027 texte={BREF_HUB_2027} />

      <Section fond="sable" id="regle" etiquette="t-regle">
        <Titre niveau={2} texte={{ avant: "Notre règle du ", accent: "jeu" }} id="t-regle" />
        <ul className="cx-regles">
          {REGLES_2027.map((r) => (
            <li key={r.titre} className="cx-regle">
              <span className={`cx-pic ${r.pic}`}>
                <Picto nom={r.pic === "t" ? "source" : r.pic === "j" ? "calendrier" : "oeil48"} />
              </span>
              <div>
                <h3>{r.titre}</h3>
                <p>{r.texte}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="cx-suite-lien">
          <Link className="cx-lien cx-lien--fl" href="/fr/charte-editoriale" prefetch={false}>
            Lire la charte éditoriale
          </Link>
        </p>
      </Section>

      <Section id="liste" etiquette="t-liste">
        <Titre
          niveau={2}
          texte={{ avant: "Trois questions, trois ", accent: "comparatifs" }}
          id="t-liste"
        />
        <ul className="cx-rang" aria-label="Les trois comparatifs">
          {SLUGS_2027.map((slug, n) => {
            const f = FICHES_2027[slug];
            if (!f) return null;
            return (
              <li key={slug}>
                <article className="cx-cmp">
                  <div className="cx-versus">
                    <span className="cx-o">
                      <span className="cx-pic s">
                        <Picto nom={PICTOS_VERSUS[n]?.[0] ?? "logiciel"} />
                      </span>
                      {f.versus[0]}
                    </span>
                    <span className="cx-ou-rond" aria-hidden="true">
                      ou
                    </span>
                    <span className="cx-o">
                      <span className="cx-pic j">
                        <Picto nom={PICTOS_VERSUS[n]?.[1] ?? "mesure"} />
                      </span>
                      {f.versus[1]}
                    </span>
                  </div>
                  <div className="cx-cmp-b">
                    <p className="cx-etape">{f.etape}</p>
                    <h3>
                      <Link href={`/fr/comparaisons/${slug}`} prefetch={false}>
                        {insecable(titreFiche(slug))}
                      </Link>
                    </h3>
                    <p>{f.resume}</p>
                    <span className="cx-suite" aria-hidden="true">
                      Lire le comparatif
                    </span>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section id="pont" etiquette="t-pont">
        <div className="cx-pont">
          <div className="cx-pont-t">
            <Titre
              niveau={2}
              texte={{ avant: "Votre cas est ", accent: "particulier", apres: "\u00a0?" }}
              id="t-pont"
            />
            <p className="cx-st">
              La Journée IA part de vos tâches, chez vous, et classe vos priorités.
            </p>
            <Link className="cx-fl" href="/fr/journee-ia" prefetch={false}>
              Voir la Journée IA
            </Link>
          </div>
          <img
            src="/refonte/pages/accueil/visuels/dir-a/carte-journee-ia.svg"
            alt=""
            width="480"
            height="320"
            loading="lazy"
            decoding="async"
          />
        </div>
      </Section>

      <Section id="faq" etiquette="t-faq">
        <div className="cx-faq-g">
          <Titre
            niveau={2}
            texte={{ avant: "Questions sur nos ", accent: "comparatifs" }}
            id="t-faq"
            large
          />
          <div>
            <Faq id="faq-comparatifs" questions={FAQ_HUB_2027} premiereOuverte />
            <p className="cx-suite-lien">
              <Link className="cx-lien cx-lien--fl" href="/fr/contact" prefetch={false}>
                Signaler une erreur : page contact
              </Link>
            </p>
          </div>
        </div>
      </Section>

      <AppelFinal2027
        titre={{ avant: "Une décision ", accent: "à prendre", apres: "\u00a0?" }}
        depuis="comparatifs"
      />
    </CadrePage2027>
  );
}
