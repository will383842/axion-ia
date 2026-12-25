/**
 * Pictos de la FAQ v2027 (symboles de la maquette 24-faq, tracés à l'identique) : composants SERVEUR, aucun JavaScript.
 * Décoratifs (`aria-hidden`) : le libellé voisin porte le sens.
 */
import type { ReactNode } from "react";

const TRACES: Record<string, ReactNode> = {
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h0" strokeLinecap="round" />
    </>
  ),
  form: <path d="M22 10 12 5 2 10l10 5 10-5Z M6 12v5c3 2 9 2 12 0v-5" strokeLinejoin="round" />,
  cog: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path
        d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"
        strokeLinecap="round"
      />
    </>
  ),
  audit: (
    <>
      <path
        d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  calc: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" strokeLinecap="round" />
    </>
  ),
  scale: (
    <path
      d="M12 3v18M6 21h12M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  web: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
    </>
  ),
  talk: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" strokeLinejoin="round" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" strokeLinecap="round" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />,
  pen: (
    <path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" strokeLinecap="round" strokeLinejoin="round" />
  ),
  rss: (
    <>
      <path d="M5 5a14 14 0 0 1 14 14M5 11a8 8 0 0 1 8 8" strokeLinecap="round" />
      <circle cx="6" cy="18" r="1.6" fill="currentColor" />
    </>
  ),
};

/** Picto de thème, par identifiant de thème du corpus (sujets de la maquette). */
export const ICONE_THEME: Record<string, keyof typeof TRACES> = {
  general: "help",
  interventions: "form",
  implementation: "cog",
  audit: "audit",
  pricing: "calc",
  process: "scale",
  "sites-web": "web",
  "un-a-un": "talk",
};

export function Pic({ nom, className }: { nom: string; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      focusable="false"
    >
      {TRACES[nom] ?? TRACES.help}
    </svg>
  );
}

/** Médaillon décoratif du héros d'une fiche (maquette 24-faq) : picto du thème et mot « Réponse ». */
export function Medaillon({ nom }: { nom: string }) {
  return (
    <svg
      className="fq-deco"
      viewBox="0 0 400 400"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="200" cy="200" r="184" fill="var(--color-ink)" />
      <circle
        cx="200"
        cy="200"
        r="184"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="5"
        strokeDasharray="2 16"
        strokeLinecap="round"
      />
      <g transform="translate(138 52) scale(5.2)" color="var(--color-pep-safran)">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {TRACES[nom] ?? TRACES.help}
        </svg>
      </g>
      <text
        x="200"
        y="338"
        textAnchor="middle"
        fontWeight="700"
        fontSize="26"
        fill="var(--color-pep-jaune-clair)"
      >
        Réponse
      </text>
    </svg>
  );
}

/** Pictos « geste » de la maquette 26-aiact (traits fins, pastille braise). */
const GESTES: Record<string, ReactNode> = {
  clip: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1M9 11l2 2 4-4M9 17h6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5.5 5.5M8.5 10.5h4" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
      <path d="M16.5 5.5a3 3 0 0 1 0 5.5M18 14.5c1.8.8 3 2.5 3 5.5" />
    </>
  ),
  contract: (
    <>
      <path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 15h4" />
      <circle cx="16" cy="17.5" r="1.8" />
    </>
  ),
};
const POINT_GESTE: Record<string, [number, number]> = {
  clip: [15, 17],
  search: [10.5, 10.5],
  people: [9, 8],
  contract: [16, 17.5],
};

export function PicGeste({ nom }: { nom: string }) {
  const [cx, cy] = POINT_GESTE[nom] ?? [12, 12];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {GESTES[nom]}
      </g>
      <circle cx={cx} cy={cy} r="2" fill="var(--color-pep-braise)" />
    </svg>
  );
}

/** Coche et croix pleines de la maquette (colonnes « Nous faisons » / « Nous ne faisons pas »). */
export function PicOuiNon({ oui }: { oui: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity=".14" />
      <path
        d={oui ? "m7 12.5 3.2 3.2L17 8.8" : "m8.5 8.5 7 7m0-7-7 7"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
