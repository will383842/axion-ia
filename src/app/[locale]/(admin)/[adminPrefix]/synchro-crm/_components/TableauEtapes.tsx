/**
 * « Apporteurs au CRM » : des nombres par étape, jamais un nom. Tableau large, une carte par
 * étape sur téléphone. Une lecture en panne dit « non disponible », jamais 0.
 */
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import { ETAPES_CRM, LIBELLE_ETAPE_CRM } from "@/lib/commercial-application/etapes-crm";
import type { BilanEtapes, LigneBilan, MotifBilan } from "@/server/crm-sync/bilan-etapes";

const LIBELLE_MOTIF: Record<MotifBilan, string> = {
  non_informe: "pas encore informés",
  opposition: "opposés ou effacés",
  essai: "essais",
  offre: "venus d'une offre d'emploi ou sans accord de contact",
  sans_adresse: "sans adresse",
  illisible: "illisibles",
  sans_suite_jamais: "sans suite avant tout envoi",
  corbeille: "à la corbeille",
  anomalie: "à vérifier",
  hors: "autres",
};

const COLONNES: readonly (readonly [keyof LigneBilan, string])[] = [
  ["console", "Console"],
  ["aJour", "À jour"],
  ["aEnvoyer", "À envoyer"],
  ["refuses", "Refusés"],
  ["nonEnvoyes", "Non envoyés"],
];

const TEXTE = "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";
const DOUX = "text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]";
const CELLULE = `px-[var(--space-admin-4)] py-[var(--space-admin-3)] ${TEXTE}`;

export function TableauEtapes({
  bilan,
  effacements,
}: {
  bilan: BilanEtapes | "non_disponible";
  /** `null` : réservé aux administrateurs. */
  effacements: number | "non_disponible" | null;
}): React.ReactElement {
  const valeur = (l: LigneBilan, c: keyof LigneBilan): string =>
    bilan !== "non_disponible" && !bilan.detailEnvoi && c !== "console" && c !== "nonEnvoyes"
      ? "—"
      : String(l[c]);
  const motifs =
    bilan === "non_disponible"
      ? []
      : (Object.entries(bilan.motifs) as [MotifBilan, number][]).filter(([, n]) => n > 0);
  const vide = bilan !== "non_disponible" && ETAPES_CRM.every((e) => bilan.lignes[e].console === 0);

  return (
    <AdminCard className="mb-[var(--space-admin-6)]">
      <h2 className="admin-h3">Apporteurs au CRM</h2>
      {bilan === "non_disponible" ? (
        <p className={`mt-[var(--space-admin-3)] ${TEXTE}`}>Comptage non disponible.</p>
      ) : vide ? (
        <p className={`mt-[var(--space-admin-3)] ${TEXTE}`}>Aucun apporteur à compter.</p>
      ) : (
        <>
          <div className="mt-[var(--space-admin-4)] hidden overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] sm:block">
            <table className="w-full border-collapse">
              <thead className="border-b border-[color:var(--color-admin-border)]">
                <tr>
                  <th className={`${CELLULE} text-left font-semibold`}>Étape</th>
                  {COLONNES.map(([c, titre]) => (
                    <th key={c} className={`${CELLULE} text-right font-semibold`}>
                      {titre}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ETAPES_CRM.map((e) => (
                  <tr
                    key={e}
                    className="border-b border-[color:var(--color-admin-border)] last:border-b-0"
                  >
                    <th scope="row" className={`${CELLULE} text-left font-normal`}>
                      <AdminBadge>{LIBELLE_ETAPE_CRM[e]}</AdminBadge>
                    </th>
                    {COLONNES.map(([c]) => (
                      <td key={c} className={`${CELLULE} text-right tabular-nums`}>
                        {valeur(bilan.lignes[e], c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-[var(--space-admin-4)] space-y-[var(--space-admin-3)] sm:hidden">
            {ETAPES_CRM.map((e) => (
              <li
                key={e}
                className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
              >
                <AdminBadge>{LIBELLE_ETAPE_CRM[e]}</AdminBadge>
                <dl className="mt-[var(--space-admin-2)] grid grid-cols-2 gap-x-[var(--space-admin-4)]">
                  {COLONNES.map(([c, titre]) => (
                    <div key={c} className="flex justify-between gap-[var(--space-admin-2)]">
                      <dt className={DOUX}>{titre}</dt>
                      <dd className={`${TEXTE} tabular-nums`}>{valeur(bilan.lignes[e], c)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          {!bilan.detailEnvoi && (
            <p className={`mt-[var(--space-admin-3)] ${TEXTE}`}>
              Le site n&apos;a pas la configuration du canal : « à jour », « à envoyer » et «
              refusés » ne peuvent pas être distingués.
            </p>
          )}
          {motifs.length > 0 && (
            <p className={`mt-[var(--space-admin-3)] ${TEXTE}`}>
              <span className="font-semibold">Non envoyés : </span>
              {motifs.map(([m, n]) => `${LIBELLE_MOTIF[m]} ${n}`).join(" · ")}
            </p>
          )}
          {bilan.detailEnvoi && bilan.clotures > 0 && (
            <p className={`mt-[var(--space-admin-2)] ${TEXTE}`}>
              En plus, anciennes fiches à clore au CRM : {bilan.clotures}.
            </p>
          )}
          {bilan.detailEnvoi && bilan.ignores > 0 && (
            <p className={`mt-[var(--space-admin-2)] ${TEXTE}`}>
              Parmi les refusés, ignorés par le CRM : {bilan.ignores}.
            </p>
          )}
        </>
      )}
      {effacements !== null && (
        <p className={`mt-[var(--space-admin-3)] ${TEXTE}`}>
          <span className="font-semibold">
            Sous contrat avec une trace d&apos;effacement sur une adresse :{" "}
          </span>
          {effacements === "non_disponible" ? "non disponible" : effacements}
        </p>
      )}
      <p className={`mt-[var(--space-admin-3)] ${DOUX}`}>
        Comptage comme si l&apos;envoi était allumé. Ce site ne connaît que ses propres réglages :
        ceux du worker, qui envoie, peuvent différer.
      </p>
    </AdminCard>
  );
}
