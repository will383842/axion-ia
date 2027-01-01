// Banque de photos (lot A2). Composant serveur ; seul le formulaire est client.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { poserPhotos } from "./actions";
import type { LecturePhotos } from "./lire-photos";

/** Taille d'un lot de l'action existante : la confirmation l'annonce. */
const PAR_LOT = 25;

export function Photos({ dernieres, total, sansPhoto }: LecturePhotos) {
  return (
    <>
      <section className="cc-carte cc-rg-ajout" aria-labelledby="rg-sans-photo">
        <h3 id="rg-sans-photo">Articles sans photo</h3>
        <p className="cc-ph-nombre">
          {sansPhoto === null
            ? "Nombre indisponible."
            : sansPhoto === 0
              ? "Tous les articles en ligne ont une photo."
              : `${sansPhoto.toLocaleString("fr-FR")} article${sansPhoto > 1 ? "s" : ""} en ligne sans photo.`}
        </p>
        {/* Toujours monté : le compte rendu reste lisible quand il ne reste plus rien. */}
        <FormulaireAvecRefus
          action={poserPhotos}
          className="cc-rg-action"
          confirmation={`Poser une photo sur les articles sans photo (${PAR_LOT} au plus par envoi) ? Cela modifie des articles en ligne.`}
        >
          {sansPhoto !== null && sansPhoto > 0 ? (
            <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Pose en cours…">
              Poser les photos
            </SubmitButton>
          ) : null}
        </FormulaireAvecRefus>
      </section>

      <h2>
        {total === null
          ? "La banque de photos"
          : `${total.toLocaleString("fr-FR")} photo${total > 1 ? "s" : ""} en banque`}
      </h2>
      {dernieres === null ? (
        <p className="cc-vide-carte" role="status">
          Les photos sont indisponibles. Réessayez dans un instant.
        </p>
      ) : dernieres.length === 0 ? (
        <p className="cc-vide-carte">Aucune photo en banque pour le moment.</p>
      ) : (
        <>
          <p className="cc-date">Les {dernieres.length} dernières ajoutées.</p>
          <ul className="cc-ph-grille">
            {dernieres.map((v) => (
              <li key={v.id} className="cc-carte">
                {v.src ? (
                  // eslint-disable-next-line @next/next/no-img-element -- vignette déjà redimensionnée, console privée
                  <img src={v.src} alt={v.description} loading="lazy" width={300} height={200} />
                ) : (
                  <span className="cc-ph-vide">Image indisponible</span>
                )}
                <span className="cc-une-ligne">{v.credit}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
