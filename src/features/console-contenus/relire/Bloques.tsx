// Fiches en attente SOUS le seuil de qualité (lot L2 de F156), section `#bloques`.
// Pas d'« Approuver » ici : `approveReview` le refuserait de toute façon. On peut lire pourquoi,
// ou écarter la fiche (motif obligatoire, confirmation). Aucune action de masse.

import Link from "next/link";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { cleFiche, lienFiche } from "../liens";
import { ecarterDepuisConsole } from "./actions";
import type { FicheARelire } from "./donnees";
import { Meta, Note } from "./Liste";

export function Bloques({
  adminPrefix,
  fiches,
  seuil,
  maintenant,
  peutEcrire,
}: {
  adminPrefix: string;
  fiches: ReadonlyArray<FicheARelire>;
  seuil: number;
  maintenant: Date;
  peutEcrire: boolean;
}) {
  return (
    <section id="bloques" aria-labelledby="titre-bloques">
      <h2 id="titre-bloques">Bloquées sous le seuil ({fiches.length})</h2>
      <p className="cc-info">
        Ces fiches ont une note inférieure à {seuil}/100. Elles ne peuvent pas être approuvées.
      </p>
      {fiches.length === 0 ? (
        <p className="cc-info">Aucune fiche bloquée.</p>
      ) : (
        <ul className="cc-liste cc-relire-liste">
          {fiches.map((f) => (
            <li key={f.reviewId} className="cc-ligne">
              <Note note={f.note} seuil={seuil} />
              <div>
                <h3>{f.titre}</h3>
                <Meta fiche={f} seuil={seuil} maintenant={maintenant} />
              </div>
              <div className="cc-act">
                <Link
                  className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                  href={lienFiche(adminPrefix, cleFiche("j", f.jobId))}
                >
                  Voir pourquoi<span className="cc-sr"> « {f.titre} »</span>
                </Link>
                {peutEcrire && f.reviewId ? (
                  <form action={ecarterDepuisConsole} className="cc-relire-ecarter">
                    <input type="hidden" name="id" value={f.reviewId} />
                    <label htmlFor={`motif-${f.reviewId}`} className="cc-sr">
                      Motif pour écarter « {f.titre} »
                    </label>
                    <input
                      id={`motif-${f.reviewId}`}
                      name="motif"
                      type="text"
                      required
                      minLength={5}
                      maxLength={500}
                      placeholder="Motif (obligatoire)"
                      className="cc-relire-motif"
                    />
                    <ConfirmSubmitButton
                      className="cc-btn cc-btn-n cc-sm cc-relire-btn"
                      confirmMessage="Écarter cette fiche ? Elle ne sera pas publiée."
                      ariaLabel={`Écarter « ${f.titre} »`}
                    >
                      Écarter
                    </ConfirmSubmitButton>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
