import { ConfirmationGabarit } from "@/components/pages-2027/formulaires/ConfirmationGabarit";
import { GUIDE_IA_CHEMIN, GUIDE_IA_PAGES } from "@/content/guide-ia";

import * as c from "./contenu-2027";

/**
 * « Confirmation de la lettre » v2027, gabarit unique des confirmations. Serveur seulement, aucun JavaScript client.
 * 🔑 L'état « à confirmer » reste un FORMULAIRE (POST vers `/api/newsletter/confirmer`), jamais un lien : seul un POST
 * confirme, ce qui distingue la personne du scanneur de liens qui a ouvert l'e-mail (lot L2, inchangé).
 */
export function CorpsConfirmationNewsletter2027({
  token,
  statut,
}: {
  token?: string | undefined;
  statut?: string | undefined;
}) {
  const aConfirmer = typeof token === "string" && token.length > 0 && !statut;
  const reussi = statut === "ok" || statut === "deja";
  const erreur: c.CodeErreur =
    statut && statut in c.ERREURS ? (statut as c.CodeErreur) : "missing_token";

  const commun = {
    cle: "confirmation-newsletter" as const,
    fil: c.FIL,
    presse: c.PRESSE,
    titreAttendant: c.TITRE_ATTENDANT,
    tuiles: c.TUILES,
    retour: c.RETOUR,
  };

  if (aConfirmer) {
    return (
      <ConfirmationGabarit
        {...commun}
        titre={c.A_CONFIRMER.titre}
        appui={c.A_CONFIRMER.appui}
        haut={
          <>
            <form action="/api/newsletter/confirmer" method="POST">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="locale" value="fr" />
              <button type="submit" className="p27-btn">
                {c.A_CONFIRMER.bouton}
              </button>
            </form>
            <p className="p27-micro">{c.A_CONFIRMER.micro}</p>
          </>
        }
      />
    );
  }

  if (reussi) {
    return (
      <ConfirmationGabarit
        {...commun}
        titre={statut === "deja" ? c.REUSSI.deja : c.REUSSI.ok}
        appui={c.REUSSI.appui}
        haut={
          <section aria-labelledby="guide-ia-titre" className="fo-aside">
            <h2 id="guide-ia-titre" className="p27-micro">
              {c.GUIDE.titre}
            </h2>
            <p className="p27-micro">
              {`${GUIDE_IA_PAGES} pages au format PDF : usages concrets, coûts réels, retour sur investissement, gouvernance et écueils à éviter. Commencez par la page 5, l’essentiel en une page.`}
            </p>
            <a className="p27-btn" href={`/${GUIDE_IA_CHEMIN}`} download>
              {c.GUIDE.bouton}
            </a>
          </section>
        }
      />
    );
  }

  return (
    <ConfirmationGabarit
      {...commun}
      titre={c.ERREUR.titre}
      alerte
      appui={
        <>
          {c.ERREURS[erreur]} {c.ERREUR.guide} <a href={c.ERREUR.href}>{c.ERREUR.lien}</a>.
        </>
      }
    />
  );
}
