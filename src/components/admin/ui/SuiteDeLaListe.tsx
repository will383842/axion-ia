// Pied d'une liste paginée par curseur (IMP-20) : dit combien de lignes sont affichées et mène à la suite.
// Jamais de plafond muet : s'il y a une suite, le lien est là ; sinon la liste dit qu'elle est complète.
import Link from "next/link";

interface Props {
  affichees: number;
  /** Total connu (compteur de l'onglet), s'il existe. */
  total?: number | undefined;
  suite: boolean;
  /** Adresse de la page suivante (curseur déjà dans l'adresse). */
  hrefSuite: string | null;
  /** Adresse de la première page, affichée quand on n'y est pas. */
  hrefDebut?: string | undefined;
}

export function SuiteDeLaListe({ affichees, total, suite, hrefSuite, hrefDebut }: Props) {
  return (
    <nav
      aria-label="Pagination de la liste"
      className="mt-[var(--space-admin-4)] flex flex-wrap items-center gap-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]"
    >
      <span>
        {affichees} ligne{affichees > 1 ? "s" : ""} affichée{affichees > 1 ? "s" : ""}
        {total !== undefined ? ` sur ${total}` : ""}
        {suite ? "" : " : la liste est complète."}
      </span>
      {hrefDebut ? (
        <Link href={hrefDebut} className="underline">
          Retour au début
        </Link>
      ) : null}
      {suite && hrefSuite ? (
        <Link href={hrefSuite} className="underline">
          Page suivante
        </Link>
      ) : null}
    </nav>
  );
}
