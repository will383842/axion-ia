// Liste des phrases interdites (lot A2). Composant serveur ; seuls les formulaires sont clients.
// `phrases === null` : lecture impossible → « indisponible », jamais une liste vide.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type { BannedPhraseRow } from "@/server/actions/content-gen/banned-phrases";
import { ajouterPhrase, basculerPhrase, supprimerPhrase } from "./actions";

export function Phrases({
  phrases,
  peutRetirer,
}: {
  phrases: ReadonlyArray<BannedPhraseRow> | null;
  /** Désactiver et supprimer : administrateurs seulement (l'action serveur le vérifie aussi). */
  peutRetirer: boolean;
}) {
  return (
    <>
      <section className="cc-carte cc-rg-ajout" aria-labelledby="rg-ajout">
        <h3 id="rg-ajout">Ajouter une phrase</h3>
        <FormulaireAvecRefus action={ajouterPhrase} className="cc-rg-action">
          <div className="cc-rg-champs">
            <label>
              Phrase à surveiller
              <input name="pattern" required minLength={2} maxLength={200} />
            </label>
            <label>
              Que faire ?
              <select name="severity" defaultValue="warn">
                <option value="warn">Avertir</option>
                <option value="block">Bloquer</option>
              </select>
            </label>
            <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Ajout…">
              Ajouter
            </SubmitButton>
          </div>
        </FormulaireAvecRefus>
      </section>

      {phrases === null ? (
        <p className="cc-vide-carte" role="status">
          La liste des phrases est indisponible. Réessayez dans un instant.
        </p>
      ) : phrases.length === 0 ? (
        <p className="cc-vide-carte">Aucune phrase interdite pour le moment.</p>
      ) : (
        <ul className="cc-liste" aria-label="Phrases interdites">
          {phrases.map((p) => (
            <li key={p.id} className="cc-ligne cc-rg-ligne">
              <div>
                <h3>{p.pattern}</h3>
                {p.reason ? <div className="cc-meta">{p.reason}</div> : null}
                <div className="cc-rg-etats">
                  <span className={p.severity === "block" ? "cc-tag cc-framb" : "cc-tag cc-ocre"}>
                    {p.severity === "block" ? "Bloque" : "Avertit"}
                  </span>
                  <span className={p.isActive ? "cc-tag cc-vert" : "cc-tag cc-sable"}>
                    {p.isActive ? "Active" : "Désactivée"}
                  </span>
                </div>
              </div>
              <div className="cc-act">
                {/* Réactiver reste permis à un éditeur ; désactiver, non. */}
                {peutRetirer || !p.isActive ? (
                  <FormulaireAvecRefus action={basculerPhrase}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="isActive" value={String(!p.isActive)} />
                    <SubmitButton
                      className="cc-btn cc-btn-s cc-sm"
                      ariaLabel={`${p.isActive ? "Désactiver" : "Activer"} ${p.pattern}`}
                    >
                      {p.isActive ? "Désactiver" : "Activer"}
                    </SubmitButton>
                  </FormulaireAvecRefus>
                ) : null}
                {peutRetirer ? (
                  <FormulaireAvecRefus action={supprimerPhrase}>
                    <input type="hidden" name="id" value={p.id} />
                    <ConfirmSubmitButton
                      className="cc-btn cc-btn-n cc-sm"
                      ariaLabel={`Supprimer ${p.pattern}`}
                      confirmMessage={`Supprimer l'expression « ${p.pattern} » ? Cette action est irréversible.`}
                    >
                      Supprimer
                    </ConfirmSubmitButton>
                  </FormulaireAvecRefus>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
