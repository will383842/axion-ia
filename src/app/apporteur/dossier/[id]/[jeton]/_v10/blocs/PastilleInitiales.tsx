/** Liste fermée de jetons de la charte : fond doux, texte --color-fg dessus (contraste tenu). */
const FONDS = [
  "bg-[var(--color-pep-prune-soft)]",
  "bg-[var(--color-pep-or-soft)]",
  "bg-[var(--color-pep-vert-soft)]",
  "bg-[var(--color-pep-anis-soft)]",
  "bg-[var(--color-pep-framboise-soft)]",
  "bg-[var(--color-pep-creme-abricot)]",
] as const;

const BRIQUE =
  "bg-terracotta bg-[linear-gradient(135deg,var(--color-terracotta-deep),var(--color-terracotta)_60%)] text-white";

/** Hachage stable (même nom = même couleur, d'un rendu à l'autre). */
function indice(nom: string): number {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return h % FONDS.length;
}

/** Les initiales : première lettre des deux premiers mots, en majuscules ; « ? » si le nom est vide. */
export function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return mots.length === 0 ? "?" : mots.map((m) => m.charAt(0).toLocaleUpperCase("fr")).join("");
}

/** Pastille ronde d'initiales, décorative (le nom est toujours écrit à côté). Serveur. */
export function PastilleInitiales({
  nom,
  className = "size-10 text-[18px]",
  brique = false,
}: {
  nom: string;
  /** L'apporteur lui-même, sans photo : dégradé brique, initiale blanche (les entreprises gardent les fonds doux). */
  brique?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-extrabold ${brique ? BRIQUE : `text-fg ${FONDS[indice(nom.trim())]}`} ${className}`}
    >
      {initiales(nom)}
    </span>
  );
}
