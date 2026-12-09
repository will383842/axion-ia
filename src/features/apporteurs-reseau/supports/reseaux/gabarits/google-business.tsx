/**
 * Google Business : trois images SANS AUCUN TEXTE, SANS URL, SANS LOGO (règle « sans texte ajouté » de Google ;
 * une fiche refusée coûte plus qu'une image sobre — plan § 4.6, § 8.6). Photo publique de la personne dans le
 * double anneau (ou le double liseré d'arche) aux deux couleurs de la famille (prune + or, vert + anis), sur fond
 * crème teinté, avec soleil, arche et pastilles de la charte. En mode contrôle (plan § 9.3), le décor est masqué :
 * le rendu est entièrement blanc.
 */
import { Arche, Disque, PhotoArche, PhotoRonde, Racine, Soleil, famille } from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

/** Gabarit « logo » 720 × 720 : photo ronde, double anneau, coins en aplat de la famille (Google rogne en rond). */
function gbpLogo(ctx: ContexteGabarit) {
  const f = famille(ctx);
  const { largeur, hauteur } = ctx.spec;
  const decor = (
    <>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          top: 0,
          width: largeur,
          height: hauteur,
          background: f.fond,
        }}
      />
      {Soleil(ctx, -60, -60, 840)}
      {PhotoRonde(ctx, 20, 20, 680, 26, 16)}
    </>
  );
  return Racine(ctx, "famille", decor, null);
}

/** Couverture 1080 × 608 : fond crème, soleil, arches de la famille à gauche, photo en arche à droite. */
function gbpCouverture(ctx: ContexteGabarit) {
  const f = famille(ctx);
  const decor = (
    <>
      {Soleil(ctx, -240, -120, 700)}
      {Arche(90, 250, 330, 358, f.base)}
      {Arche(126, 290, 258, 318, f.paleSecond)}
      {Arche(190, 380, 130, 228, f.second)}
      {Disque(470, 90, 52, f.second)}
      {Disque(500, 470, 34, f.base)}
      {Disque(60, 90, 30, f.claire)}
      {PhotoArche(ctx, 580, 50, 440, 558)}
    </>
  );
  return Racine(ctx, "famille", decor, null);
}

/** Photo 1200 × 900 (4:3) : photo publique en cadre arrondi à double liseré, sur fond crème de la famille. */
function gbpPhoto(ctx: ContexteGabarit) {
  const f = famille(ctx);
  const decor = (
    <>
      {Soleil(ctx, 820, -260, 640)}
      {Disque(30, 800, 60, f.second)}
      {Disque(1120, 60, 40, f.base)}
      {Disque(1110, 820, 36, f.claire)}
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 60,
          top: 60,
          width: 1080,
          height: 780,
          borderRadius: 48,
          background: f.base,
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 18,
            top: 18,
            width: 1044,
            height: 744,
            borderRadius: 34,
            background: f.second,
          }}
        />
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 30,
            top: 30,
            width: 1020,
            height: 720,
            borderRadius: 24,
            overflow: "hidden",
          }}
        >
          {ctx.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- image satori (SVG), pas du HTML
            <img alt="" src={ctx.photo} width={1020} height={720} style={{ objectFit: "cover" }} />
          ) : null}
        </div>
      </div>
    </>
  );
  return Racine(ctx, "famille", decor, null);
}

export const GABARITS_GOOGLE_BUSINESS: RegistreGabarits = {
  "gbp-logo": gbpLogo,
  "gbp-couverture": gbpCouverture,
  "gbp-photo": gbpPhoto,
};
