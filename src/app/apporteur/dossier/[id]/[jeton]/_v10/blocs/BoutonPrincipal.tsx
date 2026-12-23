import type { ReactNode } from "react";

/** L'action pleine en brique d'une zone : 56 px de haut, 17 px. Un lien. Serveur. */
export function BoutonPrincipal({
  href,
  children,
  className = "",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      className={`bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl px-6 text-[19px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${className}`}
    >
      {children}
    </a>
  );
}
