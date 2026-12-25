/**
 * Barre d'appel fixe au téléphone (maquettes 24-faq : hub, thématique, fiche), sans JavaScript : elle apparaît après 60 %
 * de la hauteur d'écran défilée et se retire devant le pied de page, pilotée par `animation-timeline: scroll()` (règle CSS).
 * Repli sans cette règle : `position: sticky` en fin de contenu. Cachée dès 768 px.
 */
import Link from "next/link";
import { classeEvenementAppel, repereAppel } from "@/lib/appel/evenement-appel";

export function BarreAppel({ depuis }: { depuis: string }) {
  return (
    <div className="fq-pouce">
      <Link
        className={`fq-btn ${classeEvenementAppel(repereAppel(depuis))}`.trim()}
        href="/fr/appel"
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
