/**
 * Google Business : trois images SANS AUCUN TEXTE, SANS URL, SANS LOGO (règle « sans texte ajouté » de Google ;
 * une fiche refusée coûte plus qu'une image sobre — plan § 4.6, § 8.6). Photo publique de la personne, aplat de
 * la palette (prune pour une collaboratrice, vert pour un collaborateur) et motif d'arche de la charte.
 * En mode contrôle (plan § 9.3), le décor est masqué : le rendu est entièrement blanc.
 */
import { Halo, Photo, Racine } from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

/** Gabarit « logo » : la photo seule, en carré 720 × 720. */
function gbpLogo(ctx: ContexteGabarit) {
  const { largeur, hauteur } = ctx.spec;
  const decor = (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: 0,
        top: 0,
        width: largeur,
        height: hauteur,
      }}
    >
      {Photo(ctx, { x: 0, y: 0, l: largeur, h: hauteur })}
    </div>
  );
  return Racine(ctx, "fort", decor, null);
}

/** Couverture 1080 × 608 : aplat de palette à gauche, arche, photo à droite (x 560 → 1040). */
function gbpCouverture(ctx: ContexteGabarit) {
  const decor = (
    <div
      style={{ display: "flex", position: "absolute", left: 0, top: 0, width: 1080, height: 608 }}
    >
      {Halo(ctx, -120, 300, 520)}
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 120,
          top: 260,
          width: 360,
          height: 348,
          borderRadius: "180px 180px 0 0",
          border: `14px solid ${ctx.jetons.anneau}`,
          borderBottomWidth: 0,
        }}
      />
      {Photo(ctx, { x: 560, y: 60, l: 480, h: 488 })}
    </div>
  );
  return Racine(ctx, "fort", decor, null);
}

/** Photo 1200 × 900 (4:3) : photo publique sur fond ivoire, marge 60. */
function gbpPhoto(ctx: ContexteGabarit) {
  const decor = (
    <div
      style={{ display: "flex", position: "absolute", left: 0, top: 0, width: 1200, height: 900 }}
    >
      {Photo(ctx, { x: 60, y: 60, l: 1080, h: 780 })}
    </div>
  );
  return Racine(ctx, "clair", decor, null);
}

export const GABARITS_GOOGLE_BUSINESS: RegistreGabarits = {
  "gbp-logo": gbpLogo,
  "gbp-couverture": gbpCouverture,
  "gbp-photo": gbpPhoto,
};
