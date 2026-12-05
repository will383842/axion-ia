// Onglet « Propositions » (lot 3) : textes proposés en attente de décision. Composant serveur,
// formulaires natifs (aucun JavaScript client). Rien n'est publié sans « Valider » puis une confirmation.
import { AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import {
  refuserPropositionSeo,
  validerPropositionSeo,
} from "@/server/actions/content-gen/pilotage-decider";
import { ConfirmerAction } from "./ConfirmerAction";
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

function Decision({ l }: { readonly l: PropositionEcran }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <ConfirmerAction
        libelle="Valider"
        question="Publier ce texte sur le site maintenant ?"
        confirmer="Oui, publier sur le site"
        action={validerPropositionSeo}
        champs={{ modificationId: l.id }}
        plein
      />
      <form action={refuserPropositionSeo}>
        <input type="hidden" name="modificationId" value={l.id} />
        <button type="submit" className={`${BOUTON} min-h-11`}>
          Refuser
        </button>
      </form>
    </div>
  );
}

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
      cell: (l) => <Decision l={l} />,
    },
  ];
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        « Valider » demande une confirmation, puis publie le texte proposé sur le site. « Refuser »
        ne change rien. Une proposition non traitée expire au bout de 14 jours.
      </p>
      <div className="hidden md:block">
        <AdminTable
          columns={colonnes}
          rows={lignes}
          getRowId={(l) => l.id}
          caption="Propositions en attente de décision"
        />
      </div>
      {/* Téléphone : une fiche par proposition, boutons toujours visibles (le tableau obligeait à
          faire défiler de côté pour les atteindre). */}
      <ul className="space-y-3 md:hidden" aria-label="Propositions en attente de décision">
        {lignes.map((l) => (
          <li key={l.id} className="space-y-1 rounded border p-3 text-sm">
            <p className="font-semibold break-words">{l.page}</p>
            <p>{libelleChamp(l.champ)}</p>
            <p className="break-words">Texte actuel : {l.ancien || "—"}</p>
            <p className="font-semibold break-words">Texte proposé : {l.propose || "—"}</p>
            <p className="break-words">Pourquoi : {l.raison ?? "—"}</p>
            <Decision l={l} />
          </li>
        ))}
      </ul>
    </div>
  );
}
