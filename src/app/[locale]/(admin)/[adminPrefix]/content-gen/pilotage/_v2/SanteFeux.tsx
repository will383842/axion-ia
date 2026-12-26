// Onglet « Santé » : « À faire maintenant » (UNE seule liste, source C4) puis un feu par domaine.
// Composant serveur, +0 Ko de JavaScript client. Chaque feu = une forme + un mot (AdminFeu).
// Une donnée absente s'écrit « pas encore de relevé », jamais un vert ni un zéro.

import Link from "next/link";
import { AdminCard } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import type { VueAujourdhui } from "@/server/seo-pilotage/ecran/aujourdhui";
import { construireAFaireMaintenant } from "@/server/seo-pilotage/lecture-unique/a-faire-maintenant";
import type { VueInventaire } from "@/server/seo-pilotage/lecture-unique/inventaire";
import type { OpportunitePageValeur } from "@/server/seo-pilotage/lecture-unique/opportunites-valeur";
import type { JournalEquipe } from "@/server/seo-pilotage/lecture-unique/depenses";
import {
  construireFeuAccessibilite,
  construireFeuxSante,
  texteAFaireEquipe,
} from "@/server/seo-pilotage/lecture-unique/feux-sante";
import type { PsiBureau } from "@/server/seo-pilotage/lecture-unique/sondes";
import { PageSpeedBureau } from "./ReleveSondes";
import type { LigneControle } from "@/server/seo-pilotage/ci-releve/lecture";

const LIEN =
  "inline-block min-h-[44px] py-2 font-semibold underline text-[color:var(--color-admin-accent-strong)]";

/** « 7 déc. à 06 h 12 », heure de Paris. */
export function dateParis(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date inconnue";
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: string): string => parties.find((p) => p.type === t)?.value ?? "";
  return `${v("day")} ${v("month")} à ${v("hour")} h ${v("minute")}`;
}

const ETIQUETTES_NATURE = {
  probleme: "Problème : ",
  a_valider: "À valider : ",
  opportunite: "Piste : ",
} as const;

export function SanteFeux({
  vue,
  base,
  maintenant,
  opportunites,
  inventaire,
  depensesEquipe,
  controlesCi,
  psiBureau,
}: {
  readonly vue: VueAujourdhui;
  readonly base: string;
  /** ISO complet ; injecté pour des tests déterministes. */
  readonly maintenant: string;
  /** Pages à pistes classées par valeur (G5) ; `null` = illisible, absent = non chargé. */
  readonly opportunites?: ReadonlyArray<OpportunitePageValeur> | null | undefined;
  /** Inventaire des adresses (K6) ; `null` = illisible, absent = non chargé : le feu « Écarts » dit « indisponible ». */
  readonly inventaire?: VueInventaire | null | undefined;
  /** Dépenses de l'équipe (argent) : `null` = illisible, absent = non chargé ou rôle sans accès. */
  readonly depensesEquipe?: JournalEquipe | null | undefined;
  /** R12 : contrôles de la CI (feu « Accessibilité ») ; `null` = illisible, absent = non chargé (feu absent). */
  readonly controlesCi?: ReadonlyArray<LigneControle> | null | undefined;
  /** ALL-PSI : relevé PageSpeed bureau ; `null` = pas encore mesuré, absent = non chargé. */
  readonly psiBureau?: PsiBureau | null | undefined;
}) {
  const aFaire = construireAFaireMaintenant(vue, undefined, opportunites);
  const feuAccessibilite = construireFeuAccessibilite(controlesCi, maintenant);
  const feux = [
    ...construireFeuxSante(vue, maintenant, inventaire, depensesEquipe),
    ...(feuAccessibilite ? [feuAccessibilite] : []),
  ];
  const aFaireEquipe = texteAFaireEquipe(depensesEquipe ?? null);
  const href = (onglet: string): string => `${base}?onglet=${onglet}`;
  return (
    <div className="space-y-6">
      <p className="admin-meta-block">Mis à jour le {dateParis(maintenant)}</p>

      <section aria-labelledby="sante-afaire" className="space-y-2">
        <h2 id="sante-afaire" className="text-base font-semibold">
          À faire maintenant
        </h2>
        {aFaireEquipe ? (
          <p className="text-sm">
            <strong>Problème : </strong>
            {aFaireEquipe}
          </p>
        ) : null}
        {aFaire.lignes.length === 0 && !aFaireEquipe ? (
          <p className="text-sm">
            {aFaire.incomplet
              ? "Aucun problème repéré, mais la liste des textes à valider n'a pas pu être lue : ce n'est pas un « rien à faire »."
              : "Rien à faire pour l'instant."}
          </p>
        ) : (
          <ul className="space-y-2">
            {aFaire.lignes.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>{ETIQUETTES_NATURE[l.nature]}</strong>
                  {l.texte}
                </span>
                {l.lien ? (
                  <Link href={href(l.lien.onglet)} className={LIEN}>
                    {l.lien.texte}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {aFaire.autres > 0 ? (
          <p className="admin-meta-block">
            et {aFaire.autres} {aFaire.autres > 1 ? "autres" : "autre"}
          </p>
        ) : null}
        {aFaire.incomplet && aFaire.lignes.length > 0 ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            La liste des textes à valider n&apos;a pas pu être lue : elle peut être incomplète.
          </p>
        ) : null}
        {aFaire.opportunitesIllisibles ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            Les pistes d&apos;amélioration n&apos;ont pas pu être classées : elles ne sont pas
            montrées ici (voir l&apos;onglet Équipe).
          </p>
        ) : null}
        {vue.nonVerifie.length > 0 ? (
          <div className="text-sm text-[color:var(--color-admin-warning-fg)]">
            <strong>Pas encore de relevé pour :</strong>
            <ul className="list-disc pl-5">
              {vue.nonVerifie.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="sante-feux" className="space-y-2">
        <h2 id="sante-feux" className="text-base font-semibold">
          Les {feux.length} domaines
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {feux.map((f) => (
            <AdminCard key={f.cle} variant="compact" as="article">
              <div className="space-y-2" data-domaine={f.cle}>
                <AdminFeu etat={f.etat} />
                <h3 className="text-base font-semibold">{f.titre}</h3>
                <p className="text-sm">{f.constat}</p>
                <p className="admin-meta-block">
                  {f.pied !== undefined
                    ? f.pied
                    : f.derniereReussite !== null
                      ? `Dernière réussite : ${dateParis(f.derniereReussite)}`
                      : f.etat === "ok"
                        ? "Relevé du mois en cours lu."
                        : "Pas encore de relevé réussi"}
                </p>
                <Link href={`${href(f.onglet)}#${f.ancre}`} className={LIEN}>
                  Voir le détail
                </Link>
              </div>
            </AdminCard>
          ))}
        </div>
      </section>
      {psiBureau !== undefined ? <PageSpeedBureau releve={psiBureau} /> : null}
    </div>
  );
}
