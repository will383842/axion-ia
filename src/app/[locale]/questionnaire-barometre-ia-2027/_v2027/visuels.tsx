/**
 * Pictogrammes propres au « Questionnaire du Baromètre » v2027. Trait seul, couleur héritée (`currentColor`) :
 * aucune couleur écrite ici. Composants serveur, décoratifs.
 */
import type { ReactNode } from "react";

const TRACES = {
  verrou: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  horloge: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2M9.5 2.5h5" />
    </>
  ),
  retour: (
    <>
      <path d="M4 9h10a5 5 0 0 1 0 10H9" />
      <path d="M8 5L4 9l4 4" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type NomPicto = keyof typeof TRACES;

export function Picto({ nom }: { nom: NomPicto }) {
  return (
    <svg
      className="qb-picto"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRACES[nom]}
    </svg>
  );
}
