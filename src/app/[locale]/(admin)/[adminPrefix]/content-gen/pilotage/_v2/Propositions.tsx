// Onglet « Propositions » (lot 3) : textes proposés en attente de décision. Composant serveur,
// formulaires natifs (aucun JavaScript client). Rien n'est écrit sans un clic « Valider ».
import { AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import {
  refuserPropositionSeo,
  validerPropositionSeo,
} from "@/server/actions/content-gen/pilotage-decider";
import type { PropositionEcran } from "@/server/seo-pilotage/ecran/decisions";

export const CHAMPS: Readonly<Record<string, string>> = {
  metaTitle: "Titre dans Google",
  metaDescription: "Description dans Google",
  body: "Texte de l'article",
};
export const libelleChamp = (c: string): string => CHAMPS[c] ?? c;
export const jourFr = (iso: string): string =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const BOUTON =
  "rounded border border-[color:var(--color-admin-accent)] px-3 py-1 text-sm text-[color:var(--color-admin-accent)]";
const BOUTON_PLEIN =
  "rounded bg-[color:var(--color-admin-accent)] px-3 py-1 text-sm font-semibold text-white";

export function Propositions({ lignes }: { readonly lignes: PropositionEcran[] | null }) {
  if (lignes === null) {
    return (
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        Les propositions : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas un
        zéro : la liste n&apos;a pas pu être lue.
      </p>
    );
  }
  if (lignes.length === 0) {
    return (
      <AdminEmptyState
        title="Aucune proposition pour l'instant"
        description="Quand une nouvelle formulation de titre ou de description sera proposée, elle apparaîtra ici. Rien n'est modifié sur le site sans votre clic."
      />
    );
  }
  const colonnes: AdminTableColumn<PropositionEcran>[] = [
    { key: "page", header: "Page", cell: (l) => l.page },
    { key: "champ", header: "Champ", cell: (l) => libelleChamp(l.champ) },
    { key: "ancien", header: "Texte actuel", cell: (l) => l.ancien || "—" },
    { key: "propose", header: "Texte proposé", cell: (l) => <strong>{l.propose || "—"}</strong> },
    { key: "raison", header: "Pourquoi", cell: (l) => l.raison ?? "—" },
    {
      key: "actions",
      header: "Décision",
      cell: (l) => (
        <div className="flex gap-2">
          <form action={validerPropositionSeo}>
            <input type="hidden" name="modificationId" value={l.id} />
            <button type="submit" className={BOUTON_PLEIN}>
              Valider
            </button>
          </form>
          <form action={refuserPropositionSeo}>
            <input type="hidden" name="modificationId" value={l.id} />
            <button type="submit" className={BOUTON}>
              Refuser
            </button>
          </form>
        </div>
      ),
    },
  ];
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        « Valider » publie le texte proposé sur le site. « Refuser » ne change rien. Une proposition
        non traitée expire au bout de 14 jours.
      </p>
      <AdminTable
        columns={colonnes}
        rows={lignes}
        getRowId={(l) => l.id}
        caption="Propositions en attente de décision"
      />
    </div>
  );
}
