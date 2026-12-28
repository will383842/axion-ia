// Deux pictogrammes du « but » que le jeu d'icônes commun n'a pas : la tirelire et la courbe qui monte.

const TRACES = {
  marges:
    "M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5M2 9v1c0 1.1.9 2 2 2h1M16 11h.01",
  chiffre: "M22 7l-8.5 8.5-5-5L2 17M16 7h6v6",
} as const;

export function Trace({ nom }: { nom: keyof typeof TRACES }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="26"
      height="26"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}
