/** Opposition au vivier v2027 : rend compte du résultat (la page n'agit pas). Aucun bouton de confirmation, comme aujourd'hui. */
import Link from "next/link";

import {
  HeroDonnees2027,
  PageDonnees2027,
  Statut2027,
  VoirAussi2027,
} from "@/components/pages-2027/donnees/GabaritDonnees";

import { LIENS, MAIL } from "./contenu-2027";

export function Vivier2027({
  ok,
  dejaOppose,
  echec,
}: {
  ok: boolean;
  dejaOppose: boolean;
  echec: { titre: string; detail: string };
}) {
  return (
    <PageDonnees2027 cle="vivier-opposition">
      <HeroDonnees2027
        scene="vivier"
        nomPage="Conservation de votre candidature"
        chemin="/vivier-opposition"
        chip="RGPD · Vivier candidats"
        titre={
          ok ? { avant: "C’est ", accent: "enregistré" } : { avant: "Votre ", accent: "demande" }
        }
        intro={
          ok
            ? "Votre candidature ne sera pas conservée dans notre vivier."
            : "Nous n’avons pas pu enregistrer votre opposition automatiquement."
        }
        {...(ok
          ? {
              chiffres: [
                { gros: "0", legende: "justification à fournir" },
                { gros: "Immédiat", legende: "effet de l’opposition" },
              ],
            }
          : {})}
      />
      <section className="x-bloc">
        <div className="p27-in x-colonne">
          <Statut2027
            ton={ok ? "ok" : "ko"}
            niveau={2}
            titre={
              ok
                ? dejaOppose
                  ? "Vous vous étiez déjà opposé(e)."
                  : "Votre opposition est enregistrée."
                : echec.titre
            }
          >
            <p>
              {ok
                ? "Effet immédiat, sans justification à fournir. Votre candidature n’entrera pas dans notre vivier de recrutement."
                : echec.detail}
            </p>
          </Statut2027>
          {ok ? (
            <details className="x-plie" open>
              <summary>
                Ce que cela change, et ce que cela ne change pas
                <span className="pl" aria-hidden="true" />
              </summary>
              <div className="cn">
                <p>
                  Cette opposition ne concerne que la <strong>conservation en vivier</strong>. Si
                  vous avez une candidature en cours, elle continue d’être étudiée normalement — s’y
                  opposer serait vous retirer du recrutement auquel vous avez postulé.
                </p>
                <p>
                  Elle est indépendante de la lettre d’information : se retirer du vivier ne vous en
                  désinscrit pas, et réciproquement. Les deux listes sont séparées.
                </p>
                <p>
                  Pour demander la suppression complète de vos données, écrivez-nous à{" "}
                  <a className="x-lien" href={`mailto:${MAIL}`}>
                    {MAIL}
                  </a>
                  .
                </p>
              </div>
            </details>
          ) : (
            <p className="x-chapo">
              Écrivez-nous à{" "}
              <a className="x-lien" href={`mailto:${MAIL}`}>
                {MAIL}
              </a>{" "}
              : votre demande sera traitée, lien valide ou non.
            </p>
          )}
          <div className="x-actions">
            <Link className="p27-btn" href="/fr" prefetch={false}>
              Retour à l’accueil
            </Link>
          </div>
        </div>
      </section>
      <VoirAussi2027 liens={LIENS} />
    </PageDonnees2027>
  );
}
