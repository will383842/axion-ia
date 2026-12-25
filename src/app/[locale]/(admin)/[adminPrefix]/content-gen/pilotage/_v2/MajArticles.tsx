// Bloc « Mises à jour d'articles à valider » (lot 22), sous l'onglet Propositions. Composant serveur,
// formulaires natifs. « Valider » est PAYANT (réécriture par l'IA), donc confirmé ; il n'enfile qu'un passage ciblé : le texte passe ensuite par les
// contrôles de la file maj-articles ; rien n'est publié par ce clic.
import { AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import {
  refuserMajArticle,
  validerMajArticle,
} from "@/server/actions/content-gen/pilotage-maj-articles";
import { ConfirmerAction } from "./ConfirmerAction";
import type { PropositionMaj } from "@/server/content-gen/quality/source-opportunites";

const SOURCES: Readonly<Record<string, string>> = {
  declin: "Déclin des clics",
  bien_classee_jamais_citee: "Bien classé, jamais cité par les IA",
};

const BOUTON =
  "min-h-11 rounded border border-[color:var(--color-admin-accent)] px-3 py-1 text-sm text-[color:var(--color-admin-accent)]";

function Decision({ l, autorise }: { readonly l: PropositionMaj; readonly autorise: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      {autorise ? (
        <ConfirmerAction
          libelle="Valider la mise à jour"
          question={`Demander une réécriture PAYANTE de « ${l.slug} » par l'IA ? Le texte passe encore les contrôles, et la demande peut ne rien publier.`}
          confirmer="Oui, réécriture payante"
          action={validerMajArticle}
          champs={{ semaine: l.semaine, slug: l.slug }}
          plein
        />
      ) : null}
      <form action={refuserMajArticle}>
        <input type="hidden" name="semaine" value={l.semaine} />
        <input type="hidden" name="slug" value={l.slug} />
        <button type="submit" className={BOUTON}>
          Refuser
        </button>
      </form>
    </div>
  );
}

export function MajArticles({
  donnees,
  autorise,
}: {
  /** Réécriture payante : administrateurs seulement. Un éditeur peut encore refuser. */
  readonly autorise: boolean;
  readonly donnees: {
    readonly actif: boolean;
    readonly lignes: ReadonlyArray<PropositionMaj>;
  } | null;
}) {
  if (donnees === null) {
    return (
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        Les mises à jour d&apos;articles : <strong>indisponible</strong> pour l&apos;instant (ce
        n&apos;est pas un zéro).
      </p>
    );
  }
  if (!donnees.actif || donnees.lignes.length === 0) return null;
  const colonnes: AdminTableColumn<PropositionMaj>[] = [
    { key: "slug", header: "Article", cell: (l) => l.slug },
    { key: "source", header: "Pourquoi", cell: (l) => SOURCES[l.source] ?? l.source },
    { key: "gain", header: "Clics à gagner", cell: (l) => Math.round(l.gainClics) },
    { key: "motif", header: "Constat", cell: (l) => l.motif || "—" },
    {
      key: "actions",
      header: "Décision",
      cell: (l) => <Decision l={l} autorise={autorise} />,
    },
  ];
  return (
    <div className="space-y-2">
      <h3 className="text-base font-semibold">Mises à jour d&apos;articles à valider</h3>
      <p className="admin-meta-block">
        {autorise
          ? "« Valider » demande une confirmation, puis programme une réécriture payante : le texte passe encore les contrôles et la porte qualité avant toute publication. 3 articles par semaine au plus."
          : "Valider programme une réécriture payante : seul un administrateur peut le faire."}
      </p>
      <div className="hidden md:block">
        <AdminTable
          columns={colonnes}
          rows={[...donnees.lignes]}
          getRowId={(l) => `${l.semaine}-${l.slug}`}
          caption="Mises à jour d'articles en attente de décision"
        />
      </div>
      <ul
        className="space-y-3 md:hidden"
        aria-label="Mises à jour d'articles en attente de décision"
      >
        {donnees.lignes.map((l) => (
          <li key={`${l.semaine}-${l.slug}`} className="space-y-1 rounded border p-3 text-sm">
            <p className="font-semibold break-words">{l.slug}</p>
            <p>{SOURCES[l.source] ?? l.source}</p>
            <p>Clics à gagner : {Math.round(l.gainClics)}</p>
            <p className="break-words">Constat : {l.motif || "—"}</p>
            <Decision l={l} autorise={autorise} />
          </li>
        ))}
      </ul>
    </div>
  );
}
