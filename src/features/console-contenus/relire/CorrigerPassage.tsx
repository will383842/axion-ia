// « Corriger un passage » sur la fiche à relire : la sortie d'un article refusé, sans modèle.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { ENDROITS } from "@/server/content-gen/publication/corriger-passage";

export function CorrigerPassage({
  action,
  empreinte,
  adresse,
}: {
  action: (etat: ResultatAction | null, form: FormData) => Promise<ResultatAction | null>;
  empreinte: string | null;
  /** Adresse sous laquelle l'article sera publié : elle peut venir du mot-clé, donc être invisible ailleurs. */
  adresse?: string | null;
}) {
  return (
    <details className="mb-[var(--space-admin-6)]">
      <summary className="admin-link">Corriger un passage</summary>
      <FormulaireAvecRefus action={action}>
        <p className="admin-meta-block">
          Recopiez le passage exactement comme il est écrit, puis écrivez le nouveau texte. Laissez
          le nouveau texte vide pour le retirer. Rien n&apos;est publié : vous approuvez ensuite.
        </p>
        {adresse ? (
          <p className="admin-meta-block">Adresse de la page à la publication : {adresse}</p>
        ) : null}
        <label htmlFor="corriger-ancien" className="admin-label">
          Passage à corriger
        </label>
        <textarea
          id="corriger-ancien"
          name="ancien"
          maxLength={5000}
          rows={3}
          className="admin-input"
        />
        <label htmlFor="corriger-nouveau" className="admin-label">
          Nouveau texte (vide = retirer)
        </label>
        <textarea
          id="corriger-nouveau"
          name="nouveau"
          maxLength={5000}
          rows={3}
          className="admin-input"
        />
        <label htmlFor="corriger-endroit" className="admin-label">
          Endroit (seulement si le passage est écrit à plusieurs endroits)
        </label>
        <select id="corriger-endroit" name="endroit" className="admin-input" defaultValue="">
          <option value="">Trouver tout seul</option>
          {Object.entries(ENDROITS).map(([valeur, nom]) => (
            <option key={valeur} value={valeur}>
              {nom}
            </option>
          ))}
        </select>
        <label className="admin-label">
          <input type="checkbox" name="toutes" value="oui" /> Corriger toutes les occurrences du
          passage
        </label>
        <label className="admin-label">
          <input type="checkbox" name="retirerCaches" value="oui" /> Retirer les éléments cachés
          (commentaires, blocs masqués) : aucun passage à recopier
        </label>
        {empreinte ? <input type="hidden" name="empreinteTexte" value={empreinte} /> : null}
        <SubmitButton className="admin-button" pendingLabel="Correction…">
          Corriger
        </SubmitButton>
      </FormulaireAvecRefus>
    </details>
  );
}
