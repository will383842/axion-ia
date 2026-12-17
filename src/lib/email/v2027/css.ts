/**
 * Feuille de style du châssis 2027 (lot E0) : mode sombre, mobile, Outlook.
 *
 * Les styles de mise en page sont EN LIGNE (clients de messagerie) ; cette feuille ne porte que ce que
 * le style en ligne ne sait pas dire : `prefers-color-scheme`, les requêtes de largeur, les correctifs Apple.
 *
 * Les classes `ax-*` sont celles de l'ancien châssis (`ax-card`, `ax-recap`, `ax-recap-muted`, `ax-pied`,
 * `ax-cta`) : les CORPS des gabarits, qu'on ne touche pas, y font référence. Le mode sombre cible les
 * descendants de la carte en `!important`, ce qui prime sur les styles en ligne des corps.
 *
 * ⛔ Aucun bleu. Les couleurs viennent de `jetons.ts`.
 */
import { COULEURS, SOMBRE, TAILLES } from "./jetons";

export const CSS_CHASSIS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
body { margin:0; padding:0; width:100% !important; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
table { border-collapse:separate; border-spacing:0; mso-table-lspace:0; mso-table-rspace:0; }
img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }
a { color:${COULEURS.brique}; }
a[x-apple-data-detectors] { color:inherit !important; text-decoration:none !important; }
u + #body a { color:inherit; }
/* Les liens du corps des gabarits posent leur couleur en ligne (certains gardent le bleu par défaut de la
   bibliothèque d'e-mail) : la carte les remet à la couleur de marque. Jamais de bleu à l'écran. */
.ax-card a:not(.ax-cta) { color:${COULEURS.brique} !important; }
@media screen and (min-width:481px) {
  .ax-card { padding:36px 40px !important; }
}
@media screen and (max-width:420px) {
  .rk, .rv { display:block !important; width:100% !important; padding:2px 0 !important; }
  .rk { padding-top:8px !important; }
  .ax-card { padding:24px 16px !important; }
  .ax-title { font-size:${TAILLES.titreMobile}px !important; }
  .gutter { padding-left:8px !important; padding-right:8px !important; }
}
@media (prefers-color-scheme: dark) {
  .ax-body, .bg-page { background-color:${SOMBRE.page} !important; }
  .ax-card { background-color:${SOMBRE.carte} !important; border-color:${SOMBRE.trait} !important; }
  .ax-card p, .ax-card li, .ax-card td, .ax-card span, .ax-card strong, .ax-card em { color:${SOMBRE.texte} !important; }
  .ax-card h1, .ax-card h2, .ax-card h3 { color:${SOMBRE.texte} !important; }
  .ax-card a { color:${SOMBRE.lien} !important; }
  /* Même spécificité que la règle claire (pseudo-classe not) et placée après elle : sinon le brique reste sur fond mocha. */
  .ax-card a:not(.ax-cta) { color:${SOMBRE.lien} !important; }
  .ax-card a.ax-cta, .ax-card a.ax-cta span { color:${COULEURS.surBrique} !important; background-color:${COULEURS.brique} !important; }
  .ax-card .ax-num { background-color:${COULEURS.brique} !important; color:${COULEURS.surBrique} !important; }
  .ax-card .ax-muted, .ax-card .ax-muted span { color:${SOMBRE.texteDoux} !important; }
  .ax-card hr, .ax-card .rule { border-color:${SOMBRE.trait} !important; }
  .ax-card .ax-bloc, .ax-card .ax-recap, .ax-card .ax-trust { background-color:${SOMBRE.bloc} !important; border-color:${SOMBRE.trait} !important; }
  .ax-card .ax-recap-muted { color:${SOMBRE.texteDoux} !important; }
  .ax-card .ax-chip, .ax-card .ax-chip span { background-color:${SOMBRE.bloc} !important; color:${SOMBRE.lien} !important; }
  .ax-pied p, .ax-pied span, .ax-pied td { color:${SOMBRE.texteDoux} !important; }
  .ax-pied a { color:${SOMBRE.lien} !important; }
}
[data-ogsc] .ax-card p, [data-ogsc] .ax-card td, [data-ogsc] .ax-card span { color:${SOMBRE.texte} !important; }
[data-ogsc] .ax-card a:not(.ax-cta) { color:${SOMBRE.lien} !important; }
[data-ogsb] .ax-card { background-color:${SOMBRE.carte} !important; }
[data-ogsb] .ax-body { background-color:${SOMBRE.page} !important; }
`;
