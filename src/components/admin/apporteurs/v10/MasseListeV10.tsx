/**
 * Console V10, liste des apporteurs : barre des actions groupées et liste des refus.
 * Composants SERVEUR, zéro JavaScript : les cases du tableau appartiennent à ce formulaire.
 */
import Link from "next/link";

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";

import { MOTIFS_DE_REFUS, type CodeRefus, type GesteMasse } from "./masse-liste";

export function RefusMasseV10({
  base,
  refus,
  lignes,
}: {
  base: string;
  refus: ReadonlyArray<{ id: string; code: CodeRefus }>;
  lignes: ReadonlyArray<{ id: string; nom: string }>;
}): React.ReactElement | null {
  if (refus.length === 0) return null;
  return (
    <ul aria-label="Dossiers refusés" className="admin-alert admin-alert-error">
      {refus.map((r) => (
        <li key={r.id}>
          <Link href={`${base}/${r.id}`} className="underline">
            {lignes.find((l) => l.id === r.id)?.nom ?? "Ouvrir la fiche"}
          </Link>{" "}
          : {MOTIFS_DE_REFUS[r.code]}
        </li>
      ))}
    </ul>
  );
}

export function BarreMasseV10({
  geste,
  action,
  adminPrefix,
  onglet,
  requete,
  page,
}: {
  geste: GesteMasse;
  action: (fd: FormData) => Promise<void>;
  adminPrefix: string;
  onglet: string;
  requete: string;
  page: number;
}): React.ReactElement {
  const classer = geste === "classer";
  return (
    <form
      id="actions-masse"
      action={action}
      aria-label="Actions groupées"
      className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-4"
    >
      <input type="hidden" name="adminPrefix" value={adminPrefix} />
      <input type="hidden" name="onglet" value={onglet} />
      <input type="hidden" name="requete" value={requete} />
      <input type="hidden" name="page" value={page} />
      <p className="text-[color:var(--color-admin-fg-muted)]">
        {classer
          ? "Pour les dossiers cochés, jamais signés : ils sortent des listes et leur lien cesse de fonctionner. Rien n'est effacé, aucun e-mail ne part."
          : "Pour les dossiers cochés, jamais signés : ils reviennent dans les listes avec un nouveau lien. Aucun e-mail ne part maintenant. Si le premier lien a été envoyé il y a moins de 14 jours, le rappel automatique habituel peut partir ensuite, avec le nouveau lien."}
      </p>
      {classer ? (
        <label className="flex flex-col gap-1">
          Motif du classement (le même pour tous)
          <input name="motif" required minLength={3} maxLength={500} className="admin-input" />
        </label>
      ) : null}
      <label className="flex min-h-[44px] items-center gap-2">
        <input type="checkbox" name="compris" value="oui" required className="size-5" />
        Je confirme pour les dossiers cochés
      </label>
      <div>
        <BoutonEnvoi className="admin-button-secondary">
          {classer ? "Classer les dossiers cochés" : "Remettre les dossiers cochés"}
        </BoutonEnvoi>
      </div>
    </form>
  );
}
