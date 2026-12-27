/**
 * Fiche collaborateur : version téléphone allégée (< 600 px), PC-MOBILE-2. Bloc AJOUTÉ à la suite des
 * feuilles existantes (jamais mêlé à leurs règles). Rien ne change à partir de 600 px.
 *
 * Principe : aucun texte n'est retiré du HTML, il est masqué visuellement (`display:none`).
 * - `.bsc` : bouton de repli (un `details` sans contenu, zéro JavaScript) ; masqué sur ordinateur.
 * - `.sup` : éléments d'une section `.rpl` repliés tant que son `.bsc` n'est pas ouvert (`:has`).
 * - `.dbl` : masqué sur téléphone (le texte reste dans le HTML ; ne l'appliquer qu'à ce qui n'a pas besoin d'être vu sur téléphone).
 * Tout est sous `@supports selector(:has(*))` : sans `:has`, rien n'est replié (la page reste complète).
 */
export const CSS_FICHE_V4_MOBILE =
  ".fv4 .bsc{display:none}" +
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
  // Sous 380 px, le titre et son lien ne tiennent plus côte à côte (l'un passait sur l'autre) : le lien va dessous.
  "@media(max-width:379px){.fv4 .sv{grid-template-columns:minmax(0,1fr);padding:14px 18px 4px}.fv4 .sv .lt{justify-self:start}}" +
  // Légende de la carte : compacte sur téléphone (puces 14 px, deux colonnes), jamais masquée.
  ".fv4 .leg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px;font-size:1rem}" +
  ".fv4 .leg svg{width:14px;height:14px}" +
  // Carte « partout en France » : l'étiquette de la personne reste à 8 px des bords.
  ".fv4 .ici-l{left:calc(8px + var(--xn,0) * (100% - 16px));translate:calc(var(--xn,0) * -100%) -100%;width:max-content;max-width:calc(100% - 16px);white-space:normal}" +
  "}}";
