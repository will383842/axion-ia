"use client";
// use-client: un double-clic enverrait deux POST ; le second, qui trouve un lien déjà servi, l'emporterait à l'écran.

import { useRef, type ReactNode } from "react";

/** Un `<form method="post">` ordinaire (il marche sans JavaScript) qui ignore le second envoi. */
export function FormulaireUneFois({
  action,
  className,
  children,
}: {
  action: string;
  className?: string;
  children: ReactNode;
}) {
  const dernierEnvoi = useRef(0);
  return (
    <form
      method="post"
      action={action}
      className={className}
      onSubmit={(e) => {
        const maintenant = Date.now();
        if (maintenant - dernierEnvoi.current < 5000) e.preventDefault();
        else dernierEnvoi.current = maintenant;
      }}
    >
      {children}
    </form>
  );
}
