"use client";
// use-client: état ouvert/fermé, focus et page courante dans le navigateur.

import type { CSSProperties, ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";

interface NavLinkProps {
  /** Chemin sans préfixe de langue (comme pour le `Link` de next-intl). */
  href: string;
  className: string;
  children: ReactNode;
  style?: CSSProperties;
  "aria-label"?: string;
  /** Mesure de l'événement d'appel (Plausible), posée sur le lien quand il y en a une. */
  "data-cta"?: string;
}

/** Vrai quand `pathname` est `href` ou une page située dessous (`/faq` vaut pour `/faq/ai-act-2026`). */
export function estPageCourante(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Lien de navigation qui sait où l'on est : `aria-current="page"` sur la page courante. Le soulignement
 * (barre), le repère du menu téléphone et le cerclage de la carte « Journée IA » sont du CSS posé sur
 * `[aria-current]` (`nav-2027.css`) : l'état n'est JAMAIS porté par la seule couleur (WCAG 1.4.1).
 *
 * Seul composant client de la barre avec le menu déroulant et le tiroir : il lit `usePathname`.
 */
export function NavLink({ href, className, children, ...rest }: NavLinkProps) {
  const pathname = usePathname();
  return (
    <Link
      href={href as never}
      aria-current={estPageCourante(pathname, href) ? "page" : undefined}
      className={className}
      {...rest}
    >
      {children}
    </Link>
  );
}
