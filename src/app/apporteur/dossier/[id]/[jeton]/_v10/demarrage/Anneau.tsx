import { TEXTES_DEMARRAGE as T } from "../textes-v10/demarrage";

/**
 * L'anneau de « Bien démarrer » : n étapes faites sur N (N = 9 moins les « Pas pour moi »). SVG serveur,
 * aucun JavaScript. Brique sur sable ; le chiffre au centre est un texte, jamais la couleur seule.
 * C'est la SEULE exception à la règle « aucun décompte » validée par Will (A0-18, écrite par 34).
 */
export function Anneau({
  faites,
  total,
  taille = 120,
}: {
  faites: number;
  total: number;
  /** 56 sur l'Accueil, 120 sur la page. */
  taille?: number;
}) {
  const rayon = 52;
  const tour = 2 * Math.PI * rayon;
  const part = total > 0 ? Math.min(1, Math.max(0, faites / total)) : 0;
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: taille, height: taille }}
      data-anneau=""
      data-faites={faites}
      data-total={total}
    >
      <svg
        viewBox="0 0 130 130"
        role="img"
        aria-label={T.anneauAria(faites, total)}
        width={taille}
        height={taille}
      >
        <circle
          cx="65"
          cy="65"
          r={rayon}
          fill="none"
          stroke="var(--color-sand-deep)"
          strokeWidth="13"
        />
        <circle
          cx="65"
          cy="65"
          r={rayon}
          fill="none"
          stroke="var(--color-terracotta)"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={`${(part * tour).toFixed(1)} ${tour.toFixed(1)}`}
          transform="rotate(-90 65 65)"
        />
      </svg>
      <span
        aria-hidden="true"
        className="text-fg absolute inset-0 flex flex-col items-center justify-center leading-none"
      >
        <b className={taille >= 100 ? "text-[32px] font-extrabold" : "text-[20px] font-extrabold"}>
          {faites}
        </b>
        {taille >= 100 ? (
          <span className="text-fg-soft mt-1 text-[18px]">{`sur ${total}`}</span>
        ) : null}
      </span>
    </span>
  );
}
