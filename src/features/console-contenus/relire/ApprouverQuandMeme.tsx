// « Approuver quand même » (C52) : approuve ET publie en ignorant la porte qualité (forme ET fond).
// Une seule confirmation, dans la page (un <details>, pas de window.confirm). Visible dès que la fiche
// porte un refus (retenue de la porte, note sous le seuil) ou qu'une approbation vient d'être refusée.

import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import {
  MESSAGE_MOTIF_FORCAGE,
  MOTIF_FORCAGE_MAX,
  MOTIF_FORCAGE_MIN,
} from "@/server/content-gen/approbation-forcee";
import { approuverEnForcantDepuisConsole } from "./actions";
import type { FicheARelire } from "./donnees";
import { NOTE_DELAI_PUBLICATION, type MessageRelire } from "./message";

/** Vrai si la ligne porte un refus : retenue de la porte, ou refus de la dernière décision sur cette fiche. */
export function ficheAUnRefus(
  fiche: Pick<FicheARelire, "reviewId" | "retenuePorte">,
  message: MessageRelire | null | undefined,
  force = false,
): boolean {
  if (!fiche.reviewId) return false;
  if (force || fiche.retenuePorte) return true;
  return !!message && !message.ok && message.id === fiche.reviewId;
}

export function ApprouverQuandMeme({
  fiche,
  superAdmin = false,
}: {
  fiche: Pick<FicheARelire, "reviewId" | "titre" | "empreinte" | "problemes">;
  /** super_admin : « Publier quand même », qui passe aussi les interdits (dérogation). */
  superAdmin?: boolean;
}) {
  if (!fiche.reviewId) return null;
  const libelle = superAdmin ? "Publier quand même" : "Approuver quand même";
  return (
    <details className="cc-menu-plus cc-relire-modifs">
      <summary className="cc-btn cc-btn-n cc-sm cc-relire-btn">
        {libelle}
        <span className="cc-sr"> « {fiche.titre} »</span>
      </summary>
      <form action={approuverEnForcantDepuisConsole} className="cc-relire-ecarter">
        <input type="hidden" name="id" value={fiche.reviewId} />
        {fiche.empreinte ? (
          <input type="hidden" name="empreinteTexte" value={fiche.empreinte} />
        ) : null}
        {superAdmin ? (
          <>
            <input type="hidden" name="derogation" value="oui" />
            <p>
              Publie l&apos;article quel que soit le résultat des contrôles. Restent refusés : un
              texte absent ou en cours de réécriture, un texte changé depuis cet affichage, une
              fiche déjà traitée. Votre identité, la date, votre motif et les problèmes sont
              enregistrés.
            </p>
            {fiche.problemes === undefined ? (
              <p>Contrôle impossible à lire : problèmes du texte.</p>
            ) : fiche.problemes.length > 0 ? (
              <ul>
                {fiche.problemes.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : (
              <p>Aucun problème relevé sur ce texte.</p>
            )}
          </>
        ) : (
          <p>
            Cet article sera publié tout de suite, sans tenir compte de la porte qualité (ni la
            forme, ni le fond). Les interdits de publication de la marque et les faits contredits
            restent bloquants. Votre nom, la date et votre motif sont notés au journal.
          </p>
        )}
        <label htmlFor={`motif-forcage-${fiche.reviewId}`}>Pourquoi publier quand même ?</label>
        <textarea
          id={`motif-forcage-${fiche.reviewId}`}
          name="motifForcage"
          required
          minLength={MOTIF_FORCAGE_MIN}
          maxLength={MOTIF_FORCAGE_MAX}
          rows={3}
          title={MESSAGE_MOTIF_FORCAGE}
          placeholder={`Motif (obligatoire, ${MOTIF_FORCAGE_MIN} à ${MOTIF_FORCAGE_MAX} caractères)`}
          className="cc-relire-motif"
        />
        {superAdmin ? (
          <label>
            <input type="checkbox" name="confirme" value="oui" required /> J&apos;ai lu ces points,
            je publie quand même
          </label>
        ) : null}
        <SubmitButton
          className="cc-btn cc-btn-p cc-sm cc-relire-btn"
          pendingLabel="Publication…"
          ariaLabel={`${libelle} « ${fiche.titre} »`}
        >
          {superAdmin ? "Publier quand même" : "Oui, approuver et publier"}
        </SubmitButton>
        {superAdmin ? <p>{NOTE_DELAI_PUBLICATION}</p> : null}
      </form>
    </details>
  );
}
