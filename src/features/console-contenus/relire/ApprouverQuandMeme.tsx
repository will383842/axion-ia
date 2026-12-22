// « Approuver quand même » (C52) : approuve ET publie en ignorant la porte qualité (forme ET fond).
// Une seule confirmation, dans la page (un <details>, pas de window.confirm). Visible dès que la fiche
// porte un refus (retenue de la porte, note sous le seuil) ou qu'une approbation vient d'être refusée.

import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { approuverEnForcantDepuisConsole } from "./actions";
import type { FicheARelire } from "./donnees";
import type { MessageRelire } from "./message";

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
}: {
  fiche: Pick<FicheARelire, "reviewId" | "titre" | "empreinte">;
}) {
  if (!fiche.reviewId) return null;
  return (
    <details className="cc-menu-plus cc-relire-modifs">
      <summary className="cc-btn cc-btn-n cc-sm cc-relire-btn">
        Approuver quand même<span className="cc-sr"> « {fiche.titre} »</span>
      </summary>
      <form action={approuverEnForcantDepuisConsole} className="cc-relire-ecarter">
        <input type="hidden" name="id" value={fiche.reviewId} />
        {fiche.empreinte ? (
          <input type="hidden" name="empreinteTexte" value={fiche.empreinte} />
        ) : null}
        <p>
          Cet article sera publié tout de suite, sans tenir compte de la porte qualité (ni la forme,
          ni le fond). Seuls les interdits de publication de la marque restent bloquants. Votre nom
          et la date sont notés sur la fiche.
        </p>
        <SubmitButton
          className="cc-btn cc-btn-p cc-sm cc-relire-btn"
          pendingLabel="Publication…"
          ariaLabel={`Approuver quand même « ${fiche.titre} »`}
        >
          Oui, approuver et publier
        </SubmitButton>
      </form>
    </details>
  );
}
