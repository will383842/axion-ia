// Onglet « Aujourd'hui » — LECTURE SEULE. Composant serveur sans JavaScript client.
// Français courant, listes (pas de tableaux) pour tenir sur un téléphone. Le rouge n'est jamais
// seul : chaque problème porte un mot (« Problème ») et un signe. Une source illisible s'écrit
// avec une phrase, jamais avec un zéro.

import Link from "next/link";
import { AdminBadge, AdminCard } from "@/components/admin/ui";
import type {
  EtatTache,
  LigneTache,
  Section,
  VueAujourdhui,
} from "@/server/seo-pilotage/ecran/aujourdhui";
import { CourbeHoraire } from "./CourbeHoraire";

const ETATS: Readonly<
  Record<EtatTache, { tone: "success" | "warning" | "destructive" | "neutral"; texte: string }>
> = {
  en_cours: { tone: "neutral", texte: "En cours" },
  fait: { tone: "success", texte: "En marche" },
  interrompu: { tone: "warning", texte: "Interrompue" },
  echec: { tone: "destructive", texte: "En échec" },
  eteinte: { tone: "neutral", texte: "Éteinte" },
  non_branchee: { tone: "neutral", texte: "Pas encore branchée" },
  saute: { tone: "warning", texte: "Passée sans agir" },
  inconnu: { tone: "warning", texte: "État inconnu" },
};

const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const LIEN =
  "inline-block min-h-[44px] py-2 font-semibold underline text-[color:var(--color-admin-accent-strong)]";

function Indispo({ phrase }: { readonly phrase: string }) {
  return (
    <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
      <strong>Indisponible.</strong> {phrase} Ce n&apos;est pas un « rien » : la donnée n&apos;a pas
      pu être lue.
    </p>
  );
}

function enSection<T>(
  s: Section<T>,
  rendu: (l: ReadonlyArray<T>) => React.ReactNode,
  vide: string,
) {
  if (s.etat === "indisponible") return <Indispo phrase={s.phrase} />;
  if (s.lignes.length === 0) return <p className="text-sm">{vide}</p>;
  return rendu(s.lignes);
}

function Tache({ t }: { readonly t: LigneTache }) {
  const e = ETATS[t.etat];
  return (
    <li className="flex flex-col gap-1 border-b border-[color:var(--color-admin-border)] py-2 sm:flex-row sm:items-center sm:justify-between">
      <span>
        <strong>{t.libelle}</strong>
        <span className="admin-meta-block"> · {t.cadence}</span>
      </span>
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <AdminBadge tone={e.tone}>{e.texte}</AdminBadge>
        <span>{t.phrase}</span>
      </span>
    </li>
  );
}

export function Aujourdhui({
  vue,
  base,
  listes = true,
}: {
  readonly vue: VueAujourdhui;
  readonly base: string;
  /** `false` : n'affiche que « fait » et « tâches » ; la liste d'actions est alors celle de SanteFeux. */
  readonly listes?: boolean;
}) {
  const href = (onglet: string): string => `${base}?onglet=${onglet}`;
  return (
    <div className="space-y-6">
      {listes ? (
        <>
          <p
            role="status"
            className={
              vue.bilan === "probleme"
                ? "text-base font-semibold text-[color:var(--color-admin-destructive)]"
                : "text-base font-semibold"
            }
          >
            {vue.bilan === "probleme" ? "⚠ " : ""}
            {vue.phraseBilan}
          </p>

          <section aria-labelledby="auj-problemes" className="space-y-2">
            <h2 id="auj-problemes" className="text-base font-semibold">
              Ce qui ne va pas
            </h2>
            {vue.problemes.length === 0 ? (
              <p className="text-sm">
                {vue.nonVerifie.length === 0
                  ? "Rien à signaler."
                  : "Aucun problème repéré parmi ce qui a pu être vérifié."}
              </p>
            ) : (
              <ul className="space-y-3">
                {vue.problemes.map((p) => (
                  <li
                    key={p.id}
                    className="rounded border-2 border-[color:var(--color-admin-destructive)] p-3"
                  >
                    <p className="font-semibold text-[color:var(--color-admin-destructive)]">
                      <span aria-hidden="true">⚠ </span>
                      <span className="sr-only">Problème : </span>
                      {p.titre}
                    </p>
                    <p className="text-sm">
                      <strong>Quoi faire :</strong> {p.quoiFaire}
                    </p>
                    {p.lien ? (
                      <Link href={href(p.lien.onglet)} className={LIEN}>
                        {p.lien.texte}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {vue.nonVerifie.length > 0 ? (
              <div className="text-sm text-[color:var(--color-admin-warning-fg)]">
                <strong>Je n&apos;ai pas pu vérifier :</strong>
                <ul className="list-disc pl-5">
                  {vue.nonVerifie.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
                Ce n&apos;est pas un « tout va bien » : ces points sont simplement inconnus pour
                l&apos;instant.
              </div>
            ) : null}
          </section>

          <section aria-labelledby="auj-valider" className="space-y-2">
            <h2 id="auj-valider" className="text-base font-semibold">
              Ce qui attend votre validation
            </h2>
            {enSection(
              vue.aValider,
              (l) => (
                <ul className="space-y-2">
                  {l.map((a) => (
                    <li key={a.id}>
                      {a.phrase}{" "}
                      <Link href={href(a.lien.onglet)} className={LIEN}>
                        {a.lien.texte}
                      </Link>
                    </li>
                  ))}
                </ul>
              ),
              "Rien n'attend votre accord pour l'instant.",
            )}
          </section>
        </>
      ) : null}

      {vue.horaire ? <CourbeHoraire vue={vue.horaire} /> : null}

      <section aria-labelledby="auj-fait" className="space-y-2">
        <h2 id="auj-fait" className="text-base font-semibold">
          Ce qui a été fait ces 7 derniers jours
        </h2>
        {enSection(
          vue.faits,
          (l) => (
            <ul className="space-y-2">
              {l.map((f) => (
                <li key={f.id}>
                  Le {jourFr(f.le)} : <strong>{f.champ}</strong> modifié sur{" "}
                  {f.titre ? `« ${f.titre} », ` : null}
                  <span className="break-all">{f.page}</span>.{" "}
                  {f.annulation ? (
                    <Link href={href(f.annulation.onglet)} className={LIEN}>
                      {f.annulation.texte}
                    </Link>
                  ) : (
                    <span className="admin-meta-block">Déjà annulé.</span>
                  )}
                </li>
              ))}
            </ul>
          ),
          "Aucun changement appliqué sur le site ces 7 derniers jours.",
        )}
      </section>

      <section aria-labelledby="auj-taches" className="space-y-2">
        <h2 id="auj-taches" className="text-base font-semibold">
          Ce que fait l&apos;outil, tâche par tâche
        </h2>
        <p className="admin-meta-block">
          Le dernier passage est lu dans l&apos;historique récent de l&apos;outil, qui est court :
          une tâche sans trace est marquée « état inconnu », pas « éteinte ».
        </p>
        <AdminCard>
          {enSection(
            vue.taches,
            (l) => (
              <ul>
                {l.map((t) => (
                  <Tache key={t.cle} t={t} />
                ))}
              </ul>
            ),
            "Aucune tâche.",
          )}
        </AdminCard>
      </section>
    </div>
  );
}
