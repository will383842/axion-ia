/**
 * Porte de l'espace formateur v2027. Idée visuelle : LE LIEN QUI ARRIVE. À côté du formulaire, un panneau mocha montre
 * le trajet en trois disques numérotés : vous donnez votre adresse, le lien arrive par e-mail, la porte s'ouvre.
 * Le formulaire de connexion est le composant existant, tel quel (même action, même message neutre). SERVEUR, aucun
 * JavaScript client ajouté. Toujours `noindex` (posé par la page).
 */
import { FormateurLoginForm } from "@/components/espace-formateur/FormateurLoginForm";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { Picto } from "../../_v2027/pictos";
import { AIDE, ALERTES, COURRIEL, ETAPES, H1, KICK, PHRASE } from "./contenu-2027";

export function PorteFormateur2027({ erreur }: { erreur?: string | undefined }) {
  const alerte = erreur === "session" || erreur === "lien_invalide" ? ALERTES[erreur] : null;
  return (
    <CadrePage2027 cle="porte-formateur">
      <FeuillePage2027 cle="formateur-commun" />
      <FeuillePage2027 cle="formateur-porte" />
      {/* Pas de <main> ici : le layout du site en porte déjà un (un seul par document). */}
      <div className="fv fp">
        <div className="p27-in fp-in">
          <div className="fp-carte">
            <p className="fv-kick">
              <Picto nom="cle" />
              {KICK}
            </p>
            <Titre niveau={1} id="fp-h1" texte={H1} />
            <p className="fp-phrase">{PHRASE}</p>
            {alerte ? (
              <p role="status" className="fv-retour-msg fp-alerte">
                {alerte}
              </p>
            ) : null}
            <div className="fp-form">
              <FormateurLoginForm />
            </div>
            <p className="fp-aide">
              {AIDE} <a href={`mailto:${COURRIEL}`}>{COURRIEL}</a>
            </p>
          </div>
          <div className="fp-trajet" aria-label="Comment se passe la connexion">
            <ol>
              {ETAPES.map((e, i) => (
                <li key={e.titre}>
                  <span className="fp-disque" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="fp-etape-pic" aria-hidden="true">
                    <Picto nom={e.picto} />
                  </span>
                  <span className="fp-etape-t">{e.titre}</span>
                </li>
              ))}
            </ol>
            <p className="fp-sans">
              <b>0</b>
              <span>mot de passe à retenir</span>
            </p>
          </div>
        </div>
      </div>
    </CadrePage2027>
  );
}
