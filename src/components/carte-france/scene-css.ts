/**
 * Feuille de LA carte de référence : le panneau large, la scène (zone de zoom), le calque (dessin + points, seul
 * élément transformé par le zoom), les commandes et les voiles d'aide. Rendue UNE fois par page
 * (`<style href precedence>`, dédoublonnée par React) ; jetons de la charte uniquement, aucun code couleur.
 *
 * Principe du zoom net : le calque reçoit `transform: translate() scale(k)` ; la scène porte `--zk` (= k). Tout ce
 * qui doit garder sa taille à l'écran se contre-met à l'échelle avec `scale: calc(1 / var(--zk))` : points,
 * étiquettes, pastilles, repères, grains de la trame.
 * Contour : 2 px à l'écran par la feuille SEULE (aucun `vector-effect` dans la scène). Son épaisseur, en unités
 * du tracé, vaut 2 px divisés par l'échelle du dessin (hauteur du calque `--hc` / 962, rapport sans unité obtenu
 * par `tan(atan2())`) et par le zoom `--zk`. Ce calcul ne dépend d'aucune règle propre à un moteur.
 * `--dx` / `--dy` (pixels) : léger décalage qui dégage le siège et sépare deux dessins (`ecarter`, zoom-logique).
 * Couleurs, tailles et place des noms et des petites fiches sont fixées ICI, plus fort que les feuilles des pages
 * (classes doublées) : la carte est la même partout, quel que soit le fond ou la feuille qui l'entoure.
 * Écran étroit et tactile : la petite fiche ouverte passe en feuille au bas de l'écran (`:popover-open`, posé par
 * l'îlot) ; la couche supérieure du navigateur l'affranchit des transformations de la carte.
 * Un nom long près du bord, même invisible, n'élargit jamais la page : la scène coupe en largeur (`overflow-x:clip`).
 * Avant l'arrivée de l'îlot, les noms qui pourraient se recouvrir (personnes d'un groupe `.ly`, régions) ne sont pas
 * affichés ; ils sont `aria-hidden`, le nom lu est celui du lien : rien ne change pour un lecteur d'écran.
 * Outre-mer : 2, 3 ou 5 colonnes selon la largeur de la CARTE, jamais moins de 112 px chacune : « Guadeloupe » à
 * 16 px fait 93 px, et 97 px quand le navigateur cale chaque lettre au pixel (runner de la CI). Paliers : 3 colonnes
 * dès 372 px, 5 dès 640 px ; à côté du dessin (900 px), 2 colonnes, puis 3 dès 980 px. Silhouettes : 96 px au plus.
 * `carte-personnes-css` (`--pc2/3/5`) suit les mêmes paliers.
 * Sans JavaScript, `--zk` vaut 1 : le rendu du serveur est la vue d'ensemble.
 */
export const CSS_SCENE = `
.cfu{container:cfu/inline-size;--cfu-fond:var(--color-mocha);margin:0 auto;width:100%;max-width:1280px;color:var(--color-mocha-fg)}
.cfu.cfu[data-fond="panneau"]{background:var(--cfu-fond);border-radius:24px;padding:0;color:var(--color-mocha-fg)}
.cfu :is(.cfu-grille,.cfu-pied){color:var(--color-mocha-fg);font-family:var(--font-sans)}
.cfu[data-fond="transparent"]{--cfu-fond:transparent}
.cfu *,.cfu *::before,.cfu *::after{box-sizing:border-box}
.cfu-grille{position:relative;display:grid;grid-template-columns:minmax(0,1fr);border-radius:inherit}
.cfu[data-pied] .cfu-grille{border-bottom-left-radius:0;border-bottom-right-radius:0}
.cfu-tete{padding:20px 20px 4px}
.cfu-infos{padding:4px 20px 20px}
.cfu-om{padding:4px 12px 20px}
.cfu-om>ul{max-width:37rem;column-gap:4px;grid-template-columns:repeat(2,minmax(0,1fr))}
.cfu-om>ul svg{max-width:6rem}
.cfu-om .cfu-om-nom{width:100%;font-size:1rem;line-height:1.15;overflow-wrap:break-word;hyphens:auto}
.cfu-infos>ul[aria-label]{margin-block:22px}
.cfu .cfu-pied>ul{margin-top:16px}
.cfu-infos:empty,.cfu-tete:empty{display:none}
.cfu-pied{padding:16px 20px 24px;border-top:1px solid color-mix(in srgb,var(--color-mocha-fg) 16%,transparent)}
.cfu[data-fond="transparent"] :is(.cfu-tete,.cfu-infos,.cfu-om,.cfu-pied){padding-inline:0}
.cfu-scene{position:relative;container:cfus/size;overflow-x:clip;aspect-ratio:1/1.08;width:100%;min-width:0;touch-action:pan-x pan-y;-webkit-tap-highlight-color:transparent;user-select:none}
.cfu-scene .fiche{user-select:text}
.cfu-scene[data-zoome]{overflow:hidden;overflow:clip}
.cfu-calque{--m:12px;--bas:56px;--hc:min(calc(100cqh - 2 * var(--m) - var(--bas)),calc((100cqw - 2 * var(--m)) * .962));position:absolute;height:var(--hc);width:calc(var(--hc) * 1000 / 962);left:calc(50cqw - var(--hc) * 500 / 962);top:calc(50cqh - var(--bas) / 2 - var(--hc) / 2);transform-origin:0 0}
.cfu-calque>svg{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:none;overflow:visible}
.cfu-calque .cfu-contour{stroke-width:calc(2px / (tan(atan2(var(--hc),962px)) * var(--zk,1)))}
.cfu-grain{transform:scale(calc(1 / var(--zk,1)))}
.cfu-calque [data-trame]{transition:opacity .2s}
.cfu-scene[data-niveau] [data-trame]{opacity:0}
.cfu-scene[data-niveau="1"] [data-trame="1"],.cfu-scene[data-niveau="2"] [data-trame="2"],.cfu-scene[data-niveau="4"] [data-trame="4"],.cfu-scene[data-niveau="8"] [data-trame="8"]{opacity:1}
.cfu-rep,.cfu-fixe,.cfu-calque .pt,.cfu-calque .lyl{scale:calc(1 / var(--zk,1))}
.cfu-calque .pt{transform:translate(calc(var(--ex,0px) + var(--dx,0px)),calc(var(--ey,0px) + var(--dy,0px)))}
.cfu-calque :is(.couronne,.lyl),.cfu-groupe{transform:translate(var(--dx,0px),var(--dy,0px))}
.cfu-scene .cfu-calque .pt.siege{z-index:2}
.cfu-scene .cfu-calque .siege-halo{inset:4px}
.cfu-fixe{position:absolute;width:0;height:0}
.cfu-scene[data-zoom-pret] .cfu-calque .pt{transition:left .25s ease-out,top .25s ease-out,transform .25s ease-out,opacity .2s,visibility 0s}
.cfu-scene .cfu-calque .pt[data-fondu]{opacity:0;visibility:hidden;pointer-events:none;transition:left .25s ease-out,top .25s ease-out,transform .25s ease-out,opacity .2s,visibility 0s .25s}
.cfu-scene[data-niveau]:not([data-niveau="1"]) :is(.couronne,.lyl,.pt[data-role="all"]:not([data-siege])){opacity:0;visibility:hidden;pointer-events:none}
.cfu-calque :is(.couronne,.lyl){transition:opacity .2s}
.cfu-scene[data-zoom-pret] .cfu-calque :is(.couronne,.lyl){transition:opacity .2s,transform .25s ease-out}
.cfu-calque .couronne{scale:calc(1 / var(--zk,1))}
.cfu-scene .cfu-calque :is(.couronne,.cfu-anneau) b{position:absolute;inset:0;margin:auto;width:20px;height:20px;display:grid;place-items:center;border:0;border-radius:50%;background:var(--color-pep-safran);color:var(--color-ink);font:800 .75rem/1 var(--font-sans)}
.cfu-scene:not([data-niveau]) .pt[data-hors-couronne],.cfu-scene[data-niveau="1"] .pt[data-hors-couronne]{opacity:0;visibility:hidden;pointer-events:none}
.cfu-nom{position:absolute;left:var(--dn,10px);top:-10px;white-space:nowrap;background:color-mix(in srgb,var(--color-ink) 88%,transparent);color:var(--color-mocha-fg);font-weight:800;font-size:.75rem;line-height:1.1;padding:3px 8px;border-radius:999px;pointer-events:none;opacity:0;transition:opacity .2s}
.cfu-nom.g{left:auto;right:var(--dn,10px)}
.cfu-scene .cfu-calque.cfu-calque .vl{font:800 .75rem/1.1 var(--font-sans);padding:3px 8px;color:var(--color-mocha-fg)}
.cfu-nom{--dl:var(--dn,10px)}
.cfu-calque .pt{--dl:calc(var(--sz,26px) / 2 + 4px)}
.cfu-calque .pt.siege{--dl:22px}
.cfu-calque .lyl{--dl:calc(var(--dc,36px) + 5px)}
.cfu-scene .cfu-calque .lyl .vl,.cfu-scene .cfu-groupe .cfu-nom{left:0;right:auto;top:var(--dl);bottom:auto;translate:-50% 0}
.cfu-scene .cfu-calque .siege .vl{left:var(--dl)}
.cfu-scene .cfu-calque.cfu-calque :is(.vl,.cfu-nom)[data-cote="d"]{left:var(--dl);right:auto;top:-10px;bottom:auto;translate:none}
.cfu-scene .cfu-calque.cfu-calque :is(.vl,.cfu-nom)[data-cote="g"]{left:auto;right:var(--dl);top:-10px;bottom:auto;translate:none}
.cfu-scene .cfu-calque.cfu-calque :is(.vl,.cfu-nom)[data-cote="h"]{left:0;right:auto;top:auto;bottom:var(--dl);translate:-50% 0}
.cfu-scene .cfu-calque.cfu-calque :is(.vl,.cfu-nom)[data-cote="hd"]{left:calc(var(--dl) - 4px);right:auto;top:-34px;bottom:auto;translate:none}
.cfu-scene .cfu-calque.cfu-calque :is(.vl,.cfu-nom)[data-cote="b"]{left:0;right:auto;top:var(--dl);bottom:auto;translate:-50% 0}
.cfu-nom[data-vu]{opacity:1}
.cfu-scene[data-zoom-pret] .cfu-calque .vl{display:block;opacity:0;transition:opacity .2s}
.cfu-scene[data-zoom-pret] .cfu-calque .vl[data-vu],.cfu-scene[data-zoom-pret] .cfu-calque .pt:is(:hover,:focus-within) .vl{opacity:1}
.cfu-scene:not([data-zoom-pret]) .cfu-calque .pt:is(.ly,[data-role=region]) .vl{display:none}
.cfu-scene:not([data-zoom-pret]) .cfu-calque .pt.siege .vl{display:block}
.cfu-past{position:absolute;inset:0;pointer-events:none}
.cfu-pastille{position:absolute;left:-22px;top:-22px;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;border:3px solid var(--color-mocha-fg);background:var(--color-ink);color:var(--color-paper);font-weight:800;font-size:1rem;line-height:1;font-family:inherit;text-decoration:none;cursor:pointer;pointer-events:auto;box-shadow:0 8px 16px -6px color-mix(in srgb,var(--color-ink) 70%,transparent)}
.cfu-pastille:focus-visible{outline:3px solid var(--color-pep-safran);outline-offset:2px}
.cfu-groupe{transition:left .25s ease-out,top .25s ease-out,transform .25s ease-out,opacity .2s,visibility 0s}
.cfu-groupe[data-inactif]{opacity:0;visibility:hidden;transition:left .25s ease-out,top .25s ease-out,transform .25s ease-out,opacity .2s,visibility 0s .25s}
.cfu-groupe[data-inactif] .cfu-pastille{pointer-events:none}
.cfu-anneau{position:absolute;translate:-50% -50%;border-radius:50%;background:color-mix(in srgb,var(--color-ink) 82%,transparent);border:2px solid var(--color-mocha-fg);pointer-events:none}
.cfu-ui{position:absolute;inset:0;z-index:20;pointer-events:none;border-radius:inherit}
.cfu-cmd{position:absolute;right:12px;bottom:12px;display:flex;flex-direction:row;align-items:center;gap:8px}
.cfu-niv{min-width:44px;padding:4px 6px;border-radius:999px;background:color-mix(in srgb,var(--color-ink) 82%,transparent);color:var(--color-mocha-fg);font-weight:800;font-size:.875rem;line-height:1.2;font-family:inherit;text-align:center;font-variant-numeric:tabular-nums}
.cfu-btn{pointer-events:auto;position:relative;display:grid;place-items:center;width:44px;height:44px;padding:0;border-radius:50%;border:2px solid var(--color-mocha-fg);background:var(--color-ink);color:var(--color-paper);cursor:pointer;transition:background-color .15s,opacity .15s}
.cfu-btn svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
.cfu-btn:hover:not([aria-disabled="true"]){background:var(--color-mocha-soft)}
.cfu-btn:focus-visible{outline:3px solid var(--color-pep-safran);outline-offset:2px}
.cfu-btn[aria-disabled="true"]{opacity:.38;cursor:default;border-style:dashed}
.cfu-btn .cfu-bulle{display:none;position:absolute;right:calc(100% + 8px);top:50%;translate:0 -50%;white-space:nowrap;padding:5px 9px;border-radius:8px;background:var(--color-ink);color:var(--color-mocha-fg);font-weight:700;font-size:.8125rem;line-height:1.2;font-family:inherit;opacity:0;pointer-events:none;transition:opacity .15s}
.cfu-btn:is(:hover,:focus-visible) .cfu-bulle{opacity:1}
.cfu-voile{position:absolute;left:50%;top:50%;translate:-50% -50%;max-width:calc(100% - 32px);padding:10px 16px;border-radius:999px;background:color-mix(in srgb,var(--color-ink) 90%,transparent);color:var(--color-mocha-fg);font-weight:800;font-size:1rem;line-height:1.25;font-family:inherit;text-align:center;opacity:0;transition:opacity .2s;pointer-events:none}
.cfu-voile[data-vu]{opacity:1}
:is(.cfu,.cfu-scene)[data-zone-zoom][data-zoome]{cursor:grab}
:is(.cfu,.cfu-scene)[data-zone-zoom][data-glisse]{cursor:grabbing;user-select:none}
.cfu-scene .cfu-calque.cfu-calque .pt.pt .fiche{position:absolute;box-sizing:border-box;width:var(--fw,214px);max-width:calc(var(--lv,100cqw) - 16px);left:clamp(8px - var(--xe,calc(var(--px) * 1cqw)),-1 * var(--fw,214px) / 2,var(--lv,100cqw) - var(--fw,214px) - 8px - var(--xe,calc(var(--px) * 1cqw)));right:auto;top:auto;bottom:auto;margin:0;transform:none;translate:none;background:var(--color-mocha-fg);color:var(--color-fg);border-radius:24px;padding:12px 14px 6px;box-shadow:0 28px 50px -18px color-mix(in srgb,var(--color-ink) 80%,transparent)}
.cfu-scene .cfu-calque .fiche .voir{display:block;width:fit-content;padding-block:12px;line-height:20px}
.cfu-scene .cfu-calque.cfu-calque .pt.pt:has(.tact-r:checked) .vl:not([data-vu]){opacity:0}
.cfu-scene .cfu-calque.cfu-calque .pt.pt.dn .fiche{top:24px}
.cfu-scene .cfu-calque.cfu-calque .pt.pt.up .fiche{bottom:24px}
.cfu-scene .cfu-calque.cfu-calque .pt.pt .fiche:popover-open{position:fixed;inset:auto 12px calc(12px + env(safe-area-inset-bottom,0px));width:auto;max-width:416px;height:auto;max-height:70vh;overflow:auto;margin-inline:auto;border:0;padding:16px 60px 12px 18px;font-family:var(--font-sans)}
.cfu-fermer{position:absolute;right:8px;top:8px;width:44px;height:44px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:transparent;color:var(--color-fg);cursor:pointer}
.cfu-fermer svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round}
.cfu-fermer:focus-visible{outline:3px solid var(--color-ink);outline-offset:-2px}
.cfu-hub{aspect-ratio:1/1.08;border-radius:inherit}
@media (min-width:700px){.cfu-hub{aspect-ratio:4/3}.cfu-hub .cfu-calque{--m:20px;--bas:0px}.cfu-hub .cfu-cmd{flex-direction:column;gap:6px;right:16px;bottom:16px}.cfu-hub .cfu-btn .cfu-bulle{display:block}}
@container cfu (min-width:372px){.cfu-om>ul{grid-template-columns:repeat(3,minmax(0,1fr))}}
@container cfu (min-width:600px){
.cfu-scene{aspect-ratio:4/3}
.cfu-cmd{flex-direction:column;gap:6px}
.cfu-btn .cfu-bulle{display:block}
.cfu-tete{padding:28px 32px 4px}
.cfu-infos{padding:4px 32px 12px}
.cfu-om{padding:4px 32px 28px}
.cfu-pied{padding:20px 32px 28px}
.cfu-calque{--m:20px;--bas:0px}
.cfu-cmd{right:16px;bottom:16px}
}
@container cfu (min-width:640px){.cfu-om>ul{grid-template-columns:repeat(5,minmax(0,1fr))}}
@container cfu (min-width:900px){
.cfu-grille{grid-template-columns:minmax(0,38%) minmax(0,1fr);grid-template-rows:auto auto 1fr}
.cfu-scene{grid-column:1/-1;grid-row:1/-1;aspect-ratio:16/9;align-self:stretch;border-radius:inherit}
.cfu-grille:not([data-sans-colonne])::before{content:"";grid-column:1;grid-row:1/-1;z-index:2;width:106%;border-radius:inherit;background:linear-gradient(90deg,var(--cfu-fond) 0 86%,transparent);pointer-events:none}
.cfu-tete,.cfu-infos,.cfu-om{grid-column:1;z-index:3;pointer-events:none}
.cfu-tete{grid-row:1;padding:40px 0 0 40px}
.cfu-infos{grid-row:2;padding:0 0 8px 40px}
.cfu-infos:first-child{padding-top:40px}
.cfu-om{grid-row:3;align-self:end;padding:8px 0 28px 28px}
.cfu-om>ul{max-width:22rem;grid-template-columns:repeat(2,minmax(0,1fr))}
:is(.cfu-tete,.cfu-infos,.cfu-om) :is(a,button,summary,input,label){pointer-events:auto}
.cfu-pied{padding:24px 40px 32px}
.cfu-grille:not([data-sans-colonne]) .cfu-calque{--m:24px;--hc:min(calc(100cqh - 2 * var(--m)),calc(57cqw * .962));left:calc(93cqw - var(--hc) * 1000 / 962)}
.cfu-cmd{right:20px;bottom:20px}
}
@container cfu (min-width:980px){.cfu-om>ul{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (prefers-reduced-motion:reduce){
.cfu-scene .cfu-calque .pt,.cfu-groupe,.cfu-nom,.cfu-voile,.cfu-calque [data-trame],.cfu-scene .cfu-calque :is(.couronne,.lyl,.vl){transition:none!important}
}
`;
