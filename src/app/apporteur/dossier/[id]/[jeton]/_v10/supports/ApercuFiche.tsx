import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";

/** Une famille de fiches = un jeton `--color-pep-*` (vif) et son fond doux. Jamais de couleur en dur. */
const FAMILLES: Record<SupportCatalogue["categorie"], { vif: string; doux: string }> = {
  "Me présenter": { vif: "var(--color-pep-prune)", doux: "var(--color-pep-prune-soft)" },
  "Parler d'un sujet": { vif: "var(--color-pep-vert)", doux: "var(--color-pep-vert-soft)" },
  "Après un échange": {
    vif: "var(--color-pep-mandarine-deep)",
    doux: "var(--color-pep-mandarine-soft)",
  },
  "Pour moi": { vif: "var(--color-pep-or)", doux: "var(--color-pep-or-soft)" },
};

/** Texte du bandeau : sombre sur le jaune or (contraste exigé par la charte), clair sur les autres familles. */
const texteSur = (f: SupportCatalogue): string =>
  f.categorie === "Pour moi" ? "var(--color-fg)" : "var(--color-paper)";

export const couleursDe = (f: SupportCatalogue): { vif: string; doux: string } =>
  FAMILLES[f.categorie];

/** Coupe un titre en au plus deux lignes de `max` caractères, aux espaces. */
export function lignesTitre(titre: string, max: number): string[] {
  const coupe = (m: string): string => (m.length > max ? `${m.slice(0, max - 1)}…` : m);
  const mots = titre.split(/\s+/).filter(Boolean).map(coupe);
  const lignes: string[] = [];
  let cour = "";
  for (const m of mots) {
    if (cour !== "" && `${cour} ${m}`.length > max) {
      lignes.push(cour);
      cour = m;
    } else cour = cour === "" ? m : `${cour} ${m}`;
  }
  if (cour !== "") lignes.push(cour);
  if (lignes.length <= 2) return lignes;
  // Trop long : deux lignes, la seconde finit par « … » (le titre entier reste dit par la carte).
  const seconde = lignes[1]!;
  return [lignes[0]!, `${seconde.slice(0, Math.max(1, max - 1))}…`.slice(0, max)];
}

/**
 * Vignette d'une fiche : une page à la couleur de sa famille avec le TITRE réel dans le bandeau, un pictogramme,
 * des lignes de texte, un QR figuré et un bouton figuré (maquette « Mes supports : vrais visuels »). SVG serveur,
 * `width`/`height` déclarés (CLS nul), jamais plus large que sa carte. Décorative : le titre est déjà dit par la carte.
 */
export function ApercuFiche({ fiche }: { fiche: SupportCatalogue }): React.JSX.Element {
  const { vif, doux } = couleursDe(fiche);
  const a5 = fiche.format === "A5";
  const l = a5 ? 100 : 120;
  const titre = lignesTitre(fiche.titre, a5 ? 11 : 13);
  return (
    <svg
      data-apercu-fiche=""
      viewBox={`0 0 ${l} 160`}
      width={l}
      height={160}
      aria-hidden="true"
      focusable="false"
      className="block h-auto max-w-full shrink-0"
    >
      <rect x="1" y="1" width={l - 2} height="158" rx="6" style={{ fill: doux }} />
      <rect x="1" y="1" width={l - 2} height="44" rx="6" style={{ fill: vif }} />
      {titre.map((t, i) => (
        <text
          key={t}
          x="10"
          y={titre.length === 1 ? 29 : 22 + i * 14}
          data-titre-apercu=""
          style={{ fill: texteSur(fiche), font: "800 11px/1 var(--font-manrope, sans-serif)" }}
        >
          {t}
        </text>
      ))}
      <circle cx={l / 2} cy="66" r="9" style={{ fill: vif, opacity: 0.35 }} />
      {[88, 100, 112].map((y, i) => (
        <rect
          key={y}
          x="12"
          y={y}
          width={i === 2 ? l * 0.4 : l - 24}
          height="5"
          rx="2.5"
          style={{ fill: vif, opacity: 0.35 }}
        />
      ))}
      <rect
        x="12"
        y="128"
        width="22"
        height="22"
        rx="3"
        data-qr-figure=""
        style={{ fill: "var(--color-mocha)" }}
      />
      <rect x="15" y="131" width="16" height="16" rx="1" style={{ fill: "var(--color-paper)" }} />
      <rect x="18" y="134" width="5" height="5" style={{ fill: "var(--color-mocha)" }} />
      <rect x="25" y="141" width="4" height="4" style={{ fill: "var(--color-mocha)" }} />
      <rect
        x="40"
        y="134"
        width={l - 52}
        height="10"
        rx="5"
        style={{ fill: "var(--color-pep-or)" }}
      />
    </svg>
  );
}
