/**
 * Barres par période. Les montants viennent du serveur et sont écrits par `format`, fourni par
 * l'appelant : le composant n'écrit ni montant ni unité lui-même.
 */
import { cn } from "@/lib/utils";

export interface PointHistogramme {
  libelle: string;
  valeur: number;
}

export function Histogramme({
  points,
  dit,
  format,
  hauteur = 190,
  courant,
  prevu,
}: {
  points: ReadonlyArray<PointHistogramme>;
  /** Titre lu avec les valeurs. */
  dit: string;
  format: (valeur: number) => string;
  hauteur?: number;
  /** Libellé de la période en cours, mise en avant. */
  courant?: string;
  /** Libellé d'une période seulement prévue : barre hachurée. */
  prevu?: string;
}): React.ReactElement {
  const max = Math.max(1, ...points.map((p) => p.valeur));
  const serre = points.length > 6;
  return (
    <div
      role="img"
      aria-label={`${dit} : ${points.map((p) => `${p.libelle} ${format(p.valeur)}`).join(", ")}`}
      className="flex items-end gap-[4px] sm:gap-[8px]"
    >
      {points.map((p, i) => {
        const ici = p.libelle === courant;
        return (
          <div
            key={`${p.libelle}-${i}`}
            aria-hidden="true"
            className="flex flex-1 flex-col items-center justify-end"
          >
            <span
              className={cn(
                "relative z-[1] mb-1 text-[14px] whitespace-nowrap",
                ici
                  ? "font-bold text-[color:var(--cd-brique-fonce)]"
                  : "text-[color:var(--cd-doux)]",
                serre && !ici && "max-sm:hidden",
              )}
            >
              {p.valeur ? format(p.valeur) : ""}
            </span>
            <span
              className={cn("monte w-full rounded-t-[6px]", p.libelle === prevu && "hachure")}
              style={{
                height: Math.max(3, (hauteur * p.valeur) / max),
                background:
                  p.libelle === prevu
                    ? undefined
                    : ici
                      ? "var(--cd-brique)"
                      : p.valeur
                        ? "var(--cd-brique-clair)"
                        : "var(--cd-trait)",
                animationDelay: `${i * 25}ms`,
              }}
            />
            <span
              className={cn("mt-2 text-[14px]", ici ? "font-bold" : "text-[color:var(--cd-doux)]")}
            >
              <span className="max-sm:hidden">{p.libelle}</span>
              <span className="sm:hidden">
                {serre ? (p.libelle[0] ?? "").toLocaleUpperCase("fr-FR") : p.libelle}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
