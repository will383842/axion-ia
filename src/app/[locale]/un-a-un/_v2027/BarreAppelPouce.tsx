/**
 * Barre « Réserver un appel » fixe au téléphone (maquettes : `.pouce`), sans JavaScript : elle apparaît après 60 % de
 * hauteur d'écran défilée et se retire devant le pied de page (`animation-timeline: scroll()`, règle de
 * `coaching.css`). Repli sans cette règle : `position: sticky` en fin de contenu. Cachée dès 768 px.
 * Même rendu que `faq/_v2027/BarreAppel` (FAQ, blog), sans dépendre de la feuille de la FAQ.
 */
import Link from "next/link";
import { classeEvenementAppel, repereAppel } from "@/lib/appel/evenement-appel";

export function BarreAppelPouce({ depuis }: { depuis: string }) {
  return (
    <div className="p27-pouce">
      <Link
        className={`p27-pouce-btn ${classeEvenementAppel(repereAppel(depuis))}`.trim()}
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
