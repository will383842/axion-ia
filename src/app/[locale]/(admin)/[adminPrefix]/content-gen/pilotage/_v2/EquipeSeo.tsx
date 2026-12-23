// Onglet « Équipe SEO » (lot 19) — LECTURE SEULE. Composant serveur, aucune dépendance ajoutée.
// Une valeur inconnue s'écrit « indisponible » ou « non indiqué », jamais 0.

import { AdminBadge, AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { deposerLectureMensuelleSeo } from "@/server/actions/content-gen/pilotage-lecture-mensuelle";
import {
  clesActives,
  LIBELLES_LIGNES,
  QUESTIONS_COPILOT,
  libelleEtat,
  type EtatLecture,
} from "@/server/seo-pilotage/ecran/lecture-manuelle";
import {
  empreintesActif,
  lireCompteursEquipe,
  type CompteurEquipe,
  type CompteurGroupe,
} from "@/server/seo-pilotage/empreintes";
import {
  lireEquipe,
  type ApiGsc,
  type OngletGscLu,
  type PassageEquipe,
} from "@/server/seo-pilotage/ecran/equipe";
import { lireMotifsAValider } from "@/server/seo-pilotage/ecran/valider-correction";

const STATUTS: Readonly<
  Record<ApiGsc, { tone: "success" | "warning" | "destructive"; texte: string }>
> = {
  couvert: { tone: "success", texte: "Couvert" },
  partiel: { tone: "warning", texte: "Couvert en partie" },
  indisponible: { tone: "destructive", texte: "Indisponible" },
};
const MODES: Readonly<Record<string, string>> = {
  routine: "Routine habituelle",
  secours: "Secours (crédits API)",
};
const TONS_ETAT: Readonly<Record<EtatLecture, "success" | "warning" | "destructive">> = {
  rien_a_signaler: "success",
  alerte: "destructive",
  non_lu: "warning",
};
const CHAMP = "rounded border border-[color:var(--color-admin-border)] px-2 py-1 text-sm w-full";
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const dollars = (n: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD" }).format(n);

const n = (v: number | null): string => (v === null ? "non lu" : String(v));
const groupe = (g: CompteurGroupe): string =>
  `${g.pages} pages · photo ${n(g.avecPhoto)} · empreinte ${n(g.avecEmpreinte)} · doublons ${n(g.pagesEnDoublon)} (${n(g.groupesDoublons)} groupes)`;
const colonnesCompteur: AdminTableColumn<CompteurEquipe>[] = [
  { key: "s", header: "Semaine", cell: (l) => l.semaine },
  { key: "e", header: "Équipe", cell: (l) => groupe(l.equipe) },
  { key: "a", header: "Apporteurs", cell: (l) => groupe(l.apporteurs) },
  {
    key: "c",
    header: "Couverture images-équipe",
    align: "right",
    cell: (l) => (l.couvertureImagesPct === null ? "non lu" : `${l.couvertureImagesPct} %`),
  },
];

/** `voitLArgent` : seuls les administrateurs voient les coûts (un éditeur ne les voit pas). */
export async function EquipeSeo({ voitLArgent = false }: { readonly voitLArgent?: boolean } = {}) {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const equipe = await lireEquipe(prisma, { redis, aujourdhui });
  if (equipe === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          L&apos;état de l&apos;équipe SEO : <strong>indisponible</strong> pour l&apos;instant. Ce
          n&apos;est pas un zéro : la donnée n&apos;a pas pu être lue.
        </p>
      </AdminCard>
    );
  }
  const aValider = await lireMotifsAValider(prisma, { maintenant: new Date() });
  const compteurs = empreintesActif() ? await lireCompteursEquipe(prisma) : undefined;
  const colonnesOnglets: AdminTableColumn<OngletGscLu>[] = [
    {
      key: "o",
      header: "Rubrique de Google Search Console",
      cell: (l) => <strong>{l.libelle}</strong>,
    },
    {
      key: "s",
      header: "Lu par le système ?",
      cell: (l) => <AdminBadge tone={STATUTS[l.api].tone}>{STATUTS[l.api].texte}</AdminBadge>,
    },
    { key: "m", header: "Comment on le suit", cell: (l) => l.moyen },
    {
      key: "d",
      header: "Dernière lecture à la main",
      cell: (l) => (l.luLe === null ? "jamais notée" : jourFr(l.luLe)),
    },
  ];
  const colonnesPassages: AdminTableColumn<PassageEquipe>[] = [
    { key: "w", header: "Semaine", cell: (l) => l.semaine },
    { key: "m", header: "Mode", cell: (l) => MODES[l.mode] ?? l.mode },
    { key: "r", header: "Reçu le", cell: (l) => jourFr(l.recuLe) },
    {
      key: "c",
      header: "Chantiers",
      align: "right",
      cell: (l) => (l.nbChantiers === null ? "non indiqué" : String(l.nbChantiers)),
    },
    ...(voitLArgent
      ? [
          {
            key: "e",
            header: "Coût",
            align: "right" as const,
            cell: (l: PassageEquipe) => (l.coutUsd === null ? "non indiqué" : dollars(l.coutUsd)),
          },
        ]
      : []),
  ];
  const lecture = equipe.lectureMensuelle;
  return (
    <div className="space-y-6">
      <section aria-labelledby="eq-lecture" className="space-y-2">
        <h2 id="eq-lecture" className="text-base font-semibold">
          Lecture mensuelle à la main
        </h2>
        {lecture === null ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            La lecture mensuelle : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est
            pas un « rien à signaler ».
          </p>
        ) : (
          <>
            {lecture.aRefaire && (
              <p role="alert" className="text-sm text-[color:var(--color-admin-warning-fg)]">
                <strong>Rappel : la lecture mensuelle de la Search Console est à faire.</strong>{" "}
                {lecture.dernierPassage === null
                  ? "Aucun passage enregistré."
                  : `Dernier passage le ${jourFr(lecture.dernierPassage.le)}, il y a ${lecture.dernierPassage.ageJours} jours.`}
              </p>
            )}
            <p className="admin-meta-block">
              <AdminBadge tone={TONS_ETAT[lecture.global]}>
                {libelleEtat(lecture.global)}
              </AdminBadge>{" "}
              {lecture.lueLe === null
                ? "Aucune lecture valable (absente ou vieille de 35 jours ou plus) : tout est « non lu »."
                : `Dernière lecture le ${jourFr(lecture.lueLe)}.`}
            </p>
            <ul className="text-sm">
              {lecture.lignes.map((l) => (
                <li key={l.cle}>
                  {l.libelle} : <strong>{libelleEtat(l.etat)}</strong>
                  {l.note === null ? "" : ` — ${l.note}`}
                </li>
              ))}
            </ul>
          </>
        )}
        <form action={deposerLectureMensuelleSeo} className="space-y-3">
          <label className="block text-sm">
            Date de la lecture (AAAA-MM-JJ)
            <input name="lueLe" required defaultValue={aujourdhui} className={CHAMP} />
          </label>
          {clesActives().map((cle) => (
            <fieldset key={cle} className="space-y-1">
              <legend className="text-sm font-medium">{LIBELLES_LIGNES[cle]}</legend>
              <select
                name={`statut_${cle}`}
                aria-label={`Statut : ${LIBELLES_LIGNES[cle]}`}
                defaultValue="non_lue"
                className={CHAMP}
              >
                <option value="non_lue">Non lue</option>
                <option value="rien_a_signaler">Rien à signaler</option>
                <option value="a_signaler">À signaler (note obligatoire)</option>
              </select>
              <input
                name={`note_${cle}`}
                maxLength={1000}
                placeholder="Note"
                aria-label={`Note : ${LIBELLES_LIGNES[cle]}`}
                className={CHAMP}
              />
            </fieldset>
          ))}
          {QUESTIONS_COPILOT.map((q, i) => (
            <label key={q} className="block text-sm">
              {q}
              <input name={`copilot_${i}`} required maxLength={1000} className={CHAMP} />
            </label>
          ))}
          <button
            type="submit"
            className="rounded bg-[color:var(--color-admin-accent)] px-3 py-1 text-sm font-semibold text-white"
          >
            Déposer la lecture
          </button>
        </form>
      </section>
      {aValider !== null && (
        <section aria-labelledby="eq-valider" className="space-y-2">
          <h2 id="eq-valider" className="text-base font-semibold">
            Valider la correction (Search Console)
          </h2>
          {aValider.etat === "indisponible" ? (
            <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
              La liste : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas une
              liste vide.
            </p>
          ) : aValider.motifs.length === 0 ? (
            <p className="admin-meta-block">
              Aucun motif en nette baisse après une correction enregistrée.
            </p>
          ) : (
            <ul className="text-sm">
              {aValider.motifs.map((m) => (
                <li key={m.motif}>
                  <a className="underline" href={m.lien} target="_blank" rel="noreferrer">
                    Cliquez Valider la correction pour : {m.libelle}
                  </a>{" "}
                  ({m.avant} → {m.apres} adresses, −{m.baissePct} %)
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section aria-labelledby="eq-onglets" className="space-y-2">
        <h2 id="eq-onglets" className="text-base font-semibold">
          Les 15 rubriques de Google Search Console
        </h2>
        <p className="admin-meta-block">
          « Indisponible » veut dire que Google ne fournit pas cette rubrique au système : on le
          suit autrement ou à la main. Ce n&apos;est pas un « tout va bien ».
        </p>
        <AdminTable
          columns={colonnesOnglets}
          rows={equipe.onglets}
          getRowId={(l) => l.cle}
          caption="État de chaque rubrique de Google Search Console"
        />
      </section>
      {compteurs !== undefined && (
        <section aria-labelledby="eq-empreintes" className="space-y-2">
          <h2 id="eq-empreintes" className="text-base font-semibold">
            Pages équipe et apporteurs (compteur de la semaine)
          </h2>
          {compteurs === null ? (
            <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
              Le compteur : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas un
              zéro.
            </p>
          ) : (
            <>
              <p className="admin-meta-block">
                Nombres seulement, relevés le lundi. Les doublons d&apos;empreinte sont tolérés mais
                comptés. « non lu » = la source n&apos;a pas répondu.
              </p>
              <AdminTable
                columns={colonnesCompteur}
                rows={compteurs}
                getRowId={(l) => l.semaine}
                caption="Pages publiques équipe et apporteurs, par semaine"
                emptyState={
                  <AdminEmptyState
                    title="Aucun relevé"
                    description="Le premier relevé arrive le lundi, après le contrôle des images."
                  />
                }
              />
            </>
          )}
        </section>
      )}
      <section aria-labelledby="eq-passages" className="space-y-2">
        <h2 id="eq-passages" className="text-base font-semibold">
          Derniers passages de l&apos;équipe
        </h2>
        <p className="admin-meta-block">
          Seuls le jour, le mode, le nombre de chantiers{voitLArgent ? " et le coût" : ""} sont
          montrés. Le détail du rapport reste privé.
        </p>
        <AdminTable
          columns={colonnesPassages}
          rows={equipe.rapports}
          getRowId={(l) => `${l.semaine}|${l.mode}`}
          caption="Passages récents de l'équipe SEO"
          emptyState={
            <AdminEmptyState
              title="Aucun passage"
              description="Aucun rapport n'a encore été reçu."
            />
          }
        />
      </section>
    </div>
  );
}
