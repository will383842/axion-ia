/**
 * Barre d'appel collée au bas de l'écran au téléphone (maquettes 24-faq et 26-aiact), sans JavaScript : `position: sticky`
 * en fin de contenu (règle CSS), elle accompagne le défilement et se range au-dessus du pied de page. Cachée dès 768 px.
 * Écart connu : la maquette la fait apparaître après 60 % de la hauteur d'écran défilée.
 */
import Link from "next/link";

export function BarreAppel({ depuis }: { depuis: string }) {
  return (
    <div className="fq-pouce">
      <Link
        className="fq-btn"
        href={`/fr/appel?depuis=${encodeURIComponent(depuis)}`}
        prefetch={false}
      >
        Réserver un appel{" "}
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M5 12h13m-5-6 6 6-6 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </Link>
    </div>
  );
}
