// « Demander des précisions » (B6b). Composant SERVEUR, formulaire natif : zéro JavaScript client.
// Sous le formulaire de la fiche (`CollaborateurForm`, NON modifié) pour une fiche liée à un apporteur.
import { demanderPrecisionsAction } from "@/server/actions/equipe/precisions";
import { MOTIFS_PRECISIONS_PAGE } from "@/features/apporteurs-reseau/page-equipe-precisions";
import { CRITERES_PHOTO } from "@/features/apporteurs-reseau/page-equipe-regles";

const MESSAGES: Record<string, (prenom: string) => string> = {
  ok: (p) => `Précisions envoyées. La page est revenue chez ${p}.`,
  demain: () =>
    "Précisions enregistrées. Un e-mail est déjà parti aujourd'hui : celui-ci partira demain à 9 h.",
  erreur: () =>
    "Les précisions n'ont pas pu être envoyées : choisissez au moins un motif, puis rechargez la page.",
};

export function PrecisionsPageForm({
  id,
  version,
  prenom,
  adminPrefix,
  resultat,
}: {
  id: string;
  /** `updatedAt` de la fiche, tel que lu à l'affichage (garde contre une fiche modifiée entre-temps). */
  version: string;
  prenom: string;
  adminPrefix: string;
  /** Valeur de `?precisions=` (`ok`, `demain`, `erreur`). */
  resultat?: string | undefined;
}) {
  const message = resultat ? MESSAGES[resultat]?.(prenom) : undefined;
  return (
    <section aria-label="Demander des précisions" className="space-y-3">
      <h3 className="font-semibold">Demander des précisions</h3>
      {message ? <p role="status">{message}</p> : null}
      <form action={demanderPrecisionsAction} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
        <input type="hidden" name="adminPrefix" value={adminPrefix} />
        <fieldset className="space-y-1">
          <legend className="font-medium">Motifs</legend>
          {MOTIFS_PRECISIONS_PAGE.map((m) => (
            <label key={m.id} className="flex items-start gap-2">
              <input type="checkbox" name="motifs" value={m.id} />
              <span>{m.texte}</span>
            </label>
          ))}
        </fieldset>
        <label className="block">
          <span className="font-medium">Un mot pour {prenom} (facultatif)</span>
          <textarea
            name="note"
            rows={3}
            maxLength={1000}
            className="mt-1 block w-full border p-2"
          />
        </label>
        <label className="block">
          <span className="font-medium">Photo</span>
          <select name="photo" defaultValue="garder" className="mt-1 block w-full border p-2">
            <option value="garder">La photo convient</option>
            {CRITERES_PHOTO.map((c) => (
              <option key={c.id} value={c.id}>
                {c.texte}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="border px-4 py-2 font-semibold">
          Envoyer les précisions
        </button>
      </form>
    </section>
  );
}
