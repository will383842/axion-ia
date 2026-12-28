import type { ReactNode } from "react";

const VARIANTES = {
  brique:
    "bg-terracotta text-white bg-[linear-gradient(135deg,var(--color-terracotta-deep),var(--color-terracotta)_60%)] shadow-[0_8px_18px_-8px_var(--color-terracotta)] hover:bg-terracotta-deep hover:bg-none focus-visible:outline-terracotta",
  /** « Déclarer une entreprise » : jaune safran, texte encre (10,3:1). */
  safran:
    "bg-[var(--color-pep-safran)] text-ink shadow-[0_8px_20px_-8px_var(--color-pep-safran)] hover:bg-[var(--color-pep-jaune-clair)] focus-visible:outline-paper",
} as const;

/** L'action pleine d'une zone : 56 px de haut. Un lien. Serveur. */
export function BoutonPrincipal({
  href,
  children,
  className = "",
  variante = "brique",
}: {
  href: string;
  children: ReactNode;
  className?: string;
  variante?: keyof typeof VARIANTES;
}) {
  return (
    <a
      href={href}
      className={`inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full px-6 text-[19px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${VARIANTES[variante]} ${className}`}
    >
      {children}
    </a>
  );
}
