import localFont from "next/font/local";

// Polices des pages équipe : les mêmes fichiers que le site, déclarés comme les maquettes validées.
//
// Les maquettes (axion-plans-prive, `gabarit/final` et `gabarit/v4`) embarquent Manrope en
// `font-weight: 200 800` et Fraunces en `100 900`. Le layout racine ne déclare que Manrope 400 et 600
// (deux faces fixes) et Fraunces 400/500/600 : le navigateur rend donc 500 en 400 et 700/800 en 600
// (titres, boutons, chiffres des maquettes), et les `letter-spacing` négatifs des maquettes
// (-.02 à -.04em) serrent alors un texte trop fin. Même fichier, aucun octet de plus : seule la
// déclaration change.
//
// Limité à `/equipe` à dessein : sur le reste du site, `font-medium` (1 218 usages) rendrait 500 au lieu de
// 400 et `font-bold` (396) 700 au lieu de 600 : même fichier, mais un rendu différent. Une page qui veut la
// graisse réelle prend ces variables ; les autres gardent leur rendu.
const manropeEquipe = localFont({
  src: [{ path: "../../../fonts/manrope-latin-var.woff2", weight: "200 800", style: "normal" }],
  variable: "--font-manrope-equipe",
  display: "swap",
  // Repli métrique manuel : globals.css « Manrope Equipe Fallback », une face par graisse.
  adjustFontFallback: false,
});

const frauncesEquipe = localFont({
  src: [
    { path: "../../../fonts/fraunces-latin-var.woff2", weight: "100 900", style: "normal" },
    { path: "../../../fonts/fraunces-latin-var-italic.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-fraunces-equipe",
  display: "swap",
  adjustFontFallback: false,
});

export default function EquipeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`police-equipe ${manropeEquipe.variable} ${frauncesEquipe.variable}`}
      style={{ display: "contents" }}
    >
      {children}
    </div>
  );
}
