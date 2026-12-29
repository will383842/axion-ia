/**
 * Bouton rond-carré à icône seule, 44 px, avec nom lu et bulle. Lien si `href`, sinon bouton
 * (dans un formulaire : `type="submit"`).
 */
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

const CLASSE =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] border border-[color:var(--cd-controle)] bg-white text-[color:var(--cd-brique-fonce)] hover:bg-[color:var(--cd-brique-doux)]";

export function BoutonIcone({
  icone: Icone,
  nom,
  href,
  type = "button",
  onClick,
}: {
  icone: LucideIcon;
  nom: string;
  href?: string;
  type?: "button" | "submit";
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
}): React.ReactElement {
  if (href) {
    return (
      <Link href={href} aria-label={nom} title={nom} className={CLASSE}>
        <Icone size={20} aria-hidden="true" />
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} aria-label={nom} title={nom} className={CLASSE}>
      <Icone size={20} aria-hidden="true" />
    </button>
  );
}
