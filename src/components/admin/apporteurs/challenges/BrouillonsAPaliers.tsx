// Aperçu d'un brouillon à niveaux et liste des brouillons : relire, reprendre, mettre à l'écart.
// Aucun nom d'apporteur.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import Link from "next/link";

import { AdminCard } from "@/components/admin/ui";
import { ecarterBrouillonAction } from "@/features/apporteurs-reseau/actions-challenges-console";
import {
  phraseDeMarche,
  type Marche,
} from "@/features/apporteurs-reseau/challenge-reglement-genere";

export interface BrouillonAPaliers {
  id: string;
  titre: string;
  periode: string;
  reglement: string;
  marches: Marche[];
}

export function BrouillonsAPaliers({
  base,
  brouillons,
  vu,
}: {
  base: string;
  brouillons: BrouillonAPaliers[];
  vu: string | undefined;
}) {
  if (brouillons.length === 0) return null;
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">Brouillons à niveaux</h2>
      <ul className="flex flex-col gap-[var(--space-admin-4)]">
        {brouillons.map((b) => (
          <li key={b.id} className="flex flex-col gap-2 break-words">
            <p>
              <strong>{b.titre}</strong>, {b.periode}
            </p>
            <details open={vu === b.id}>
              <summary className="underline">Aperçu</summary>
              <ul className="list-disc pl-5">
                {b.marches.map((m) => (
                  <li key={m.seuil}>{phraseDeMarche(m)}</li>
                ))}
              </ul>
              <p className="whitespace-pre-line">{b.reglement}</p>
            </details>
            <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
              <Link href={`${base}/${b.id}`} className="underline">
                Ouvrir pour publier
              </Link>
              <Link href={`${base}/nouveau?depuis=${b.id}`} className="underline">
                Reprendre dans un nouveau brouillon
              </Link>
              <form action={ecarterBrouillonAction} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={b.id} />
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="confirmer" value="oui" required />
                  <span>Confirmer la mise à l&apos;écart</span>
                </label>
                <BoutonEnvoi className="admin-button">Mettre à l&apos;écart</BoutonEnvoi>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}
