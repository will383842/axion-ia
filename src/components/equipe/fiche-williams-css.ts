/**
 * Compléments de feuille propres à la page de Williams (maquette `gabarit/v10b`) : tuiles du héros,
 * tampon rond, carte de la zone, barre mobile. Rendue en ligne après `CSS_FICHE_V4` ; jetons de la
 * charte seulement (aucun hex). Zéro JavaScript.
 */
export const CSS_WILLIAMS =
  "@media(min-width:600px){.fv4 .arche.plein .portrait-photo{height:auto;aspect-ratio:4/5}}" +
  ".fv4 .tl{display:none}" +
  ".fv4 .stamp{position:absolute;z-index:4;right:2px;top:70px;width:72px;height:auto}" +
  ".fv4 .stamp .sb{fill:var(--t)}.fv4 .stamp .sc{fill:var(--e)}.fv4 .stamp .sp{fill:none;stroke:var(--t);stroke-width:3;stroke-linecap:round;stroke-linejoin:round}" +
  ".fv4 .stamp .sn{fill:none}.fv4 .stamp text{fill:var(--color-paper);font-size:9.6px;font-weight:800}" +
  "@media(min-width:768px){.fv4 .stamp{width:104px;right:-3%;top:150px}}" +
  "@media(prefers-reduced-motion:no-preference){.fv4 .stamp{animation:tourne 20s linear infinite}}" +
  "@media(min-width:1180px){.fv4 .stamp{left:-34px;right:auto;top:26px;width:104px}" +
  ".fv4 .tl{display:flex;flex-direction:column;justify-content:center;align-items:center;min-height:0;padding:14px;border-radius:var(--r);box-shadow:var(--sh);text-align:center}" +
  ".fv4 .t1{grid-column:2;grid-row:1;background:var(--f);color:var(--e)}" +
  ".fv4 .t1 svg{flex:1 1 0;min-height:0;width:100%;height:0}" +
  ".fv4 .t1 span{margin-top:6px;font-size:.9375rem;font-weight:800}" +
  ".fv4 .t2{grid-column:2;grid-row:2;background:var(--t);color:var(--color-paper)}" +
  ".fv4 .t2 b{font-size:clamp(3.5rem,6vw,5.5rem);font-weight:800;line-height:.85;letter-spacing:-.05em}}" +
  ".fv4 .tl .fs{fill:var(--s)}.fv4 .tl .ft{fill:var(--t)}.fv4 .tl .fi{fill:var(--i,var(--e))}" +
  ".fv4 .cz-fr{display:block;aspect-ratio:auto;padding:16% 9% 7%}" +
  ".fv4 .cz-fr .fz{fill:var(--color-pep-creme-abricot);stroke:var(--color-border);stroke-width:1.5;stroke-linejoin:round}" +
  ".fv4 .cz-fr .fp{fill:var(--t);stroke:var(--f);stroke-width:6}" +
  ".fv4 .cz-fr .pl{position:absolute;left:62%;bottom:20%;padding:6px 12px;border-radius:999px;background:var(--f);color:var(--e);font-size:.9375rem;font-weight:800;white-space:nowrap}" +
  ".fv4 .zl{display:grid;gap:10px;margin-top:20px}.fv4 .zl a{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;padding:10px 4px;border-bottom:2px solid currentColor;font-weight:800;text-decoration:none}" +
  ".fv4 .zl small{display:block;font-weight:600;font-size:var(--fs-small,1rem)}.fv4 .zl svg{width:26px;height:26px;flex:none}" +
  ".fv4 .ctc .ras{display:flex;gap:10px;align-items:flex-start;margin-top:18px;max-width:60ch;font-weight:600}.fv4 .ctc .ras svg{width:22px;height:22px;flex:none}" +
  ".fv4 .ctc .qt2{margin:0;padding:24px;border-radius:var(--r);background:var(--e);color:var(--f);box-shadow:var(--sh)}" +
  ".fv4 .ctc .qt2 blockquote{margin:0;font:italic 600 clamp(1.5rem,1.1rem + 1.6vw,2.25rem)/1.2 var(--serif)}.fv4 .ctc .qt2 figcaption{margin-top:12px;font-weight:700}" +
  ".fv4 .ctc .cg{display:grid;gap:24px}@media(min-width:900px){.fv4 .ctc .cg{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);align-items:center}}" +
  ".fv4 .barre-mobile{position:fixed;inset-inline:0;bottom:0;z-index:40;background:var(--color-paper);border-top:1px solid var(--color-border-strong)}" +
  "@media(min-width:768px){.fv4 .barre-mobile,.fv4 .barre-espace{display:none}}";
