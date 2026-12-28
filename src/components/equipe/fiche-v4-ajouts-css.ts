/**
 * Ajouts à la feuille de la fiche (`fiche-v4-css.ts`) pour coller aux maquettes v4 validées : tampon et tuiles
 * du héros, carte du département, repères, cartes « pourquoi », bandeau « Devenir collaborateur », barre
 * collante du téléphone, encart du dernier appel. Rendue en ligne juste après la feuille principale
 * (Server Component : aucun import CSS, donc aucun JavaScript client). Jetons de la charte seulement.
 */
export const CSS_FICHE_V4_AJOUTS =
  // Base typographique de la maquette : 17 px sous 768 px, 18 px au-delà ; le nom de marque ne se coupe jamais.
  ".fv4{font-size:1.125rem;line-height:1.6}@media(min-width:768px){.fv4{font-size:1.25rem}}" +
  ".fv4 .nw{white-space:nowrap}" +
  // Héros : fil d'Ariane, note sous les boutons, petite photo du bouton, tampon, tuiles (maquettes).
  ".fv4 .ar{position:relative;font-size:.9375rem;font-weight:600}.fv4 .ar ol{display:flex;flex-wrap:wrap;align-items:center;gap:0 8px}" +
  '.fv4 .ar li+li::before{content:"/";margin-right:8px}' +
  ".fv4 .ar a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px}" +
  ".fv4 .ar [aria-current]{display:inline-flex;align-items:center;min-height:44px}" +
  ".fv4 .lienhub{position:relative;font-size:.9375rem;font-weight:600}.fv4 .lienhub a{display:inline-flex;align-items:center;min-height:44px}" +
  ".fv4 .ras{display:flex;gap:10px;margin-top:20px;font-size:.9375rem}" +
  ".fv4 .ras svg{width:22px;height:22px;flex:none;margin-top:2px;color:var(--s)}" +
  ".fv4 .mini{display:block;flex:none;width:28px;height:28px;border-radius:50%;overflow:clip;background:var(--s)}" +
  ".fv4 .mini>div{width:100%;height:100%;border-radius:0}.fv4 .mini img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 18%}" +
  ".fv4 .stamp{position:absolute;z-index:4;right:2px;top:96px;width:78px;height:auto}" +
  ".fv4 .stamp .sb{fill:var(--t)}.fv4 .stamp .sc{fill:var(--ivoire)}.fv4 .stamp .sp{fill:none;stroke:var(--t);stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.fv4 .stamp .sn{fill:none}.fv4 .stamp .st{fill:var(--color-paper)}" +
  ".fv4 .tl{display:none}.fv4 .fs{fill:var(--s)}.fv4 .ft{fill:var(--t)}.fv4 .fi{fill:var(--i)}" +
  ".fv4 .cap small{white-space:nowrap}" +
  "@media(max-width:599px){.fv4 .hero .actions{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:16px 0 0}" +
  ".fv4 .hero .btn{min-height:48px;padding:6px 14px;font-size:1rem;line-height:1.15;gap:8px;justify-content:center}.fv4 .hero .b2{display:none}.fv4 .hero .b1{white-space:nowrap}" +
  ".fv4 .portrait{padding-top:20px}.fv4 .acc{margin-top:10px}.fv4 .rep{margin-top:6px;font-size:1rem;line-height:1.45}" +
  ".fv4 .ras{display:none}.fv4 .s1{top:46px}.fv4 .stamp{top:70px;width:72px}" +
  ".fv4 .hero .b2{white-space:normal;text-align:left;background:var(--color-paper);border:2px solid var(--n);box-shadow:none}" +
  ".fv4 .hero .b1 .ar-i,.fv4 .hero .b1 .mini{display:none}.fv4 .hero .b2 svg{display:none}}" +
  "@media(max-width:599px){.fv4 .hero h1{font-size:clamp(2.5rem,1.75rem + 3.5vw,3.25rem)}.fv4 .hero .sous{font-size:1.0625rem;padding:.25em .6em .3em}.fv4 .portrait .cap{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}}" +
  "@media(max-width:599px) and (max-height:500px){.fv4 .hero .actions{margin-top:20px}}" +
  "@media(prefers-reduced-motion:no-preference){.fv4 .stamp{animation:tourne 20s linear infinite}}" +
  "@media(min-width:600px){.fv4 .stamp{width:104px;right:-3%;top:150px;bottom:auto}}" +
  "@media(min-width:900px){.fv4 .stamp{width:116px}}" +
  "@media(min-width:1180px){.fv4 .stamp{left:-34px;right:auto;top:26px;bottom:auto;width:104px}" +
  ".fv4 .tl{display:flex;flex-direction:column;justify-content:center;align-items:center;min-height:0;padding:14px;border-radius:var(--r);box-shadow:var(--sh);text-align:center}" +
  ".fv4 .t1{grid-column:2;grid-row:1;background:var(--f);color:var(--e)}.fv4 .t1 svg{flex:1 1 0;min-height:0;width:100%;height:0}.fv4 .t1 span{margin-top:6px;font-size:.9375rem;font-weight:800}" +
  ".fv4 .t2{grid-column:2;grid-row:2;background:var(--t);color:var(--color-paper)}.fv4 .t2 b{font-size:clamp(3.5rem,6vw,5.5rem);font-weight:800;line-height:.85;letter-spacing:-.05em}" +
  ".fv4 .t2 span{margin-top:8px;font-size:.9375rem;font-weight:700}}" +
  // Mise en relation : le fil pointillé qui relie les trois cartes (dès 1024 px).
  ".fv4 .fil-h,.fv4 .fil-v{display:none}@media(min-width:1024px){.fv4 .fil-h{display:block;position:absolute;z-index:0;left:0;top:60px;width:100%;height:260px}}" +
  // Repères : petites illustrations des secteurs (maquette).
  ".fv4 .mp{display:flex;gap:6px}.fv4 .mp svg{width:44px;height:44px;border-radius:50%;background:var(--color-paper);padding:5px}" +
  "@media(min-width:1024px){.fv4 .n2 dd .mp{flex-direction:column;gap:6px}}" +
  // Valeur en lettres (« Tous ») : le mot, l'unité dessous, puis les illustrations en rang ; jamais coupée dès 320 px.
  ".fv4 .nums dd.mot{flex-direction:column;gap:10px;max-width:100%;font-size:clamp(2.75rem,1.75rem + 4vw,5.5rem);letter-spacing:-.05em}" +
  ".fv4 .nums dd.mot small{margin:0;font-size:clamp(1.125rem,1rem + .5vw,1.5rem);line-height:1.15}" +
  ".fv4 .nums dd.mot .mp{flex-direction:row;gap:6px;margin-top:4px}" +
  "@media(max-width:374px){.fv4 .nums dd.mot .mp svg{width:32px;height:32px;padding:4px}}" +
  // Carte d'un département : contour, villes en étiquettes.
  ".fv4 .cdep{position:relative;width:100%}.fv4 .cdep-svg{display:block;width:100%;height:auto}" +
  ".fv4 .cdep-forme{fill:var(--s);stroke:var(--d);stroke-width:3;stroke-linejoin:round}" +
  ".fv4 .tu1 .cdep-forme{stroke:var(--color-paper)}" +
  ".fv4 .cdep-pt{fill:var(--n)}.fv4 .cdep-ici{fill:var(--t);stroke:var(--color-paper);stroke-width:2}" +
  ".fv4 .cdep-nom{position:absolute;translate:-50% -130%;padding:2px 10px;border-radius:999px;background:var(--color-paper);color:var(--n);box-shadow:var(--sh);font-size:.9375rem;font-weight:700;line-height:1.3;white-space:nowrap}" +
  ".fv4 .cdep-nom-ici{background:var(--t);color:var(--color-paper)}" +
  // Zone : la carte du département sur son arche (maquette) ; points et pastilles posés en pourcentage.
  ".fv4 .cz.cz-carte{display:block;aspect-ratio:auto;padding:16% 9% 7%;text-align:start;color:inherit}.fv4 .cz-carte .zn{position:absolute;display:block;margin:0;text-align:center}" +
  ".fv4 .cz .mp2{position:relative;width:84%;margin:13% auto 0}.fv4 .fd{fill:var(--d)}" +
  ".fv4 .pm{position:absolute;inset:0}.fv4 .pm li{position:absolute;left:var(--x);top:var(--y);padding:3px 9px;border-radius:999px;background:var(--f);color:var(--e);box-shadow:0 8px 16px -8px rgba(20,16,14,.55);font-size:.9375rem;font-weight:800;line-height:1.2;white-space:nowrap}" +
  ".fv4 .pm .d{width:11px;height:11px;padding:0;translate:-50% -50%;background:var(--t);box-shadow:0 0 0 2px var(--color-paper)}" +
  ".fv4 .pm .a-r{translate:11px -50%}.fv4 .pm .a-l{translate:calc(-100% - 11px) -50%}.fv4 .pm .a-t{translate:-50% calc(-100% - 11px)}.fv4 .pm .a-b{translate:-50% 11px}.fv4 .pm .a-br{translate:9px 7px}" +
  ".fv4 .pm .ici{background:var(--t);color:var(--color-paper)}" +
  "@media(max-width:599px){.fv4 .pm li{font-size:.9375rem;padding:2px 7px}.fv4 .pm .ici{font-size:.9375rem}.fv4 .pm .d{width:9px;height:9px}}" +
  ".fv4 .communes{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}" +
  ".fv4 .zp{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}.fv4 .zp .pil{display:inline-flex;align-items:center;min-height:44px;max-width:100%;padding:8px 18px;overflow-wrap:anywhere}.fv4 .zp li{max-width:100%}" +
  ".fv4 .zp li:nth-child(3n+2) .pil{background:var(--color-paper)}.fv4 .zp li:nth-child(3n) .pil{background:var(--d)}" +
  // Passages surlignés du texte de présentation : à la taille du texte qui les porte.
  ".fv4 .hist mark{font-size:1em}.fv4 .hist p:not(.ouv) mark{font-size:1.15em}@media(min-width:600px){.fv4 .hist mark,.fv4 .hist p:not(.ouv) mark{font-size:27px}}" +
  // Repères : deux cartes seulement, côte à côte.
  ".fv4 .nums2 .n1{grid-column:auto}@media(min-width:1024px){.fv4 .nums.nums2{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
  // « Pourquoi » : une ou deux cartes (le trois est la grille de base).
  ".fv4 .rgx1,.fv4 .rgx2{grid-template-columns:minmax(0,1fr)}@media(min-width:900px){.fv4 .rgx2{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
  ".fv4 .rgx1 .rs p,.fv4 .rgx2 .rs p{font-size:clamp(1.25rem,.9rem + 1vw,1.75rem);font-weight:700;line-height:1.3;max-width:none}" +
  // Appel final : encart citation à droite ; rien ne déborde à 360 px.
  ".fv4 .cg{grid-template-columns:minmax(0,1fr)}.fv4 .cg>*{min-width:0}.fv4 .ctc .btn{white-space:normal}.fv4 .enc{overflow-wrap:anywhere}" +
  "@media(min-width:900px){.fv4 .cg.cg2{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}}" +
  ".fv4 .enc{--bgc:var(--n);padding:30px 26px;color:var(--i);border:1px solid rgba(250,248,243,.14)}.fv4 .vedette{border:1px solid rgba(250,248,243,.14)}" +
  "@media(max-width:599px){.fv4 .enc{padding:26px 22px}}" +
  ".fv4 .enc p{font-size:clamp(1.375rem,1.1rem + 1.2vw,2rem);font-weight:800;line-height:1.2}" +
  ".fv4 .enc cite{display:block;margin-top:14px;font-style:normal;font-weight:700;color:var(--terracotta-clair)}" +
  // Carte de France : point « vous êtes ici » (épingle) et son étiquette.
  ".fv4 .cf{position:relative}.fv4 .pin-ici-u{color:var(--s)}" +
  ".fv4 .pt-m{position:absolute;left:var(--x);top:var(--y);display:block;line-height:0;pointer-events:none}" +
  ".fv4 .pt-m{z-index:2;width:26px;height:26px;translate:-50% -50%}.fv4 .pt-m svg{display:block;width:26px;height:26px;max-width:none}" +
  // Étiquette collée au-dessus de l'épingle de 38 px ; le décalage proportionnel (−x %) la garde dans la carte près des bords.
  ".fv4 .ici-l{position:absolute;z-index:4;left:var(--x);top:calc(var(--y) - 44px);translate:calc(-1 * var(--x)) -100%;max-width:100%;padding:3px 10px;border-radius:999px;background:var(--s);color:var(--e);font-size:.9375rem;font-weight:800;line-height:1.2;white-space:nowrap}" +
  // Carte de France : trois chiffres et légende des formes.
  ".fv4 .rt .rn.rn3{grid-template-columns:repeat(3,minmax(0,1fr))}" +
  ".fv4 .leg{display:grid;gap:10px;margin:22px 0;font-size:1.125rem;font-weight:700}.fv4 .leg li{display:flex;align-items:center;gap:12px}" +
  // Bandeau « Devenir collaborateur » (fond mocha) et pied : liens voisins sous un trait pointillé, bande de fin (maquette).
  ".fv4 .rej p{margin-top:16px;font-size:1.25rem;max-width:44ch}.fv4 .rej .lt{margin-top:10px;font-size:1.25rem}" +
  ".fv4 .pf a{display:inline-flex;align-items:center;min-height:44px;font-weight:700}" +
  ".fv4 .pf ul{display:flex;flex-wrap:wrap;gap:4px 28px;margin-top:34px;padding-top:18px;border-top:2px dashed var(--s);list-style:none}" +
  "@media(max-width:599px){.fv4 .pf ul{margin-top:22px;gap:0 20px}}" +
  ".fv4 .ps .ps-statut{flex:0 0 100%;font-size:.9375rem;opacity:.75}" +
  ".fv4 .calme{display:inline-flex;align-items:center;gap:10px;min-height:44px;font-size:.9375rem;cursor:pointer}.fv4 .calme input{width:20px;height:20px;accent-color:var(--t)}" +
  "html:has(#calme:checked) .fv4 *{animation:none!important}" +
  // Barre collante du téléphone : masquée dès 768 px.
  ".fv4 .barre-espace,.fv4 .barre-fiche{display:none}" +
  "@media(max-width:767px){.fv4 .barre-espace{display:block;height:84px}" +
  ".fv4 .barre-fiche{display:block;position:fixed;inset:auto 0 0;z-index:40;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--color-paper);border-top:2px solid var(--n)}" +
  ".fv4 .barre-in{display:flex;gap:10px}" +
  ".fv4 .barre-fiche .btn{flex:1;min-height:48px;padding:8px 10px;font-size:.9375rem;white-space:normal}" +
  ".fv4 .barre-fiche .b2{background:var(--d);box-shadow:none}.fv4 .barre-fiche .b1{box-shadow:none}}" +
  // Bouton plein de la barre : `:where(.fv4 a)` (hors couche) l'emportait sur la classe utilitaire, texte noir sur terracotta (3,05:1).
  ".fv4 .barre-fiche .bg-terracotta{color:var(--color-mocha-fg)}" +
  // Page d'un collaborateur : la barre n'apparaît qu'après le héros et s'efface sur le bandeau final (CSS seule, 0 JS).
  // `translate` puis `transform` : deux propriétés distinctes, les deux animations s'additionnent.
  ".fv4{timeline-scope:--hero,--fin}.fv4 .hero{view-timeline:--hero}.fv4 #appel{view-timeline:--fin}" +
  "@supports (animation-timeline:view()){@media(max-width:767px){.fv4[data-page-collaborateur] .barre-fiche{animation:barre-entre linear both,barre-sort linear both;animation-timeline:--hero,--fin;animation-range:exit 60% exit 100%,entry 0% entry 40%}}}" +
  "@keyframes barre-entre{from{translate:0 110%}to{translate:0 0}}@keyframes barre-sort{from{transform:none}to{transform:translateY(110%)}}" +
  "@media(max-height:500px){.fv4 .barre-fiche,.fv4 .barre-espace{display:none}}" +
  // Page des collaborateurs seulement : la feuille partagée (`fiche-v4-css.ts`) reste celle de la page de Williams, reprise de main.
  ".fv4 .nav a,.fv4 .cap,.fv4 .nums dt,.fv4 .nums .nl,.fv4 .note,.fv4 .au,.fv4 .pav,.fv4 .rn dt,.fv4 .lg li,.fv4 .pil,.fv4 .sc p,.fv4 .c2 p,.fv4 .c3 p,.fv4 .rs p,.fv4 .ps,.fv4 .ps small,.fv4 .maj,.fv4 .pied-fiche .legal,.fv4 .av-t,.fv4 .stk,.fv4 .qui,.fv4 .bdg,.fv4 .ll small,.fv4 .fiche i,.fv4 .fiche u,.fv4 .fiche s,.fv4 .pos footer{font-size:.9375rem}" +
  "@media(max-width:599px){.fv4 .nav a,.fv4 .cap,.fv4 .nums dt,.fv4 .nums .nl,.fv4 .note,.fv4 .au,.fv4 .pav,.fv4 .rn dt,.fv4 .lg li,.fv4 .pil,.fv4 .sc p,.fv4 .c2 p,.fv4 .c3 p,.fv4 .rs p,.fv4 .ps,.fv4 .ps small,.fv4 .maj,.fv4 .pied-fiche .legal,.fv4 .av-t,.fv4 .stk,.fv4 .qui,.fv4 .bdg,.fv4 .ll small,.fv4 .fiche i,.fv4 .fiche u,.fv4 .fiche s,.fv4 .pos footer{font-size:1rem}}" +
  ".fv4 .hero:has(.ar){padding-top:clamp(16px,2vw,24px)}" +
  ".fv4 .arche.plein{aspect-ratio:auto}@media(max-width:599px){.fv4 .arche.plein{height:auto;aspect-ratio:4/5;width:min(100%,240px);margin-inline:auto}}@media(min-width:600px){.fv4 .arche.plein{height:auto;aspect-ratio:4/5}.fv4 .arche.plein img{object-position:50% 100%}}" +
  // Logo rectangulaire d'Axion-IA.com posé sur la photo du héros (collaborateur) : entier, jamais rogné par l'arche.
  ".fv4 .vedette .pj{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:18px;padding:0;list-style:none}" +
  ".fv4 .vedette .pj li{padding:10px 14px;border-radius:999px;background:rgba(250,248,243,.14);font-size:.9375rem;line-height:1.3}" +
  ".fv4 .vedette .pj b{display:block;font-size:.9375rem;letter-spacing:.06em;text-transform:uppercase;opacity:.85}" +
  ".fv4 .vedette .att,.fv4 .vedette .bd-ia{font-size:.9375rem}";
