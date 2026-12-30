// Pièces propres au lot 6-H11 (primes et budget) : absentes du socle commun 6-H1.

export function Retour({ ton, children }: { ton: "status" | "alert"; children: React.ReactNode }) {
  return (
    <p
      role={ton}
      className={`admin-alert ${ton === "status" ? "admin-alert-success" : "admin-alert-error"}`}
    >
      {children}
    </p>
  );
}

/** Jauge d'une valeur sur une échelle, avec au besoin le trait d'un seuil. Décor : le texte à côté dit tout. */
export function Jauge({
  valeur,
  max,
  seuil,
  couleur,
}: {
  valeur: number;
  max: number;
  seuil?: number | null;
  couleur: string;
}) {
  const part = (v: number) => (max > 0 ? Math.min(100, Math.max(0, (100 * v) / max)) : 0);
  return (
    <span
      aria-hidden="true"
      className="relative block h-[14px] w-full rounded-full bg-[color:var(--cd-trait)]"
    >
      <span
        className="block h-full rounded-full"
        style={{ width: `${part(valeur)}%`, background: couleur }}
      />
      {seuil === null || seuil === undefined ? null : (
        <span
          className="absolute top-[-4px] h-[22px] w-[3px] bg-[color:var(--cd-brique)]"
          style={{ left: `${part(seuil)}%` }}
        />
      )}
    </span>
  );
}
