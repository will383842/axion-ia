import Link from "next/link";

import { Pastille } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { CONFIRMATION as k } from "./contenu-2027";
import { BannetteRecue } from "./visuels";

/**
 * Confirmation de la demande de devis v2027 (`/demande-devis/confirmation`), corps propre à la page (reprise du 22/12 ;
 * avant : gabarit commun des confirmations). Aucune donnée saisie n'est relue ni affichée ; aucun JSON-LD (fiche § 5) ;
 * serveur seulement, sans JavaScript. La logique de `confirmation/page.tsx` ne change pas : même export, même clé.
 *
 * Idée visuelle : LA BANNETTE. La demande, tamponnée « Reçue », est posée dans la bannette de l'équipe ; la suite se lit
 * sur un parcours à trois arrêts. CSS : `public/refonte/pages/demande-devis-confirmation.css`.
 */
export function CorpsConfirmationDevis2027() {
  return (
    <CadrePage2027 cle="demande-devis">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="demande-devis-confirmation" />

      {/* 1. Premier écran : c'est reçu, la bannette, un bouton */}
      <section className="dc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <nav className="p27-fil" aria-label="Fil d’Ariane">
            <ol>
              <li>
                <Link href="/fr" prefetch={false}>
                  {k.fil[0].nom}
                </Link>
              </li>
              <li aria-current="page">{k.fil[1].nom}</li>
            </ol>
          </nav>
          <div className="dc-hero-g">
            <div className="dc-hero-t">
              <Titre
                niveau={1}
                texte={{ avant: `${k.titre.a} `, accent: k.titre.b, apres: "." }}
                id="hero-heading"
              />
              <p className="dc-appui">{k.appui}</p>
              <div className="dc-presse">
                <Link className="p27-btn" href={k.presse.href} prefetch={false}>
                  {k.presse.bouton}
                </Link>
                <p className="p27-micro">{k.presse.micro}</p>
              </div>
            </div>
            <BannetteRecue />
          </div>
        </div>
      </section>

      {/* 2. La suite : un parcours à trois arrêts, le premier est fait */}
      <section className="p27-sec p27-sec--sable dc-suite" aria-labelledby="t-suite">
        <div className="p27-in">
          <Titre niveau={2} texte={k.titreSuite} id="t-suite" large />
          <ol className="dc-parcours">
            {k.etapes.map((e, i) => (
              <li key={e} className={i === 0 ? "dc-fait" : undefined}>
                <Pastille nom={k.icones[i] ?? "courrier"} />
                <b>{e}</b>
                <span className="dc-etat">{i === 0 ? k.etats.fait : k.etats.aVenir}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. En attendant */}
      <Section etiquette="t-att">
        <Titre niveau={2} texte={k.titreAttendant} id="t-att" large />
        <ul className="dc-tuiles">
          {k.tuiles.map((e) => (
            <li key={e.href}>
              <Link className="dc-tuile" href={e.href} prefetch={false}>
                <Pastille nom={e.icone} />
                <span className="dc-tuile-t">
                  <b>{e.titre}</b>
                  <span>{e.appui}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="cr-retour">
          <Link href={k.retour.href} prefetch={false}>
            {k.retour.nom}
          </Link>
        </p>
      </Section>
    </CadrePage2027>
  );
}
