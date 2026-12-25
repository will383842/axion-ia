/**
 * Feuille des POINTS et PETITES FICHES de la carte de personnes, pour les cartes posées hors du hub (accueil,
 * a-propos, audit, journée IA, sites web augmentés). Le hub garde sa propre feuille (`.hubm`, `hub-maquette.css`) ;
 * ici SEULES les règles de la carte, cadrées sous `.cpers`, jetons de la charte uniquement (aucun hex).
 *
 * Rendue UNE fois par page : `<style href precedence>` (React la dédoublonne si deux cartes sont sur la page).
 * Aucun JavaScript : survol et focus (`:hover`, `:focus-within`), appui tactile par bouton radio caché (`.tact-r`).
 * Écran tactile : le lien (`.souris`) ne cède sa place au bouton (`.tact`) que si la petite fiche existe
 * (`[data-fiche]`) ; interrupteur éteint, le lien reste affiché : un point ne disparaît jamais.
 * La petite fiche est toujours tenue DANS le cadre de la carte (calcul en `cqw` autour de `--px`, la position du
 * point en pour cent) : jamais coupée au bord, à 1440 px comme à 390 px, sans défilement horizontal.
 * Carte zoomée : l'îlot de zoom pose `--xe` (abscisse du point dans la scène, en pixels) et `--lv` (largeur de la
 * scène) ; la même formule tient alors la fiche dans la scène.
 */
export const CSS_CARTE_PERSONNES = `
.cpers{--sz:26px;--fw:214px;--pm:8px}
.cpers .couche{container:cmap/inline-size;position:absolute;inset:0}
@media (max-width:479px){.cpers{--sz:22px}}
.cpers *,.cpers *::before,.cpers *::after{box-sizing:border-box}
.cpers .pt{position:absolute;width:0;height:0;z-index:1}
.cpers .pt:hover,.cpers .pt:focus-within,.cpers .pt:has(.tact-r:checked){z-index:30}
.cpers .dot,.cpers .siege-dot{position:absolute;left:-22px;top:-22px;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;text-decoration:none;cursor:pointer}
.cpers .dot .mk,.cpers .siege-dot .mk{position:relative;width:var(--sz);height:var(--sz);fill:currentColor;flex:none;filter:drop-shadow(0 2px 3px color-mix(in srgb,var(--color-ink) 55%,transparent));transition:scale .2s}
.cpers .pt:hover .mk,.cpers .dot:focus-visible .mk,.cpers .siege-dot:focus-visible .mk{scale:1.3}
.cpers .dot:focus-visible,.cpers .siege-dot:focus-visible{outline:3px solid var(--color-mocha-fg);outline-offset:-2px;background:color-mix(in srgb,var(--color-mocha-fg) 25%,transparent)}
.cpers .c-spec{color:var(--color-role-specialiste)}
.cpers .c-dev{color:var(--color-role-developpement)}
.cpers .c-rel{color:var(--color-role-relation)}
.cpers .c-part{color:var(--color-mocha)}
.cpers .c-dir{color:var(--color-terracotta)}
.cpers .tact,.cpers .tact-r{display:none}
@media (hover:none){
.cpers .pt[data-fiche] .souris{display:none}
.cpers .dot.tact,.cpers .siege-dot.tact{display:grid}
.cpers .tact-r{display:block;position:absolute;width:1px;height:1px;opacity:0;margin:0}
.cpers .tact-r:focus-visible + .tact{outline:3px solid var(--color-mocha-fg);outline-offset:-2px}
}
.cpers .vl{display:block;position:absolute;left:calc(var(--sz)/2 + 4px);top:-9px;white-space:nowrap;background:color-mix(in srgb,var(--color-ink) 88%,transparent);color:var(--color-mocha-fg);font-weight:800;font-size:.75rem;line-height:1.1;padding:2px 7px;border-radius:999px;pointer-events:none}
.cpers .vl.vl-l{left:auto;right:calc(var(--sz)/2 + 4px)}
.cpers .vl.vl-t{left:-8px;top:auto;bottom:calc(var(--sz)/2 + 4px)}
@media (max-width:479px){.cpers .pt .vl{display:none}.cpers .pt:hover .vl,.cpers .pt:focus-within .vl{display:block}}
.cpers .lyl{position:absolute;width:0;height:0;z-index:1}
.cpers .lyl .vl{left:auto;right:calc(var(--sz)/2 + 14px);top:-9px}
@media (max-width:479px){.cpers .lyl{display:none}}
.cpers .couronne{position:absolute;z-index:0;translate:-50% -50%;aspect-ratio:1;border-radius:50%;background:var(--color-ink);border:2px solid var(--color-mocha-fg);box-shadow:0 10px 18px -6px color-mix(in srgb,var(--color-ink) 60%,transparent);pointer-events:none}
.cpers .couronne b{position:absolute;right:-6px;top:-6px;width:26px;height:26px;border-radius:50%;background:var(--color-pep-safran);color:var(--color-ink);font-size:.875rem;line-height:1;display:grid;place-items:center;border:2px solid var(--color-mocha-fg)}
.cpers .dot .plus{position:relative;width:34px;height:34px;border-radius:50%;background:var(--color-ink);color:var(--color-paper);font-weight:800;font-size:.8125rem;display:grid;place-items:center;border:3px solid var(--color-mocha-fg)}
.cpers .nv-pt{position:absolute;top:3px;right:3px;width:11px;height:11px;border-radius:50%;background:var(--color-pep-framboise-vif);box-shadow:0 0 0 2px var(--color-pep-framboise-soft),0 0 0 4px var(--color-pep-framboise-vif);pointer-events:none}
.cpers .siege-halo{position:absolute;inset:5px;border-radius:50%;border:2px dashed var(--color-terracotta);pointer-events:none}
.cpers .siege-vl{font-weight:800}
.cpers .fiche{display:none;position:absolute;z-index:30;width:var(--fw);max-width:calc(var(--lv,100cqw) - 2 * var(--pm));background:var(--color-mocha-fg);color:var(--color-fg);border-radius:22px;padding:12px 14px 6px;box-shadow:0 28px 50px -18px color-mix(in srgb,var(--color-ink) 80%,transparent);left:clamp(var(--pm) - var(--xe,calc(var(--px) * 1cqw)),-1 * var(--fw) / 2,var(--lv,100cqw) - var(--fw) - var(--pm) - var(--xe,calc(var(--px) * 1cqw)));text-align:left;white-space:normal}
.cpers .pt.dn .fiche{top:24px}
.cpers .pt.up .fiche{bottom:24px}
.cpers .pt:hover .fiche,.cpers .pt:focus-within .fiche,.cpers .pt:has(.tact-r:checked) .fiche{display:block}
.cpers .fi-h{display:flex;gap:12px;align-items:center}
.cpers .ph{position:relative;flex:none;width:50px;height:50px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 3px var(--color-paper);background:linear-gradient(170deg,var(--color-hm-orange-pale),var(--color-hm-orange-vif))}
.cpers .fiche.f .ph{background:linear-gradient(170deg,var(--color-hm-rose-pale),var(--color-pep-framboise-vif))}
.cpers .ph img,.cpers .ph .photo{display:block;width:100%;height:100%;object-fit:cover}
.cpers .ph .sil{position:absolute;inset:0;width:100%;height:100%;fill:var(--color-mocha)}
.cpers .fi-n{display:block;font-size:1.125rem;font-weight:800;letter-spacing:-.03em;line-height:1.1;overflow-wrap:anywhere}
.cpers .fi-v{display:block;margin-top:.15rem;font-size:.875rem;color:var(--color-fg-soft)}
.cpers .rl{display:inline-flex;align-items:center;gap:.45rem;margin-top:.55rem;font-weight:700;font-size:.875rem;line-height:1.2;background:var(--color-terracotta-soft);border-radius:999px;padding:.28rem .85rem .28rem .4rem;width:fit-content;max-width:100%}
.cpers .rl>span{color:var(--color-fg)}
.cpers .lg .mk{width:26px;height:26px;fill:currentColor;flex:none}
.cpers .rl .mk{width:22px;height:22px;flex:none;fill:currentColor}
.cpers .fiche .ligne{margin:.45rem 0 0;font-size:.875rem;line-height:1.35}
.cpers .fiche .nv-txt{display:flex;align-items:center;gap:.5rem;margin:.6rem 0 0;font-size:.875rem;font-weight:800;color:var(--color-pep-framboise)}
.cpers .fiche .nv-m{display:inline-block;flex:none;width:11px;height:11px;margin:0 5px;border-radius:50%;background:var(--color-pep-framboise);box-shadow:0 0 0 2px var(--color-pep-framboise-soft),0 0 0 4px var(--color-pep-framboise)}
.cpers .fiche .voir{display:inline-flex;align-items:center;min-height:44px;font-weight:800;font-size:.875rem;color:var(--color-pep-framboise);text-decoration:underline;text-decoration-thickness:2px}
.cpers .fiche.m .voir{color:var(--color-pep-mandarine-deep)}
.cpers .fiche .voir:focus-visible{outline:3px solid var(--color-ink);outline-offset:2px}
.cpers .cpers-om{container:omcol/inline-size}
.cpers .cpers-om .pt.omr{--px:var(--pc2,50)}
@container cfu (min-width:372px){.cpers .cpers-om .pt.omr{--px:var(--pc3,50)}}
@container cfu (min-width:640px){.cpers .cpers-om .pt.omr{--px:var(--pc5,50)}}
@container cfu (min-width:900px){.cpers .cpers-om .pt.omr{--px:var(--pc2,50)}}
@container cfu (min-width:980px){.cpers .cpers-om .pt.omr{--px:var(--pc3,50)}}
.cpers .cpers-om .pt.omr{position:relative;width:0;height:44px;margin:0 auto;flex:none}
.cpers .cpers-om .pt.omr .dot{left:-22px;top:0}
.cpers .cpers-om .pt.omr .fiche{--pm:0px;max-width:100cqw}
.cpers .cpers-om .pt.omr.up .fiche{bottom:46px}
@media (prefers-reduced-motion:reduce){.cpers .dot .mk,.cpers .siege-dot .mk{transition:none}}
`;
