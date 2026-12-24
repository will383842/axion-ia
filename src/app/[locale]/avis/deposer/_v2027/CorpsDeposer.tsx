import Link from "next/link";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { ReviewSubmissionForm } from "@/components/forms/ReviewSubmissionForm";
import { ReviewQrCta } from "@/components/reviews/ReviewQrCta";
import { buildWebPageJsonLd } from "@/lib/seo";
import { CadreAvis, HeroAvis, VoirAussi } from "../../_v2027/commun";
import { ETAPES } from "../../_v2027/contenu-2027";
import { DESCRIPTION_DEPOSER, TITRE_DEPOSER } from "../../_v2027/meta-2027";

/**
 * « Déposer un avis » v2027. Le formulaire est le composant actuel, INCHANGÉ (mêmes champs, mêmes libellés,
 * consentement, photo, anti-robot) : seul l'habillage de la page change. Toujours ouvert, même avec 0 avis publié.
 */
export function CorpsDeposer2027({ hubOuvert }: { hubOuvert: boolean }) {
  return (
    <CadreAvis>
      <JsonLd
        graphe={[
          buildWebPageJsonLd({
            locale: "fr",
            path: "/avis/deposer",
            name: TITRE_DEPOSER,
            description: DESCRIPTION_DEPOSER,
            // Le H1 des pages d'avis porte `id="av-h1"` (`HeroAvis`) : sélecteurs passés explicitement (audit S9).
            speakable: { selectors: ["#av-h1", "[data-en-bref]"] },
          }),
        ]}
      />
      <HeroAvis
        fil={[
          { nom: "Accueil", href: "/" },
          ...(hubOuvert ? [{ nom: "Avis clients", href: "/avis" }] : []),
          { nom: "Déposer un avis", href: "/avis/deposer" },
        ]}
        titre={{ avant: "Déposer un ", accent: "avis" }}
        intro="Votre retour compte. Partagez votre expérience avec Axion-IA.com : chaque avis est relu avant publication, positif ou critique."
        visuel="deposer"
        introTel="Relu avant publication, positif ou critique."
      />
      <Section etiquette="av-form">
        <div className="av-deux">
          <aside className="av-aide">
            <Titre niveau={2} texte={{ avant: "Comment ", accent: "ça marche" }} id="av-form" />
            <ol className="av-etapes">
              {ETAPES.map((e, i) => (
                <li key={e.t}>
                  <i>{i + 1}</i>
                  <div>
                    <b>{e.t}</b>
                    <span className="av-tel-non">{e.d}</span>
                  </div>
                </li>
              ))}
            </ol>
            <p className="av-tel-non">
              Nous publions les avis positifs comme négatifs.{" "}
              <Link href="/fr/avis/charte" prefetch={false}>
                Comment nous contrôlons les avis
              </Link>
              .
              {hubOuvert ? (
                <>
                  {" "}
                  Voir{" "}
                  <Link href="/fr/avis" prefetch={false}>
                    tous les avis clients
                  </Link>
                  .
                </>
              ) : null}
            </p>
            {/* Le code sert à passer de l'ordinateur au téléphone : inutile quand on y est déjà. */}
            <div className="av-tel-non">
              <ReviewQrCta context="form" />
            </div>
          </aside>
          <div className="av-formulaire">
            <ReviewSubmissionForm replie />
          </div>
        </div>
      </Section>
      <VoirAussi
        liens={[
          { href: "/fr/avis/charte", nom: "Comment nous contrôlons les avis" },
          { href: "/fr/contact", nom: "Contact" },
          { href: "/fr/journee-ia", nom: "La Journée IA" },
        ]}
      />
    </CadreAvis>
  );
}
