import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";

/** Une famille de fiches = un jeton `--color-pep-*` (vif) et son fond doux. Jamais de couleur en dur. */
const FAMILLES: Record<SupportCatalogue["categorie"], { vif: string; doux: string }> = {
  "Me présenter": { vif: "var(--color-pep-prune)", doux: "var(--color-pep-prune-soft)" },
  "Parler d'un sujet": { vif: "var(--color-pep-vert)", doux: "var(--color-pep-vert-soft)" },
  "Après un échange": {
    vif: "var(--color-pep-mandarine-deep)",
    doux: "var(--color-pep-mandarine-soft)",
  },
  "Événements et challenges": {
    vif: "var(--color-pep-framboise)",
    doux: "var(--color-pep-framboise-soft)",
  },
  "Pour moi": { vif: "var(--color-pep-or)", doux: "var(--color-pep-or-soft)" },
};

export const couleursDe = (f: SupportCatalogue): { vif: string; doux: string } =>
  FAMILLES[f.categorie];

/**
 * Vignette schématique d'une fiche : une page, un bandeau à la couleur de sa famille, des lignes de texte
 * figurées. SVG serveur, `width`/`height` déclarés (CLS nul), jamais plus large que sa carte. Décorative.
 */
export function ApercuFiche({ fiche }: { fiche: SupportCatalogue }): React.JSX.Element {
  const { vif, doux } = couleursDe(fiche);
  const a5 = fiche.format === "A5";
  const l = a5 ? 100 : 120;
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
      <rect x="1" y="1" width={l - 2} height="40" rx="6" style={{ fill: vif }} />
      {[56, 70, 84, 98].map((y, i) => (
        <rect
          key={y}
          x="12"
          y={y}
          width={i === 3 ? l * 0.4 : l - 24}
          height="6"
          rx="3"
          style={{ fill: vif, opacity: 0.35 }}
        />
      ))}
      <rect x="12" y="124" width="26" height="26" rx="4" style={{ fill: vif, opacity: 0.55 }} />
    </svg>
  );
}
