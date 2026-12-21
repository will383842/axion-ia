import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { PageRefonte } from "@/lib/refonte/pages";

import { CocheRonde, Pastille, type Tuile } from "./Parties";

/**
 * Gabarit unique des pages de confirmation v2027 (maquette 39, « maquette-confirmations »). Aucune donnée saisie n'est
 * relue ni affichée : rien de personnel n'entre dans cette page. Serveur seulement, sans JavaScript.
 * `haut` = un bloc propre à la page (bouton de confirmation, téléchargement) posé entre l'appui et la frise.
 */
export function ConfirmationGabarit({
  cle,
  fil,
  titre,
  appui,
  alerte = false,
  haut,
  etapes,
  icones,
  presse,
  titreAttendant,
  tuiles,
  retour,
}: {
  cle: PageRefonte;
  fil: ReadonlyArray<{ nom: string }>;
  titre: { a: string; b: string };
  appui: ReactNode;
  /** Vrai : l'appui est un message d'erreur (annoncé aux lecteurs d'écran). */
  alerte?: boolean;
  haut?: ReactNode;
  etapes?: ReadonlyArray<string>;
  icones?: ReadonlyArray<"etincelle" | "personnes" | "courrier">;
  presse: { bouton: string; href: string; micro: string };
  titreAttendant: { avant: string; accent: string };
  tuiles: ReadonlyArray<Tuile>;
  retour: { href: string; nom: string };
}) {
  return (
    <CadrePage2027 cle={cle}>
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="confirmation" />
      <FeuillePage2027 cle="formulaires" />
      <section className="cr-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <nav className="p27-fil" aria-label="Fil d’Ariane">
            <ol>
              <li>
                <Link href="/fr" prefetch={false}>
                  {fil[0]?.nom}
                </Link>
              </li>
              <li aria-current="page">{fil[1]?.nom}</li>
            </ol>
          </nav>
          <div className="cr-conf">
            <CocheRonde />
            <Titre
              niveau={1}
              texte={{ avant: `${titre.a} `, accent: titre.b, apres: "." }}
              id="hero-heading"
            />
            <p className="cr-appui" {...(alerte ? { role: "alert" } : {})}>
              {appui}
            </p>
            {haut}
            {etapes && etapes.length > 0 ? (
              <ol className="cr-frise" aria-label="La suite de votre demande">
                {etapes.map((e, i) => (
                  <li key={e} className={i === 0 ? "cr-fait" : undefined}>
                    <Pastille nom={icones?.[i] ?? "courrier"} />
                    <b>{e}</b>
                    <span className="cr-sr cr-etat">{i === 0 ? "Fait" : "À venir"}</span>
                  </li>
                ))}
              </ol>
            ) : null}
            <div className="cr-presse">
              <Link className="p27-btn" href={presse.href} prefetch={false}>
                {presse.bouton}
              </Link>
              <p className="p27-micro">{presse.micro}</p>
            </div>
          </div>
        </div>
      </section>
      <Section etiquette="t-att">
        <Titre niveau={2} texte={titreAttendant} id="t-att" large />
        <ul className="cr-tuiles">
          {tuiles.map((e) => (
            <li key={e.href}>
              <Link className="cr-tuile" href={e.href} prefetch={false}>
                <Pastille nom={e.icone} />
                <span className="cr-autre-t">
                  <b>{e.titre}</b>
                  <span>{e.appui}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="cr-retour">
          <Link href={retour.href} prefetch={false}>
            {retour.nom}
          </Link>
        </p>
      </Section>
    </CadrePage2027>
  );
}
