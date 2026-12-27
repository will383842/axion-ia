// Fiches en attente SOUS le seuil de qualité (lot L2 de F156), section `#bloques` ; pour le
// super_admin, aussi les fiches dont le job est en quarantaine.
// Pas d'« Approuver » ordinaire ici : `approveReview` le refuserait. On lit pourquoi (sur place), on peut
// « Approuver quand même » (C52, une confirmation) ou écarter la fiche (motif obligatoire, confirmation). Aucune action de masse.
// Pas de bouton « Réécrire » (présent sur la maquette) : la seule action de régénération du dépôt,
// `regenerateArticle(articleId)`, vise un article DÉJÀ publié ; une fiche bloquée n'a qu'un job et une
// revue, pas d'article. On ne l'invente pas : à brancher quand une action serveur existera pour un job.

import Link from "next/link";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { cleFiche, lienFiche } from "../liens";
import { ecarterDepuisConsole } from "./actions";
import { ApprouverQuandMeme } from "./ApprouverQuandMeme";
import type { FicheARelire } from "./donnees";
import { Meta, Note, RefusFiche } from "./Liste";
import { retenueLisible, type MessageRelire } from "./message";

export function Bloques({
  adminPrefix,
  fiches,
  seuil,
  maintenant,
  peutEcrire,
  superAdmin = false,
  message = null,
}: {
  adminPrefix: string;
  fiches: ReadonlyArray<FicheARelire>;
  seuil: number;
  maintenant: Date;
  peutEcrire: boolean;
  /** « Publier quand même » (super_admin). */
  superAdmin?: boolean;
  /** Retour de la dernière décision : affiché sous la fiche concernée si son id y correspond. */
  message?: MessageRelire | null;
}) {
  return (
    <section id="bloques" aria-labelledby="titre-bloques">
      <h2 id="titre-bloques">
        Bloqués <em>à regarder</em>
      </h2>
      {fiches.length === 0 ? (
        <div className="cc-vide-carte">
          <span className="cc-vide-ico" aria-hidden="true">
            ✓
          </span>
          <span className="cc-vide-txt">Rien de bloqué pour le moment</span>
        </div>
      ) : (
        <ul className="cc-liste cc-relire-liste">
          {fiches.map((f) => (
            <li
              key={f.jobId}
              id={f.reviewId ? `fiche-${f.reviewId}` : undefined}
              className="cc-ligne"
            >
              <Note note={f.note} seuil={seuil} />
              <div>
                <h3 className="cc-une-ligne" title={f.titre}>
                  {f.titre}
                </h3>
                <Meta
                  fiche={f}
                  maintenant={maintenant}
                  bloque
                  motif={f.quarantaine ?? `note sous le seuil de ${seuil}/100`}
                />
                {f.retenuePorte ? (
                  <p className="cc-relire-porte">{retenueLisible(f.retenuePorte)}</p>
                ) : null}
              </div>
              <div className="cc-act">
                <details className="cc-menu-plus cc-relire-modifs">
                  <summary className="cc-btn cc-btn-s cc-sm cc-relire-btn">
                    Voir pourquoi<span className="cc-sr"> « {f.titre} »</span>
                  </summary>
                  <p className="cc-relire-pourquoi">
                    {f.quarantaine
                      ? "Le contrôle qualité a rejeté ce texte : il est en quarantaine."
                      : f.retenuePorte
                        ? retenueLisible(f.retenuePorte)
                        : `La note qualité (${f.note ?? "inconnue"}/100) est sous le seuil de ${seuil}/100.`}
                  </p>
                  <Link
                    className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                    href={lienFiche(adminPrefix, cleFiche("j", f.jobId))}
                  >
                    Lire le texte<span className="cc-sr"> « {f.titre} »</span>
                  </Link>
                </details>
                {peutEcrire ? <ApprouverQuandMeme fiche={f} superAdmin={superAdmin} /> : null}
                {peutEcrire && f.reviewId ? (
                  <details className="cc-menu-plus">
                    <summary className="cc-btn cc-btn-n cc-sm cc-relire-btn">
                      Écarter<span className="cc-sr"> « {f.titre} »</span>
                    </summary>
                    <form action={ecarterDepuisConsole} className="cc-relire-ecarter">
                      <input type="hidden" name="id" value={f.reviewId} />
                      <label htmlFor={`motif-${f.reviewId}`}>Motif pour écarter cette fiche</label>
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
                  </details>
                ) : null}
                <RefusFiche message={message} reviewId={f.reviewId} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
