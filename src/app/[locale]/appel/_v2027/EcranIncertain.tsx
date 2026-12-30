/**
 * `/fr/appel/confirme?incertain=1` v2027 : la réponse de l'agenda n'est pas arrivée, on ne SAIT PAS si le rendez-vous
 * existe. L'écran ne dit que ce qui se passe vraiment : l'action alerte l'équipe, qui vérifie à la main dans l'agenda ;
 * aucun e-mail automatique du site ne part, aucun délai n'est promis, et l'alerte ne porte pas l'adresse du visiteur.
 * Il n'invite jamais à recommencer (risque de doublon). Même feuille et mêmes classes que l'écran « confirmé ».
 * Composant SERVEUR, sans JavaScript.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { FORMULAIRE, SIGNATURE_EQUIPE } from "./contenu-2027";
import { FEUILLE_CONFIRME } from "./EcranConfirme";

export const INCERTAIN = {
  h1: "Nous vérifions votre réservation.",
  etat: "En cours de vérification",
  precision: "Nous ne savons pas encore s’il est enregistré.",
  texte:
    "Nous n’avons pas reçu la réponse de notre agenda. Notre équipe est prévenue et vérifie à la main.",
  contact: "Écrire depuis la page Contact",
  accueil: "Retour à l’accueil",
  titreSuite: "Ce que vous faites maintenant",
  suite: [
    {
      titre: "Merci de ne pas réserver à nouveau",
      texte: "Vous pourriez avoir deux rendez-vous.",
    },
    { titre: "Une confirmation vous arrive ?", texte: "Votre rendez-vous est bien pris." },
    { titre: "Rien reçu ?", texte: "Écrivez-nous depuis la page Contact." },
  ],
} as const;

export function CorpsIncertain2027(): ReactNode {
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_CONFIRME} />
      <div className="cf">
        <section className="cf-hero" aria-labelledby="hero-heading">
          <div className="p27-in">
            <div className="cf-g">
              <div className="cf-z-tete">
                <h1 className="p27-h cf-h1" id="hero-heading" tabIndex={-1}>
                  {INCERTAIN.h1}
                </h1>
              </div>
              <div className="cf-z-visuel">
                <div className="cf-billet">
                  <div className="cf-b-haut">
                    <p className="cf-b-k">{FORMULAIRE.creneau}</p>
                    <p className="cf-b-q">{INCERTAIN.etat}</p>
                    <p className="cf-b-s">{INCERTAIN.precision}</p>
                  </div>
                  <div className="cf-b-perf" aria-hidden="true" />
                  <div className="cf-b-haut">
                    <p className="cf-b-qui">{SIGNATURE_EQUIPE}</p>
                  </div>
                </div>
              </div>
              <div className="cf-z-corps">
                <p className="cf-lien">{INCERTAIN.texte}</p>
                <p className="cf-gerer">
                  <Link className="p27-btn btn-p cf-btn" href="/fr/contact" prefetch={false}>
                    {INCERTAIN.contact}
                  </Link>
                </p>
                <p className="cf-gerer">
                  <Link href="/fr" prefetch={false}>
                    {INCERTAIN.accueil}
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="cf-suite" aria-labelledby="cf-suite-t">
          <div className="p27-in">
            <h2 className="p27-h p27-h--3" id="cf-suite-t">
              {INCERTAIN.titreSuite}
            </h2>
            <ol className="cf-etapes">
              {INCERTAIN.suite.map((e, i) => (
                <li key={e.titre}>
                  <span className="cf-n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>
                    <b>{e.titre}</b>
                    <span className="cf-t">{e.texte}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>
    </CadrePage2027>
  );
}
