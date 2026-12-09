/**
 * Ajouts à la feuille de la fiche (`fiche-v4-css.ts`) pour coller aux maquettes v4 validées : tampon et tuiles
 * du héros, carte du département, repères, cartes « pourquoi », bandeau « Devenir collaborateur », barre
 * collante du téléphone, encart du dernier appel. Rendue en ligne juste après la feuille principale
 * (Server Component : aucun import CSS, donc aucun JavaScript client). Jetons de la charte seulement.
 */
export const CSS_FICHE_V4_AJOUTS =
  // Héros : tampon rond, tuiles (carte du département, années de métier), note sous les boutons.
  ".fv4 .tampon{position:absolute;z-index:4;top:4px;left:-6px;width:92px;height:92px;rotate:-12deg;filter:drop-shadow(0 10px 18px color-mix(in srgb,var(--p-nuit) 60%,transparent))}" +
  ".fv4 .tampon-fond{fill:var(--t)}.fv4 .tampon-texte{fill:var(--color-paper);font-family:var(--sans);font-size:9.6px;font-weight:800;letter-spacing:0;text-transform:uppercase}" +
  ".fv4 .tampon-rond{fill:var(--color-paper)}.fv4 .tampon-a{fill:var(--t);font-family:var(--sans);font-size:24px;font-weight:800}" +
  ".fv4 .tuiles{display:flex;gap:12px;justify-content:center;margin-top:16px}" +
  ".fv4 .tu{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:6px;max-width:200px;padding:14px;border-radius:var(--r);box-shadow:var(--sh);text-align:center}" +
  ".fv4 .tu1{background:var(--color-paper);color:var(--n)}.fv4 .tu1 .cdep{width:100%;max-width:120px}" +
  ".fv4 .tu-nom{font-size:var(--fs-small,1rem);font-weight:800;line-height:1.2}" +
  ".fv4 .tu2{background:var(--t);color:var(--color-paper)}.fv4 .tu2 b{font-size:clamp(3.5rem,6vw,5.5rem);font-weight:800;line-height:.85;letter-spacing:-.05em}" +
  ".fv4 .tu2 span{margin-top:8px;font-size:.9375rem;font-weight:700}" +
  ".fv4 .note-hero{display:flex;gap:10px;align-items:flex-start;margin-top:18px;max-width:54ch;font-size:.9375rem;font-weight:600;line-height:1.4}" +
  ".fv4 .note-hero svg{width:20px;height:20px;flex:none;margin-top:2px;color:var(--s)}" +
  "@media(min-width:1180px){.fv4 .tuiles{display:contents}.fv4 .tu{max-width:none}.fv4 .tu1{grid-column:2;grid-row:1}.fv4 .tu2{grid-column:2;grid-row:2}}" +
  // Carte d'un département : contour, villes en étiquettes.
  ".fv4 .cdep{position:relative;width:100%}.fv4 .cdep-svg{display:block;width:100%;height:auto}" +
  ".fv4 .cdep-forme{fill:var(--s);stroke:var(--d);stroke-width:3;stroke-linejoin:round}" +
  ".fv4 .tu1 .cdep-forme{stroke:var(--color-paper)}" +
  ".fv4 .cdep-pt{fill:var(--n)}.fv4 .cdep-ici{fill:var(--t);stroke:var(--color-paper);stroke-width:2}" +
  ".fv4 .cdep-nom{position:absolute;translate:-50% -130%;padding:2px 10px;border-radius:999px;background:var(--color-paper);color:var(--n);box-shadow:var(--sh);font-size:var(--fs-small,1rem);font-weight:700;line-height:1.3;white-space:nowrap}" +
  ".fv4 .cdep-nom-ici{background:var(--t);color:var(--color-paper)}" +
  ".fv4 .cz.cz-carte{display:block;aspect-ratio:auto;padding:8% 8% 6%}.fv4 .cz-carte .cdep{max-width:440px;margin-inline:auto}" +
  ".fv4 .cz-carte .zn{display:block;margin-top:10px;text-align:center}" +
  ".fv4 .zp{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}.fv4 .zp .pil{min-height:44px;padding:8px 18px}" +
  ".fv4 .zp li:nth-child(3n+2) .pil{background:var(--color-paper)}.fv4 .zp li:nth-child(3n) .pil{background:var(--d)}" +
  // Passages surlignés du texte de présentation : à la taille du texte qui les porte.
  ".fv4 .hist mark{font-size:1em}.fv4 .hist p:not(.ouv) mark{font-size:1.15em}@media(min-width:600px){.fv4 .hist mark,.fv4 .hist p:not(.ouv) mark{font-size:27px}}" +
  // Repères : deux cartes seulement, côte à côte.
  ".fv4 .nums2 li.n1{grid-column:auto}@media(min-width:1024px){.fv4 .nums.nums2{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
  // « Pourquoi » : une ou deux cartes (le trois est la grille de base).
  ".fv4 .rgx1,.fv4 .rgx2{grid-template-columns:minmax(0,1fr)}@media(min-width:900px){.fv4 .rgx2{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
  ".fv4 .rgx1 .rs p,.fv4 .rgx2 .rs p{font-size:clamp(1.25rem,.9rem + 1vw,1.75rem);font-weight:700;line-height:1.3;max-width:none}" +
  // Appel final : encart citation à droite ; rien ne déborde à 360 px.
  ".fv4 .cg{grid-template-columns:minmax(0,1fr)}.fv4 .cg>*{min-width:0}.fv4 .ctc .btn{white-space:normal}.fv4 .enc{overflow-wrap:anywhere}" +
  "@media(min-width:900px){.fv4 .cg.cg2{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}}" +
  ".fv4 .enc{padding:clamp(22px,3vw,36px);border-radius:var(--r);background:color-mix(in srgb,var(--p-nuit) 72%,black);color:var(--color-paper);border:1px solid color-mix(in srgb,var(--color-paper) 25%,transparent)}" +
  ".fv4 .enc p{font-size:clamp(1.375rem,1rem + 1.4vw,2.125rem);font-weight:800;line-height:1.2}" +
  ".fv4 .enc cite{display:block;margin-top:14px;font-size:var(--fs-small,1rem);font-style:normal;font-weight:700;color:var(--color-terracotta-on-mocha)}" +
  // Carte de France : trois chiffres et légende des formes.
  ".fv4 .rt .rn.rn3{grid-template-columns:repeat(3,minmax(0,1fr))}" +
  ".fv4 .leg{display:grid;gap:10px;margin:22px 0;font-size:1.125rem;font-weight:700}.fv4 .leg li{display:flex;align-items:center;gap:12px}" +
  // Bandeau « Devenir collaborateur » (fond clair).
  ".fv4 .dev{color:var(--e)}.fv4 .dev .dev-t{margin-top:14px;max-width:44ch;font-size:1.25rem;font-weight:600}.fv4 .dev .rej-l{margin-top:20px}" +
  // Barre collante du téléphone : masquée dès 768 px.
  ".fv4 .barre-espace,.fv4 .barre-fiche{display:none}" +
  "@media(max-width:767px){.fv4 .barre-espace{display:block;height:84px}" +
  ".fv4 .barre-fiche{display:block;position:fixed;inset:auto 0 0;z-index:40;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--color-paper);border-top:2px solid var(--n)}" +
  ".fv4 .barre-in{display:flex;gap:10px}" +
  ".fv4 .barre-fiche .btn{flex:1;min-height:48px;padding:8px 10px;font-size:.9375rem;white-space:normal}" +
  ".fv4 .barre-fiche .b2{background:var(--d);box-shadow:none}.fv4 .barre-fiche .b1{box-shadow:none}}";
