import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { Icone, Pastille } from "../../../contact/_v2027/icones";
import * as c from "./contenu-2027";

/** « Demande de devis reçue » v2027 : serveur seulement, même gabarit que « Confirmation » (feuilles de la famille). */
export function CorpsDemandeDevisConfirmation2027() {
  return (
    <CadrePage2027 cle={c.CLE}>
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="confirmation" />
      <section className="cr-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <nav className="p27-fil" aria-label="Fil d’Ariane">
            <ol>
              <li>
                <Link href="/fr" prefetch={false}>
                  {c.FIL[0].nom}
                </Link>
              </li>
              <li aria-current="page">{c.FIL[1].nom}</li>
            </ol>
          </nav>
          <div className="cr-conf">
            <span className="cr-coche" aria-hidden="true">
              <Icone nom="coche" />
            </span>
            <Titre niveau={1} texte={c.TITRE} id="hero-heading" />
            <p className="cr-appui">{c.APPUI}</p>
            <ol className="cr-frise" aria-label="La suite de votre demande">
              {c.ETAPES.map((e, i) => (
                <li key={e} className={i === 0 ? "cr-fait" : undefined}>
                  <Pastille nom={c.ICONES_ETAPES[i] ?? "courrier"} />
                  <b>{e}</b>
                  <span className="cr-sr cr-etat">{i === 0 ? "Fait" : "À venir"}</span>
                </li>
              ))}
            </ol>
            <div className="cr-presse">
              <Link className="p27-btn" href={c.PRESSE.href} prefetch={false}>
                {c.PRESSE.bouton}
                <Icone nom="fleche" className="cr-go" />
              </Link>
              <p className="p27-micro">{c.PRESSE.micro}</p>
            </div>
          </div>
        </div>
      </section>
      <Section etiquette="t-att">
        <Titre niveau={2} texte={c.TITRE_ATTENDANT} id="t-att" large />
        <ul className="cr-tuiles">
          {c.ENTREES.map((e) => (
            <li key={e.href}>
              <Link className="cr-tuile" href={e.href} prefetch={false}>
                <Pastille nom={e.icone} />
                <span className="cr-autre-t">
                  <b>{e.titre}</b>
                  <span>{e.appui}</span>
                </span>
                <Icone nom="fleche" className="cr-go" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="cr-retour">
          <Link href={c.RETOUR.href} prefetch={false}>
            {c.RETOUR.nom}
          </Link>
        </p>
      </Section>
    </CadrePage2027>
  );
}
