/**
 * Feuille de style commune aux trois corps Secteurs v2027 (hub, fiche, secteur × activité). Les blocs partagés sont
 * dans `blocs.tsx` ; `BrasDroit` sert à la page « pour <public> ».
 */
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";

export const CLE_FEUILLE = "secteurs";

export function Feuille() {
  return <FeuillePage2027 cle={CLE_FEUILLE} />;
}

/** Bras droit IA : la ligne validée, rien d'autre (aucune fonction citée, registre du 16/12). */
export function BrasDroit() {
  return (
    <Section fond="mocha" id="bras-droit" etiquette="t-bras">
      <div className="sc-bd">
        <div>
          <Titre niveau={2} id="t-bras" texte={{ avant: "Le ", accent: "Bras droit IA" }} />
          <p data-bd>{BRAS_DROIT_IA.ligne}</p>
        </div>
        <div className="vis">
          <svg viewBox="0 0 320 300" aria-hidden="true" focusable="false">
            <rect x="30" y="224" width="260" height="46" rx="10" fill="var(--color-pep-safran)" />
            <rect
              x="48"
              y="238"
              width="90"
              height="10"
              rx="5"
              fill="var(--color-ink)"
              opacity=".5"
            />
            <rect x="52" y="160" width="100" height="56" rx="10" fill="var(--color-mocha-fg)" />
            <rect
              x="168"
              y="160"
              width="100"
              height="56"
              rx="10"
              fill="var(--color-terracotta-on-mocha)"
            />
            <rect
              x="100"
              y="96"
              width="100"
              height="56"
              rx="10"
              fill="var(--color-pep-vert-light)"
            />
            <g transform="rotate(8 236 56)">
              <rect
                x="196"
                y="28"
                width="90"
                height="52"
                rx="10"
                fill="none"
                stroke="var(--color-pep-jaune-clair)"
                strokeWidth="4"
                strokeDasharray="8 8"
              />
            </g>
            <path
              d="M236 20v16M228 28h16"
              stroke="var(--color-pep-jaune-clair)"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </Section>
  );
}
