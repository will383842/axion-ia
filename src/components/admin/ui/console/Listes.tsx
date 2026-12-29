/**
 * Listes du nouveau dessin : lignes cliquables (avatar, titre, sous-titre, valeur, chevron) et
 * couples libellé / valeur (récapitulatif d'un tiroir).
 */
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function ListeLignes({
  nom,
  children,
}: {
  nom?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <ul
      {...(nom ? { "aria-label": nom } : {})}
      className="carte divide-y divide-[color:var(--cd-trait)] overflow-hidden"
    >
      {children}
    </ul>
  );
}

const LIGNE =
  "flex min-h-[64px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-[color:var(--cd-ivoire)] sm:px-5";

export function Ligne({
  debut,
  titre,
  sous,
  bout,
  href,
  onClick,
  nom,
}: {
  debut?: React.ReactNode;
  titre: React.ReactNode;
  sous?: React.ReactNode;
  /** Valeur ou pastille à droite. */
  bout?: React.ReactNode;
  href?: string;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  /** Nom lu si le texte visible ne dit pas le geste. */
  nom?: string;
}): React.ReactElement {
  const corps = (
    <>
      {debut}
      <span className="flex-1 [overflow-wrap:anywhere]">
        <span className="block text-[16px] leading-tight font-semibold">{titre}</span>
        {sous ? (
          <span className="block text-[15px] text-[color:var(--cd-doux)]">{sous}</span>
        ) : null}
      </span>
      {bout}
      {href || onClick ? (
        <ChevronRight
          size={18}
          aria-hidden="true"
          className="shrink-0 text-[color:var(--cd-controle)]"
        />
      ) : null}
    </>
  );
  const etiquette = nom ? { "aria-label": nom } : {};
  return (
    <li>
      {href ? (
        <Link href={href} className={LIGNE} {...etiquette}>
          {corps}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={LIGNE} {...etiquette}>
          {corps}
        </button>
      ) : (
        <div className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2 sm:px-5">{corps}</div>
      )}
    </li>
  );
}

export function Couples({
  couples,
}: {
  couples: ReadonlyArray<readonly [string, React.ReactNode]>;
}): React.ReactElement {
  return (
    <dl className="text-[16px]">
      {couples.map(([libelle, valeur]) => (
        <div
          key={libelle}
          className="flex justify-between gap-4 border-t border-[color:var(--cd-trait)] py-2.5 first:border-0"
        >
          <dt className="text-[color:var(--cd-doux)]">{libelle}</dt>
          <dd className="text-right font-semibold [overflow-wrap:anywhere]">{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}
