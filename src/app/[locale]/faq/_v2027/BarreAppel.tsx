"use client";
// use-client: barre d'appel collée au défilement (mobile)

/**
 * Barre d'appel fixe au téléphone (maquettes 24-faq et 26-aiact) : apparaît après 60 % de la hauteur d'écran défilée et
 * s'efface quand le pied de page entre dans l'écran. Présente seulement sous 768 px (règle CSS). Aucun saut de mise en page.
 */
import Link from "next/link";
import { useEffect, useState } from "react";

export function BarreAppel({ depuis }: { depuis: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const maj = () => {
      const pied = document.querySelector("footer");
      const bas = pied ? pied.getBoundingClientRect().top < window.innerHeight : false;
      setVisible(window.scrollY > window.innerHeight * 0.6 && !bas);
    };
    window.addEventListener("scroll", maj, { passive: true });
    maj();
    return () => window.removeEventListener("scroll", maj);
  }, []);

  return (
    <div className={visible ? "fq-pouce fq-pouce--on" : "fq-pouce"} aria-hidden={!visible}>
      <Link
        className="fq-btn"
        href={`/fr/appel?depuis=${encodeURIComponent(depuis)}`}
        prefetch={false}
        tabIndex={visible ? 0 : -1}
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
