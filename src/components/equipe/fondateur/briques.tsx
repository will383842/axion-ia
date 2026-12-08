// Briques partagées de la page fondateur v8 (Server Components, aucun JS client).
// Couleurs : jetons `--color-pep-fondateur-*` (charte § 5.5) et socle ; aucune valeur hex ici.

import { T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import type { ReactNode } from "react";

/** Tracés des icônes de la maquette v8 (SVG au trait, `currentColor`). */
const TRACES = {
  horloge: ["M12 7v5l3 2"],
  hausse: ["M3 17l6-6 4 4 8-8M15 7h6v6"],
  barres: ["M4 20V10M10 20V4M16 20v-7M22 20H2"],
  monnaie: [
    "M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.4-2.5-1.2M12 6.5V8m0 8v1.5",
  ],
  lieu: ["M12 21s-6.5-5.4-6.5-10.2a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Z"],
  bouclier: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6Z", "M9 12l2 2 4-4"],
  drapeau: ["M5 21V4M5 4h11l-2 4 2 4H5"],
  liste: ["M8 9l2 2 3-3M8 16h8"],
  puce: ["M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"],
  fleche: ["M4 12h15m-5-5 5 5-5 5"],
  diplome: ["M2 9.5 12 4.5l10 5-10 5Z", "M6 12.2v4.3c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.3"],
  soleil: [
    "M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9",
  ],
  couronne: ["M3 18h18l-1.5-10-5 4L12 5l-2.5 7-5-4Z"],
  groupe: ["M2.5 20c0-3.6 2.4-6 5.5-6s5.5 2.4 5.5 6M15 14.4c3.3-.6 6.4 1.2 6.9 5.6"],
  rouage: [
    "M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1",
  ],
} as const;

/** Formes pleines complémentaires (cercles, rectangles) de certaines icônes. */
const FORMES: Partial<Record<keyof typeof TRACES, ReactNode>> = {
  horloge: <circle cx="12" cy="12" r="9" />,
  monnaie: <circle cx="12" cy="12" r="9" />,
  lieu: <circle cx="12" cy="10.8" r="2.2" />,
  liste: <rect x="4" y="3" width="16" height="18" rx="3" />,
  puce: <rect x="6" y="6" width="12" height="12" rx="2" />,
  soleil: <circle cx="12" cy="12" r="4.2" />,
  groupe: (
    <>
      <circle cx="8" cy="8" r="3" />
      <circle cx="17.2" cy="9.2" r="2.4" />
    </>
  ),
  rouage: <circle cx="12" cy="12" r="3" />,
};

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, className = "size-7" }: { nom: NomIcone; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={`flex-none fill-none stroke-current ${className}`}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {FORMES[nom]}
      {TRACES[nom].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export type FondSection = "nuit" | "ivoire" | "blanc" | "terracotta";

const FONDS: Record<FondSection, string> = {
  nuit: "bg-pep-fondateur-nuit text-white",
  ivoire: "bg-bg text-fg",
  blanc: "bg-white text-fg",
  terracotta: "bg-pep-fondateur-terracotta text-white",
};

/** Section de la page : fond, marges, largeur de lecture bornée (64rem). */
export function SectionFondateur({
  id,
  titreId,
  fond,
  bloc,
  children,
}: {
  id?: string;
  titreId: string;
  fond: FondSection;
  bloc: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={titreId}
      data-bloc={bloc}
      data-fond={fond}
      className={`py-9 ${FONDS[fond]}`}
    >
      <div className="mx-auto w-full max-w-5xl px-5">{children}</div>
    </section>
  );
}

export const CLASSE_H2 = "font-serif mb-2 text-[length:var(--fs-h2)] leading-tight font-semibold";

/** Carte : filet terracotta sur clair, filet doré sur sombre. */
export function Carte({ sombre = false, children }: { sombre?: boolean; children: ReactNode }) {
  return (
    <div
      className={
        sombre
          ? "border-t-pep-fondateur-or rounded-xl border border-t-4 border-white/20 bg-white/10 px-4 py-3.5"
          : "border-border border-t-pep-fondateur-terracotta rounded-xl border border-t-4 bg-white px-4 py-3.5"
      }
    >
      {children}
    </div>
  );
}

export const CLASSE_BOUTON_PRINCIPAL =
  "inline-flex min-h-12 items-center rounded-lg border-2 border-pep-fondateur-or bg-pep-fondateur-terracotta px-6 py-2.5 text-[length:var(--fs-btn)] font-bold text-white no-underline hover:bg-pep-fondateur-terracotta-fonce focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pep-fondateur-or";

export const CLASSE_BOUTON_SECONDAIRE =
  "inline-flex min-h-12 items-center rounded-lg border-2 border-pep-fondateur-or px-6 py-2.5 text-[length:var(--fs-btn)] font-bold text-pep-fondateur-or no-underline hover:bg-white/10 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pep-fondateur-or";

/** Étiquette « exemple » : toute illustration chiffrée ou schématique la porte. */
export function EtiquetteExemple() {
  return (
    <span
      className={`bg-pep-fondateur-or text-pep-fondateur-nuit inline-block rounded px-1.5 py-px align-middle ${T_PETIT} font-extrabold`}
    >
      exemple
    </span>
  );
}

/** Format d'une date ISO en français long (« 8 décembre 2026 »), fuseau de Paris. */
export function dateLongue(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(new Date(iso));
}
