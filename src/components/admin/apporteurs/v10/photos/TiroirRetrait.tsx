import { retirerPhotoConsoleAction } from "@/server/actions/equipe/apporteur-photo-console";

import { LIBELLE_MOTIF, MOTIFS } from "./motifs";

/** « Retirer cette photo » : un <details> (aucun JavaScript client), motif obligatoire dans une liste fermée. Serveur. */
export function TiroirRetrait({ photoId, retour }: { photoId: string; retour: string }) {
  return (
    <details className="mt-2">
      <summary className="admin-button-secondary inline-flex min-h-[44px] cursor-pointer items-center">
        Retirer cette photo
      </summary>
      <form action={retirerPhotoConsoleAction} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="photoId" value={photoId} />
        <input type="hidden" name="retour" value={retour} />
        <label className="flex flex-col gap-1 text-[15px] font-semibold">
          Motif (obligatoire)
          <select name="motif" required defaultValue="" className="admin-input min-h-[44px]">
            <option value="" disabled>
              Choisir un motif
            </option>
            {MOTIFS.map((m) => (
              <option key={m} value={m}>
                {LIBELLE_MOTIF[m]}
              </option>
            ))}
          </select>
        </label>
        <p className="text-[15px]">
          La photo n&apos;apparaîtra plus nulle part. Sa photo précédente est remise à sa place si
          elle existe ; sinon l&apos;apporteur voit ses initiales. Il voit un message qui dit que
          l&apos;équipe d&apos;Axion-IA.com a retiré la dernière photo. La fiche et la personne ne
          sont pas supprimées.
        </p>
        <button type="submit" className="admin-button-secondary min-h-[44px]">
          Oui, retirer cette photo
        </button>
      </form>
    </details>
  );
}
