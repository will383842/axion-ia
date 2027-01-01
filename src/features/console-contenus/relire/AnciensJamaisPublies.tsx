// « Anciens articles jamais publiés » : partie repliée, avec une copie à télécharger avant de
// supprimer pour de bon. Absente s'il n'y en a aucun ; bouton réservé aux administrateurs.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { URL_COPIE_JAMAIS_PUBLIES } from "@/server/content-gen/publication/retrait-marque";
import { contentTypeLabelFr } from "@/server/content-gen/shared/admin-labels";
import { supprimerAnciensDepuisConsole } from "./actions-retrait";
import type { Anciens } from "./lire-retrait";

export const PRECISION_SUPPRESSION =
  "Les textes sont effacés pour toujours. Il ne reste que le titre, le type, le mot-clé, la date et le coût, pour la comptabilité. Aucune page du site n'est touchée.";

export function AnciensJamaisPublies({
  adminPrefix,
  donnees,
}: {
  adminPrefix: string;
  donnees: Anciens;
}) {
  if (donnees.indisponible) {
    return (
      <p role="alert" className="cc-relire-message cc-ko">
        Liste des anciens articles jamais publiés indisponible pour le moment.
      </p>
    );
  }
  const n = donnees.lignes.length;
  if (n === 0) return null;
  const titre = `Anciens articles jamais publiés (${donnees.total})`;
  return (
    <section aria-labelledby="titre-anciens">
      {/* Hors de `summary`, qui efface le niveau de titre pour un lecteur d'écran. */}
      <h2 id="titre-anciens" className="cc-sr">
        {titre}
      </h2>
      <details className="cc-relire-anciens">
        <summary>{titre}</summary>
        <p>
          Ces textes ont été approuvés il y a plus de 14 jours, mais leur mise en ligne n&apos;a
          jamais eu lieu (envoi échoué ou actualité périmée) : ils ne sont pas sur le site.
        </p>
        {donnees.total > n ? (
          <p className="cc-meta">
            {n} affichés sur {donnees.total} : recommencez ensuite pour les suivants.
          </p>
        ) : null}
        <ul className="cc-liste cc-relire-liste">
          {donnees.lignes.map((l) => (
            <li key={l.jobId} className="cc-ligne">
              <div>
                <h3>{l.titre}</h3>
                <p className="cc-meta">
                  {contentTypeLabelFr(l.type)} · écrit le{" "}
                  {l.date.toLocaleDateString("fr-FR", {
                    timeZone: "Europe/Paris",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <p>
          <a
            className="cc-btn cc-btn-s cc-relire-btn cc-relire-copie"
            href={URL_COPIE_JAMAIS_PUBLIES}
            download
          >
            Télécharger une copie
          </a>
        </p>
        <p id="precision-anciens">
          <strong>{PRECISION_SUPPRESSION}</strong>
        </p>
        <FormulaireAvecRefus
          action={supprimerAnciensDepuisConsole}
          className="cc-relire-ecarter"
          ariaLabelledBy="titre-anciens"
        >
          <input type="hidden" name="adminPrefix" value={adminPrefix} />
          <input type="hidden" name="empreinte" value={donnees.empreinte} />
          <label htmlFor="nombre-anciens">Retapez le nombre {n} pour confirmer</label>
          <input
            id="nombre-anciens"
            name="nombre"
            className="cc-relire-motif cc-relire-nombre"
            inputMode="numeric"
            autoComplete="off"
            required
            pattern="[0-9]+"
            aria-describedby="precision-anciens"
          />
          <button type="submit" className="cc-btn cc-btn-s cc-relire-btn cc-relire-supprimer">
            Supprimer définitivement
          </button>
        </FormulaireAvecRefus>
      </details>
    </section>
  );
}
