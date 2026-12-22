/**
 * Feuille de LA carte de référence (format large) et de son zoom. Jetons de la charte uniquement (aucun hex).
 * Rendue UNE fois par page : `<style href precedence>` (React la dédoublonne si deux cartes sont sur la page).
 *
 * Trois formats, selon la largeur du CONTENEUR de la carte (jamais celle de l'écran) :
 * - étroit (moins de 600 px) : compteurs en ligne au-dessus, carte sur toute la largeur, commandes en bas à droite ;
 * - moyen (600 à 899 px) : même ordre, carte au ratio 4/3 ;
 * - large (900 px et plus) : un panneau au ratio 16/9, la France à droite sur toute la hauteur, les compteurs,
 *   la légende et les liens à gauche DANS le panneau. La zone de zoom est le panneau entier.
 *
 * Zoom : l'îlot écrit `transform` et `--z` (le zoom) sur le calque `[data-cadre-carte]`. Tout ce qui doit garder
 * sa taille à l'écran se contre-met à l'échelle ici, en CSS (`1 / var(--z)`) : contour, trame de points, repères,
 * points des personnes, pastilles, noms de villes. Aucun JavaScript par image hors de ces deux écritures.
 */
export const HREF_FEUILLE_CARTE = "carte-reference-v2";

export const CSS_CARTE_REFERENCE = `
@property --gx{syntax:"<number>";inherits:false;initial-value:0}
@property --gy{syntax:"<number>";inherits:false;initial-value:0}
@property --ox{syntax:"<length>";inherits:false;initial-value:0px}
@property --oy{syntax:"<length>";inherits:false;initial-value:0px}
.cfu{container:cfu/inline-size;margin:0 auto;width:100%;max-width:80rem;--cfu-fond:var(--color-mocha)}
.cfu[data-fond="transparent"]{--cfu-fond:var(--cfu-fond-page,var(--color-ink))}
.cfu-pan{position:relative;color:var(--color-mocha-fg);border-radius:1.75rem;isolation:isolate}
.cfu[data-fond="panneau"] .cfu-pan{background:var(--cfu-fond)}
.cfu-pan:has([data-zoome]){overflow:hidden}
.cfu-vue{position:relative;display:grid;grid-template-columns:minmax(0,1fr)}
.cfu-haut{position:relative;z-index:2;padding:1.25rem 1rem .25rem}
.cfu-bas{position:relative;z-index:2;padding:.25rem 1rem 1.25rem}
.cfu-scene{position:relative;z-index:0;width:100%;height:calc(96.2cqw + 4rem);border-radius:inherit}
[data-zone-carte]{touch-action:pan-x pan-y}
[data-zone-carte][data-zoome]{overflow:hidden;cursor:grab}
[data-zone-carte][data-glisse]{cursor:grabbing;user-select:none}
.cfu-calque{position:absolute;left:0;top:0;width:100%;aspect-ratio:1000/962;container:carte/inline-size}
[data-cadre-carte]{transform-origin:0 0}
[data-cadre-carte]>svg.fr{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.cfu-dessin{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:none;overflow:visible}
.cfu-contour{stroke-width:calc(2.25px / var(--z,1))}
.cfu-grain{r:calc(2.2px / var(--z,1))}
.cfu-calque [data-repere],.cfu-epingle{transform-box:fill-box;transform:scale(calc(1 / var(--z,1)))}
.cfu-calque [data-repere]{transform-origin:center}
.cfu-epingle{transform-origin:50% 100%}
.cfu-ancre{position:absolute;width:0;height:0;scale:calc(1 / var(--z,1))}
.cfu-ici{position:absolute;bottom:calc(6.8cqw + .5rem);left:0;white-space:nowrap;border-radius:999px;background:var(--s,var(--color-pep-or));color:var(--color-fg);font-size:.9375rem;font-weight:800;line-height:1.2;padding:.2rem .65rem;pointer-events:none}
.cfu-simple .cfu-pan{padding:1.5rem}
.cfu-simple .cfu-scene{height:auto;aspect-ratio:1000/962;margin:0 auto}
.cfu-simple[data-taille="petite"] .cfu-scene{max-width:22rem}
.cfu-simple[data-taille="moyenne"] .cfu-scene{max-width:35rem}
.cfu-simple[data-taille="grande"] .cfu-scene{max-width:40rem}
@container cfu (min-width:640px){.cfu-simple .cfu-pan{padding:2.5rem}}
.cfu-compteurs dd{font-size:clamp(2.75rem,1.6rem + 6cqw,5.5rem)}
.cfu-legende{margin:.75rem 0;display:grid;gap:.5rem;list-style:none;padding:0;font-size:1rem;font-weight:700;line-height:1.25}
.cfu-legende li{display:flex;align-items:center;gap:.7rem}
.cfu .cfu-om{margin:.75rem 0 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem;list-style:none;padding:0}
.cfu .cfu-om .cfu-om-nom{display:block;text-align:center;font-size:.8125rem;font-weight:700;line-height:1.15}
.cfu .cfu-om svg{width:100%;max-width:5rem;height:auto;margin:0 auto}
.cfu.cpers .cpers-om .pt.omr{--px:var(--pc3,50)}
.cfu-listes{position:relative;z-index:3;border-top:1px solid color-mix(in srgb,var(--color-mocha-fg) 16%,transparent);border-radius:0 0 1.75rem 1.75rem}
.cfu-listes>summary{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:3.25rem;padding:.5rem 1rem;cursor:pointer;font-weight:800;font-size:1rem;list-style:none;color:var(--color-mocha-fg);border-radius:inherit}
.cfu-listes>summary::-webkit-details-marker{display:none}
.cfu-listes>summary::after{content:"";flex:none;width:.6rem;height:.6rem;border-right:2.5px solid currentColor;border-bottom:2.5px solid currentColor;rotate:45deg;translate:0 -.15rem;transition:rotate .2s}
.cfu-listes[open]>summary::after{rotate:-135deg;translate:0 .15rem}
.cfu-listes>summary:focus-visible{outline:3px solid var(--color-pep-safran);outline-offset:-3px}
.cfu-listes-in{padding:0 1rem 1.25rem}
.cfu-titre-liste{margin:.75rem 0 0;font-size:.875rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--color-mocha-fg-muted)}
@container cfu (min-width:480px){
.cfu .cfu-om{grid-template-columns:repeat(5,minmax(0,1fr))}
.cfu.cpers .cpers-om .pt.omr{--px:var(--pc5,50)}
}
@container cfu (min-width:600px){
.cfu-haut{padding:1.75rem 1.75rem .5rem}
.cfu-bas{padding:.5rem 1.75rem 1.75rem}
.cfu-scene{height:75cqw}
.cfu-calque{left:0;right:0;top:0;bottom:0;margin:auto;width:auto;height:100%}
.cfu-legende{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:1.5rem}
.cfu-listes>summary{padding:.5rem 1.75rem}
.cfu-listes-in{padding:0 1.75rem 1.5rem}
}
@container cfu (min-width:900px){
.cfu-vue{grid-template-columns:36% minmax(0,1fr);grid-template-rows:auto 1fr;min-height:56.25cqw}
.cfu-vue::before{content:"";position:absolute;z-index:1;inset:0 auto 0 0;width:44%;border-radius:1.75rem 0 0 0;background:linear-gradient(90deg,var(--cfu-fond) 0,var(--cfu-fond) 74%,transparent);pointer-events:none}
.cfu-vue:last-child::before{border-radius:1.75rem 0 0 1.75rem}
.cfu-haut{grid-column:1;grid-row:1;padding:2.25rem 0 0 2.25rem}
.cfu-bas{grid-column:1;grid-row:2;padding:.25rem 0 1.75rem 2.25rem;display:flex;flex-direction:column}
.cfu .cfu-om{margin-top:auto;padding-top:.75rem}
.cfu-scene{position:absolute;inset:0;height:auto}
.cfu-calque{left:auto;right:8.5%;top:0;bottom:0;margin:auto 0;width:auto;height:min(93%,52cqw)}
.cfu-legende{grid-template-columns:minmax(0,1fr);margin:1.75rem 0 .5rem}
.cfu .cfu-om{grid-template-columns:repeat(3,minmax(0,1fr));max-width:19rem}
.cfu.cpers .cpers-om .pt.omr{--px:var(--pc3,50)}
.cfu-listes>summary{padding:.5rem 2.25rem}
.cfu-listes-in{padding:0 2.25rem 1.75rem}
}
@container cfu (min-width:1100px){
.cfu-haut{padding:2.75rem 0 0 2.75rem}
.cfu-bas{padding:.25rem 0 2.25rem 2.75rem}
.cfu-legende{font-size:1.125rem;margin:2rem 0 .75rem}
.cfu-listes>summary{padding:.5rem 2.75rem}
.cfu-listes-in{padding:0 2.75rem 2rem}
}
[data-zoome] .pt{scale:calc(1 / var(--z,1))}
[data-zoome] .pt[data-point]{transform:translate(calc(var(--gx) * var(--kz,1) * 1px + var(--ox)),calc(var(--gy) * var(--kz,1) * 1px + var(--oy)));transition:--gx .25s cubic-bezier(.2,.7,.2,1),--gy .25s cubic-bezier(.2,.7,.2,1),--ox .25s cubic-bezier(.2,.7,.2,1),--oy .25s cubic-bezier(.2,.7,.2,1),opacity .2s,visibility 0s}
[data-zoome] .pt[data-point][data-fondu]{opacity:0;visibility:hidden;pointer-events:none;transition:--gx .25s,--gy .25s,--ox .25s,--oy .25s,opacity .2s,visibility 0s .2s}
[data-zoome] .couronne,[data-zoome] .cluster,[data-zoome] .lyl,[data-zoome] .bulle2,[data-zoome] .pt[data-role="all"]:not([data-siege]),[data-zoome] .pt .vl,[data-zoome] .cfu-ici{opacity:0;visibility:hidden;pointer-events:none}
[data-zone-carte][data-zoome] .pt.ly{display:block}
[data-nom-masque]{visibility:hidden}
[data-zoome] .couche{z-index:1;pointer-events:none}
[data-zoome] .couche .pt{pointer-events:auto}
.cfu-plan{position:absolute;inset:0;pointer-events:none;z-index:0}
.cfu-disque{position:absolute;left:0;top:0;translate:-50% -50%;width:var(--d);height:var(--d);border-radius:50%;background:var(--color-ink);border:2px solid var(--color-mocha-fg);box-shadow:0 10px 18px -6px color-mix(in srgb,var(--color-ink) 60%,transparent);animation:cfu-nait .25s cubic-bezier(.2,.7,.2,1) both}
.cfu-disque b{position:absolute;right:-9px;top:-9px;min-width:26px;height:26px;padding:0 4px;border-radius:999px;background:var(--color-pep-safran);color:var(--color-ink);font-size:.875rem;font-weight:800;line-height:1;display:grid;place-items:center;border:2px solid var(--color-mocha-fg)}
.cfu-pastille{position:absolute;left:0;top:0;translate:-50% -50%;pointer-events:auto;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;border:3px solid var(--color-mocha-fg);background:var(--color-ink);color:var(--color-paper);font-size:1rem;font-weight:800;line-height:1;text-decoration:none;cursor:pointer;font-variant-numeric:tabular-nums;animation:cfu-nait .25s cubic-bezier(.2,.7,.2,1) both}
.cfu-pastille:focus-visible{outline:3px solid var(--color-pep-safran);outline-offset:2px}
.cfu-sortant{animation:cfu-meurt .22s ease-in both;pointer-events:none}
.cfu-nom{position:absolute;white-space:nowrap;border-radius:999px;background:color-mix(in srgb,var(--color-ink) 88%,transparent);color:var(--color-mocha-fg);font-size:.75rem;font-weight:800;line-height:1.1;padding:4px 8px;pointer-events:none;animation:cfu-parait .25s ease-out both}
.cfu-nom[data-cote="d"]{left:var(--e);top:0;translate:0 -50%}
.cfu-nom[data-cote="g"]{right:var(--e);top:0;translate:0 -50%}
.cfu-nom[data-cote="b"]{left:0;top:var(--e);translate:-50% 0}
.cfu-nom[data-cote="h"]{left:0;bottom:var(--e);translate:-50% 0}
.cfu-nom[data-genre="siege"]{background:var(--color-terracotta-on-mocha);color:var(--color-ink)}
.cfu-repere-ville{position:absolute;left:-3.5px;top:-3.5px;width:7px;height:7px;border-radius:50%;background:var(--color-carte-creme);box-shadow:0 0 0 2px var(--color-ink);animation:cfu-parait .25s ease-out both}
@keyframes cfu-nait{from{opacity:0;transform:translate(var(--dex,0px),var(--dey,0px)) scale(.6)}}
@keyframes cfu-meurt{to{opacity:0;transform:translate(var(--dex,0px),var(--dey,0px)) scale(.6)}}
@keyframes cfu-parait{from{opacity:0}}
.cfu-cmd{position:absolute;right:.75rem;bottom:.75rem;z-index:6;display:flex;flex-direction:column;align-items:center;gap:.4rem;animation:cfu-parait .2s ease-out both}
.cfu-btn{position:relative;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;border:2px solid var(--color-mocha-fg);background:var(--color-ink);color:var(--color-paper);font-size:1.5rem;font-weight:800;line-height:1;cursor:pointer;padding:0;font-family:inherit}
.cfu-btn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
.cfu-btn:hover:not(:disabled){background:var(--color-mocha-soft)}
.cfu-btn:disabled{opacity:.38;cursor:not-allowed}
.cfu-btn:focus-visible{outline:3px solid var(--color-pep-safran);outline-offset:2px}
.cfu-btn::after{content:attr(data-bulle);position:absolute;right:calc(100% + .5rem);top:50%;translate:0 -50%;white-space:nowrap;border-radius:.5rem;background:var(--color-ink);color:var(--color-paper);font-size:.8125rem;font-weight:700;line-height:1;padding:.4rem .6rem;opacity:0;pointer-events:none;transition:opacity .15s}
.cfu-btn:focus-visible::after{opacity:1}
@media (hover:hover){.cfu-btn:hover::after{opacity:1}}
.cfu-niv{min-width:44px;border-radius:999px;background:color-mix(in srgb,var(--color-ink) 82%,transparent);color:var(--color-mocha-fg);font-size:.8125rem;font-weight:800;line-height:1;padding:.35rem .5rem;text-align:center;font-variant-numeric:tabular-nums}
/* Carte du hub : le cadre EST la carte, la Corse occupe le bas à droite ; les commandes vont côté océan. */
.carte[data-zone-carte] .cfu-cmd{right:auto;left:.75rem}
.carte[data-zone-carte] .cfu-btn::after{right:auto;left:calc(100% + .5rem)}
@container cfu (max-width:599px){
.cfu-cmd{flex-direction:row}
.cfu-btn::after{right:auto;left:50%;top:auto;bottom:calc(100% + .5rem);translate:-50% 0}
}
.cfu-voile{position:absolute;inset:0;z-index:5;display:grid;place-items:center;padding:1rem;border-radius:inherit;background:color-mix(in srgb,var(--color-ink) 42%,transparent);opacity:0;pointer-events:none;transition:opacity .2s}
.cfu-voile[data-visible]{opacity:1}
.cfu-voile span{border-radius:999px;background:var(--color-ink);color:var(--color-paper);font-size:1rem;font-weight:800;line-height:1.2;padding:.75rem 1.15rem;text-align:center;box-shadow:0 12px 28px -10px var(--color-ink)}
@media (prefers-reduced-motion:reduce){
[data-zoome] .pt[data-point],[data-zoome] .pt[data-point][data-fondu]{transition:none}
.cfu-disque,.cfu-pastille,.cfu-sortant,.cfu-nom,.cfu-repere-ville,.cfu-cmd{animation:none}
.cfu-voile,.cfu-btn::after,.cfu-listes>summary::after{transition:none}
}
`;
