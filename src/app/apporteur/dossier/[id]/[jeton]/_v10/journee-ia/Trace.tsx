// Les pictogrammes de la maquette que le jeu d'icônes commun n'a pas : la tirelire et la courbe qui monte
// (le but), la flèche qui revient, la bulle et le lien vers une page.

const TRACES = {
  marges:
    "M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5M2 9v1c0 1.1.9 2 2 2h1M16 11h.01",
  chiffre: "M22 7l-8.5 8.5-5-5L2 17M16 7h6v6",
  revient: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  bulle: "M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5z",
  page: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
} as const;

export function Trace({ nom, className }: { nom: keyof typeof TRACES; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="26"
      height="26"
      className={className}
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
