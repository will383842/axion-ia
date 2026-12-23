// Évolution sur 12 mois : barres CSS (aucune bibliothèque cliente, budget bucket admin).
import {
  hauteursEnPourcent,
  type PointMois,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { cn } from "@/lib/utils";
import { eur, moisLisible } from "./format";
import { ETAT_SOURCE } from "./libelles";

export function SerieDouzeMois({ points }: { points: readonly PointMois[] }) {
  const hauteurs = hauteursEnPourcent(points.map((p) => p.facturesHtCents));
  return (
    <figure className="m-0">
      <div className="flex h-40 items-end gap-[var(--space-admin-2)]">
        {points.map((p, i) => (
          <div key={p.periode} className="flex h-full flex-1 flex-col justify-end">
            <div
              data-barre
              role="img"
              aria-label={`${moisLisible(p.periode)} : ${eur(p.facturesHtCents)} HT facturés (${ETAT_SOURCE[p.source]})`}
              title={`${moisLisible(p.periode)} : ${eur(p.facturesHtCents)} HT facturés (${ETAT_SOURCE[p.source]})`}
              style={{ height: `${hauteurs[i]}%` }}
              className={cn(
                "rounded-t",
                p.facturesHtCents > 0 && "min-h-px",
                p.source === "releves"
                  ? "bg-[color:var(--color-admin-accent)]"
                  : "bg-[color:var(--color-admin-neutral-soft)]",
              )}
            />
          </div>
        ))}
      </div>
      <div className="mt-[var(--space-admin-1)] flex gap-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
        {points.map((p) => (
          <span key={p.periode} className="flex-1 text-center">
            {`${p.periode.slice(5)}/${p.periode.slice(2, 4)}`}
          </span>
        ))}
      </div>
      <figcaption className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Facturé HT : autofactures émises chaque mois. La dernière barre est le mois des cartes.
        Terracotta : relevés déjà préparés, hors relevés correctifs, avant avoirs. Gris : calcul
        direct, indicatif, hors lignes reprises par un avoir. « En attente HT » n&apos;est pas dans
        ce graphique.
      </figcaption>
      <details className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
        <summary>Voir les montants mois par mois</summary>
        <table className="mt-[var(--space-admin-2)] w-full text-left">
          <caption className="sr-only">Facturé HT par mois</caption>
          <thead>
            <tr>
              <th scope="col">Mois</th>
              <th scope="col" className="text-right">
                Facturé HT
              </th>
              <th scope="col" className="pl-[var(--space-admin-3)]">
                Source
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.periode} className="border-t border-[color:var(--color-admin-border)]">
                <th scope="row" className="font-normal">
                  {moisLisible(p.periode)}
                </th>
                <td className="text-right">{eur(p.facturesHtCents)}</td>
                <td className="pl-[var(--space-admin-3)]">{ETAT_SOURCE[p.source]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
