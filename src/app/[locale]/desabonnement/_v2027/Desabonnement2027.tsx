/**
 * Désabonnement v2027 : même logique d'affichage que la page actuelle (bandeau de résultat, bouton si le cookie court
 * porte un jeton, sinon explication). Le formulaire garde son `action` et sa méthode : aucun jeton dans l'adresse.
 */
import Link from "next/link";

import {
  HeroDonnees2027,
  PageDonnees2027,
  Statut2027,
  VoirAussi2027,
} from "@/components/pages-2027/donnees/GabaritDonnees";

import { LIENS, MAIL } from "./contenu-2027";

export interface BandeauResultat {
  ok: boolean;
  title: string;
  desc: string;
}

export function Desabonnement2027({
  bandeau,
  hasToken,
  status,
  estOpposition,
}: {
  bandeau: BandeauResultat | null;
  hasToken: boolean;
  status: string | undefined;
  estOpposition: boolean;
}) {
  // Aucun lien valable et aucun résultat à dire : il n'y a rien à confirmer, et le titre ne doit pas le prétendre.
  const sansLien = !hasToken && status !== "ok" && status !== "fail";
  return (
    <PageDonnees2027 cle="desabonnement">
      <HeroDonnees2027
        scene="desabonnement"
        nomPage="Désabonnement"
        chemin="/desabonnement"
        chip="RGPD · RFC 8058"
        titre={
          status === "ok"
            ? { avant: "C’est ", accent: "fait" }
            : status === "fail"
              ? { avant: "Demande ", accent: "non enregistrée" }
              : sansLien
                ? { avant: "Lien de désabonnement ", accent: "introuvable" }
                : {
                    avant: "Confirmer ",
                    accent: estOpposition
                      ? "l’arrêt des sollicitations commerciales"
                      : "le désabonnement",
                  }
        }
        intro={
          sansLien
            ? "Rien ne peut être confirmé ici sans le lien reçu par e-mail. Écrivez-nous : nous pouvons vous retirer à la main."
            : "Conformément au RGPD et à la RFC 8058 (List-Unsubscribe en un clic), vous pouvez retirer votre consentement à tout moment."
        }
        {...(bandeau || sansLien
          ? {}
          : {
              introTel: "Un clic, et vous ne recevez plus rien.",
              chiffres: [
                { gros: "1 clic", legende: "pour confirmer" },
                { gros: "0", legende: "justification demandée" },
              ],
            })}
        {...(sansLien
          ? {
              actions: (
                <div className="x-actions">
                  <a className="p27-btn" href={`mailto:${MAIL}?subject=D%C3%A9sabonnement`}>
                    Demander mon retrait par e-mail
                  </a>
                </div>
              ),
            }
          : {})}
        {...(hasToken && status !== "ok"
          ? {
              actions: (
                <form action="/api/unsubscribe" method="POST" className="f">
                  <div className="x-actions">
                    <button type="submit" className="p27-btn">
                      {estOpposition ? "Ne plus être sollicité" : "Confirmer le désabonnement"}
                    </button>
                    <Link className="l-bt" href="/fr" prefetch={false}>
                      Annuler
                    </Link>
                  </div>
                </form>
              ),
            }
          : {})}
      />
      <section className="x-bloc">
        <div className="p27-in x-colonne">
          {bandeau ? (
            <Statut2027 ton={bandeau.ok ? "ok" : "ko"} titre={bandeau.title} niveau={2}>
              <p>{bandeau.desc}</p>
            </Statut2027>
          ) : null}
          {hasToken && status !== "ok" ? (
            <div className="x-vide">
              <p>
                {estOpposition
                  ? "Cliquez sur le bouton en haut de la page pour ne plus recevoir de sollicitations commerciales d’Axion-IA.com. Les e-mails liés à un dossier en cours (convocation, facture, accès) continuent d’arriver."
                  : "Cliquez sur le bouton en haut de la page pour confirmer votre désabonnement. Le traitement est instantané et définitif pour la liste concernée."}
              </p>
              <p className="aide">
                Vous pouvez toujours nous écrire à{" "}
                <a className="x-lien" href={`mailto:${MAIL}`}>
                  {MAIL}
                </a>{" "}
                pour exercer vos droits RGPD (accès, rectification, effacement, portabilité,
                opposition).
              </p>
            </div>
          ) : (
            <div className="x-vide">
              {bandeau?.ok ? null : (
                <p>
                  Cette page nécessite un lien de désabonnement présent dans nos e-mails. Sans ce
                  lien, nous ne pouvons pas identifier votre adresse.
                </p>
              )}
              <p>
                Pour exercer vos droits RGPD ou demander un retrait manuel, écrivez-nous à{" "}
                <a className="x-lien" href={`mailto:${MAIL}`}>
                  {MAIL}
                </a>
                .
              </p>
              <div className="x-actions">
                <Link className="p27-btn" href="/fr" prefetch={false}>
                  Retour à l’accueil
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
      <VoirAussi2027 liens={LIENS} />
    </PageDonnees2027>
  );
}
