import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

/**
 * « La plus remise » : la pastille sombre à étoile de la maquette jugée. L'étoile est dessinée ici, côté serveur :
 * dans `icones.ts`, importé par des composants client, elle pèserait sur le navigateur.
 */
export function PastilleVedette(): React.JSX.Element {
  return (
    <p className="bg-mocha text-mocha-fg inline-flex items-center gap-2 rounded-full px-4 py-1 text-[18px] font-bold">
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.9z" />
      </svg>
      {T.vedette.titre}
    </p>
  );
}
