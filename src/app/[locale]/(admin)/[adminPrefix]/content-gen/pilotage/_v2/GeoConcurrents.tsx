// Onglet « IA et Bing » : « Concurrents dans les réponses d'IA » (G8). Pour chaque réponse du panel de
// questions : qui est nommé, qui est cité avec un lien, et la réponse elle-même (gardée seulement
// quand la liste de concurrents est validée). Aucun nom de concurrent n'est écrit dans le dépôt :
// la liste est saisie ici, par un administrateur, et vit en base. Composants serveur (+0 Ko de JS).
// « Non configuré » n'est pas un zéro ; « périmé » avertit ; « illisible » = indisponible.

import { AdminCard, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { enregistrerConcurrentsSeo } from "@/server/actions/content-gen/pilotage-concurrents";
import type {
  EntiteVoix,
  GeoConcurrents,
} from "@/server/seo-pilotage/lecture-unique/geo-concurrents";

const pct = (x: number | null): string =>
  x === null
    ? "—"
    : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(x * 100)} %`;
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const MOTEURS: Readonly<Record<string, string>> = {
  "claude-web-search": "Claude",
  openai: "ChatGPT",
  perplexity: "Perplexity",
  gemini: "Gemini",
};
const CHAMP = "rounded border border-[color:var(--color-admin-border)] px-2 py-1 text-sm w-full";

interface Props {
  readonly donnees: GeoConcurrents | null;
  readonly saisie: { actif: boolean; texte: string } | null;
  readonly peutModifier: boolean;
}

function Formulaire({ saisie }: { readonly saisie: { actif: boolean; texte: string } | null }) {
  return (
    <form action={enregistrerConcurrentsSeo} className="space-y-2">
      <label className="block text-sm">
        Concurrents suivis (une ligne par concurrent :{" "}
        <code>Nom | domaine, domaine | autre nom</code>)
        <textarea
          name="liste"
          rows={5}
          maxLength={2000}
          required
          defaultValue={saisie?.texte ?? ""}
          placeholder="Exemple SA | exemple.fr | Exemple"
          className={CHAMP}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="actif" defaultChecked={saisie?.actif ?? false} />
        Garder les réponses et compter les mentions (désactivé : rien n&apos;est gardé)
      </label>
      <button
        type="submit"
        className="rounded bg-[color:var(--color-admin-accent)] px-3 py-1 text-sm font-semibold text-white"
      >
        Enregistrer la liste
      </button>
    </form>
  );
}

export function GeoConcurrentsBloc({ donnees, saisie, peutModifier }: Props) {
  const titre = "Concurrents dans les réponses d'IA";
  const formulaire = peutModifier ? (
    <Formulaire saisie={saisie} />
  ) : (
    <p className="admin-meta-block">La liste est réservée aux administrateurs.</p>
  );
  if (donnees === null) {
    return (
      <AdminCard>
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <AdminFeu etat="indisponible" /> La donnée n&apos;a pas pu être lue pour l&apos;instant.
          Ce n&apos;est pas un zéro.
        </p>
        {formulaire}
      </AdminCard>
    );
  }
  if (donnees.etat === "non_configure") {
    return (
      <AdminCard>
        <div className="space-y-3">
          <h3 className="text-base font-semibold">{titre}</h3>
          {saisie && saisie.texte.trim() !== "" && !saisie.actif ? (
            <p className="admin-meta-block">
              Une liste de concurrents est enregistrée, mais la collecte est éteinte : les réponses
              ne sont pas gardées et rien n&apos;est compté. Cocher « Garder les réponses » puis
              enregistrer pour la rallumer.
            </p>
          ) : (
            <p className="admin-meta-block">
              Aucune liste de concurrents validée : les réponses ne sont pas gardées et rien
              n&apos;est compté. Les noms ne sont écrits nulle part dans le code du site.
            </p>
          )}
          <AdminFeu etat="indisponible" libelle="Non configuré" />
          {formulaire}
        </div>
      </AdminCard>
    );
  }
  const colonnes: AdminTableColumn<EntiteVoix>[] = [
    {
      key: "nom",
      header: "Marque",
      cell: (e) => (e.estAxion ? <strong>{e.nom}</strong> : e.nom),
    },
    { key: "pv", header: "Part de voix", align: "right", cell: (e) => pct(e.partDeVoix) },
    { key: "pr", header: "Présence", align: "right", cell: (e) => pct(e.presence) },
    { key: "al", header: "Avec lien", align: "right", cell: (e) => String(e.avecLien) },
    { key: "sl", header: "Sans lien", align: "right", cell: (e) => String(e.sansLien) },
  ];
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Sur {donnees.total} réponses des 28 derniers jours. Présent = nommé dans la réponse ou
          lien cité sur son site. Part de voix = présence de la marque divisée par la somme des
          présences suivies ; une marque ajoutée après coup n&apos;est comptée que depuis son ajout.
          {donnees.derniereReponse ? ` Dernière réponse : ${jourFr(donnees.derniereReponse)}.` : ""}
        </p>
        {donnees.total === 0 ? (
          <AdminFeu etat="indisponible" libelle="Pas encore de réponse gardée" />
        ) : donnees.perime ? (
          <AdminFeu etat="perime" />
        ) : (
          <AdminFeu etat="ok" />
        )}
        {donnees.total > 0 ? (
          <AdminTable
            columns={colonnes}
            rows={[...donnees.entites]}
            getRowId={(e) => e.id}
            caption="Part de voix des marques dans les réponses d'IA sur 28 jours"
          />
        ) : null}
        {donnees.dernieres.length > 0 ? (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Dernières réponses gardées</h4>
            {donnees.dernieres.map((r) => (
              <details key={`${r.date}|${r.questionId}|${r.moteur}`} className="text-sm">
                <summary>
                  {jourFr(r.date)} · {MOTEURS[r.moteur] ?? r.moteur} · {r.question}
                </summary>
                <p className="mt-1 whitespace-pre-wrap">{r.texte}</p>
              </details>
            ))}
          </div>
        ) : null}
        {formulaire}
      </div>
    </AdminCard>
  );
}
