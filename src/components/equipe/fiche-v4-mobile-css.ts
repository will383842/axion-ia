/**
 * Fiche collaborateur : version téléphone allégée (< 600 px), PC-MOBILE-2. Bloc AJOUTÉ à la suite des
 * feuilles existantes (jamais mêlé à leurs règles). Rien ne change à partir de 600 px, sauf la première
 * question de la FAQ, qui n'est plus un `details open` mais s'affiche ouverte par le CSS (`::details-content`).
 *
 * Principe : aucun texte n'est retiré du HTML, il est masqué visuellement (`display:none`).
 * - `.bsc` : bouton de repli (un `details` sans contenu, zéro JavaScript) ; masqué sur ordinateur.
 * - `.sup` : éléments d'une section `.rpl` repliés tant que son `.bsc` n'est pas ouvert (`:has`).
 * - `.dbl` : doublon masqué sur téléphone (la même information reste visible ailleurs).
 * Tout est sous `@supports selector(:has(*))` : sans `:has`, rien n'est replié (la page reste complète).
 */
export const CSS_FICHE_V4_MOBILE =
  ".fv4 .bsc{display:none}" +
  // Ordinateur : la première question de la FAQ est affichée ouverte (comme avant), toutes restent fermées dans le HTML.
  "@media(min-width:600px){" +
  ".fv4 .fq li.q1 details::details-content{content-visibility:visible}" +
  ".fv4 .fq li.q1 details{background:var(--d)}" +
  ".fv4 .fq li.q1 details a{color:var(--color-terracotta-deep)}" +
  ".fv4 .fq li.q1 details .pl{rotate:45deg;background:var(--t);color:var(--color-paper)}}" +
  "@supports selector(:has(*)){@media(max-width:599px){" +
  ".fv4 .bsc{display:block;margin-top:14px}" +
  ".fv4 .bsc summary{display:inline-flex;align-items:center;min-height:44px;padding:8px 22px;border-radius:var(--r);background:var(--n);color:var(--i);font-size:1rem;font-weight:800;line-height:1.2;cursor:pointer;list-style:none}" +
  ".fv4 .bsc summary::-webkit-details-marker{display:none}" +
  ".fv4 .bsc .bf,.fv4 .bsc[open] .bo{display:none}.fv4 .bsc[open] .bf{display:inline}" +
  ".fv4 .rpl:not(:has(.bsc[open])) .sup{display:none!important}" +
  ".fv4 .dbl{display:none!important}" +
  // Services : cartes compactes (titre + flèche), le texte reste dans le HTML.
  ".fv4 .sv{grid-template-columns:minmax(0,1fr) auto;gap:0 14px;padding:8px 18px;min-height:60px}" +
  ".fv4 .sv .ill,.fv4 .sv p{display:none}.fv4 .sv h3{font-size:1.125rem}.fv4 .sv .lt{justify-self:end;white-space:nowrap}" +
  // Carte « partout en France » : l'étiquette de la personne reste à 8 px des bords.
  ".fv4 .ici-l{left:calc(8px + var(--xn,0) * (100% - 16px));translate:calc(var(--xn,0) * -100%) -100%;width:max-content;max-width:calc(100% - 16px);white-space:normal}" +
  "}}";
