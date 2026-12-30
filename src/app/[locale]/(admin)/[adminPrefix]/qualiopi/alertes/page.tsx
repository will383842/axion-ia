/**
 * Admin — Qualiopi · Alertes système (T15).
 *
 * Liste les alertes groupées par niveau (critique / important / info).
 * Badges de comptage par groupe. Bouton « Synchroniser » (server action).
 * Composants client : AlerteActions (résoudre / marquer lu) et
 * AlertesLiveBadge (compteur SSE temps réel).
 *
 * Server Component — auth + redirect, force-dynamic, noindex.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { lienCible, lienPagePublique } from "@/server/qualiopi/alertes/lien-cible";
import { motifFermeture } from "@/lib/alertes/motif-fermeture";
import { segmentsAvecTelephone } from "@/server/qualiopi/alertes/telephone-message";
import { libellesDesCibles, texteCible } from "@/server/qualiopi/alertes/libelle-cible";

import { lireDernierBalayage } from "@/server/qualiopi/alertes/alertes-service";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import {
  countAlertesActives,
  countNonLues,
  listAlertes,
  listAlertesResolues,
} from "@/server/qualiopi/alertes/alertes-service";
import { AlerteActions } from "@/components/admin/qualiopi/AlerteActions";
import { AlertesLiveBadge } from "@/components/admin/qualiopi/AlertesLiveBadge";
import {
  resoudreAlerteAction,
  marquerLuAction,
  marquerToutLuAction,
  synchroniserAlertesAction,
} from "@/server/actions/qualiopi/alertes";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";

// Enum locale — miroir de AlerteNiveau Prisma (évite le chemin relatif depuis le routeur).
type AlerteNiveau = "critique" | "important" | "info";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Alertes système | Axion-IA Admin",
  robots: { index: false, follow: false },
};

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const NIVEAU_LABELS: Record<AlerteNiveau, string> = {
  critique: "Critique",
  important: "Important",
  info: "Information",
};

const NIVEAU_ORDER: AlerteNiveau[] = ["critique", "important", "info"];

/**
 * Plafond de lignes rendues.
 *
 * 🔴 2026-09-02 (audit certificateur). `listAlertes({ resolue: false })` était
 * appelé SANS `limit` — le paramètre existe pourtant dans la signature. Mesuré
 * sur la base de recette : **1 589 alertes actives**, donc 1 589 cartes et
 * autant d'instances du composant CLIENT `AlerteActions` dans une seule page.
 * 531 Ko de texte rendu, ~50 s de chargement. Un écran qu'on ne peut pas ouvrir
 * ne signale rien.
 *
 * ⚠️ Un plafond n'est pas une pagination : il est ÉCRIT à l'écran, et l'écran
 * dit par quoi filtrer. Tronquer en silence ferait lire « voilà tout ce qui
 * reste » là où l'on n'a montré que les cent premières lignes — c'est la règle
 * déjà posée par le registre d'émargement, appliquée ici à son jumeau.
 */
const PLAFOND_ALERTES = 100;

// ─────────────────────────────────────────────────────────────────────────────
// Badge couleur par niveau
// ─────────────────────────────────────────────────────────────────────────────

function NiveauBadge({ niveau }: { niveau: AlerteNiveau }): React.ReactElement {
  const cls =
    niveau === "critique"
      ? "text-[color:var(--color-admin-error)]"
      : niveau === "important"
        ? "text-[color:var(--color-admin-warning-fg)]"
        : "text-[color:var(--color-admin-fg-muted)]";
  return (
    <span
      className={`inline-flex items-center rounded-[var(--radius-admin-sm)] border border-current px-[var(--space-admin-2)] py-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] font-semibold ${cls}`}
    >
      {NIVEAU_LABELS[niveau]}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Compteur par groupe
// ─────────────────────────────────────────────────────────────────────────────

function GroupeHeader({
  niveau,
  count,
}: {
  niveau: AlerteNiveau;
  count: number;
}): React.ReactElement {
  const bulletCls =
    niveau === "critique"
      ? "text-[color:var(--color-admin-error)]"
      : niveau === "important"
        ? "text-[color:var(--color-admin-warning-fg)]"
        : "text-[color:var(--color-admin-fg-muted)]";

  return (
    <div className="mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-3)]">
      <h2 className={`text-[length:var(--text-admin-base)] font-semibold ${bulletCls}`}>
        {NIVEAU_LABELS[niveau]}
      </h2>
      <span
        className={`rounded-full px-[var(--space-admin-2)] py-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] font-medium ${
          niveau === "critique"
            ? "bg-[color:var(--color-admin-error-subtle)] text-[color:var(--color-admin-error)]"
            : niveau === "important"
              ? "bg-[color:var(--color-admin-warning-subtle)] text-[color:var(--color-admin-warning-fg)]"
              : "bg-[color:var(--color-admin-surface)] text-[color:var(--color-admin-fg-muted)]"
        }`}
      >
        {count}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

/** Les dernières alertes fermées, avec leur motif. Lecture seule. */
async function AlertesFermees({ retour }: { retour: string }): Promise<React.ReactElement> {
  const fermees = await listAlertesResolues(PLAFOND_ALERTES);
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Alertes fermées"
        description={`Les ${PLAFOND_ALERTES} dernières alertes fermées, avec le motif de leur fermeture.`}
      />
      <p className="mb-[var(--space-admin-5)] text-[length:var(--text-admin-sm)]">
        <Link href={retour} className="underline">
          Revenir aux alertes actives
        </Link>
      </p>
      {fermees.length === 0 ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
          Aucune alerte fermée.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-[var(--space-admin-3)] p-0">
          {fermees.map((a) => (
            <li
              key={a.id}
              className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]"
            >
              <p className="m-0 font-semibold text-[color:var(--color-admin-fg)]">{a.titre}</p>
              <p className="m-0 mt-[var(--space-admin-1)]">{a.message}</p>
              <p className="m-0 mt-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                Fermée le{" "}
                {a.resolueAt?.toLocaleString("fr-FR", {
                  timeZone: "Europe/Paris",
                  dateStyle: "short",
                  timeStyle: "short",
                })}
                . {motifFermeture(a)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </AdminPageShell>
  );
}

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams: Promise<{ niveau?: string; vue?: string }>;
}

export default async function QualiopiAlertesPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  const sp = await searchParams;
  const niveauFiltre = NIVEAU_ORDER.find((n) => n === sp.niveau);
  const self = `/${locale}/${adminPrefix}/qualiopi/alertes`;
  /*
    🔑 Le préfixe de la console est SECRET : il vient de l'URL, jamais d'une
    constante. `lienCible` le reçoit et ne compose rien sans lui.
  */
  const baseAdmin = `/${locale}/${adminPrefix}`;

  if (sp.vue === "fermees") return <AlertesFermees retour={self} />;

  /*
    🔴 L'ÉTAT DU MOTEUR LUI-MÊME, ET POURQUOI IL DOIT ÊTRE SUR CET ÉCRAN.

    Une règle qui LÈVE est avalée par le fail-soft PAR RÈGLE : elle ne produit
    aucune candidate, et son échec ne quitte pas le worker — un `console.warn`
    que personne ne lit.

    Or la conséquence n'est pas « une alerte manquante ». `synchroniserAlertes`
    SUSPEND la résolution automatique de TOUTES les alertes dès qu'une règle
    boite — et ce choix est juste : résoudre « ce qui n'est plus signalé »
    effacerait en masse les alertes ouvertes d'une règle devenue muette. Mais le
    tableau se fige : ce qui devrait se fermer s'accumule, jusqu'à ce que la
    lecture devienne du bruit. Et le bruit est exactement ce qui apprend à
    ignorer les critiques.

    ⚠️ Le bouton « Synchroniser » rendait `{ créées, résolues, rafraîchies }` :
    « 0 résolues » se lisait « rien à fermer » aussi bien que « fermeture
    suspendue, une règle est cassée ». Un compteur à zéro admet deux
    explications — sur le dispositif dont la fonction entière est de rendre les
    choses observables.
  */
  const balayage = await lireDernierBalayage();

  // Le COMPTE vient d'un compteur, l'AFFICHAGE d'une liste plafonnée : le total
  // annoncé reste exact même quand la liste est tronquée. Écrire le nombre de
  // lignes affichées à la place du total mentirait sur le registre lui-même.
  //
  // ⚠️ `nonLues` a DEUX lecteurs qui n'attendent pas la même chose, et les
  // confondre serait rejouer un défaut déjà corrigé (« la pastille affichait 17
  // là où la page listait 5 ») :
  //   - la PASTILLE temps réel est un signal GLOBAL : elle ignore le filtre en
  //     cours, sinon elle descendrait en cliquant sur « Critique » ;
  //   - la ligne de résumé, elle, décrit ce que le filtre a sélectionné.
  // Les deux viennent de compteurs distincts, jamais du tableau rendu — qui est
  // plafonné et ne dirait donc plus la vérité.
  const [total, nonLuesFiltre, nonLuesGlobal, alertes] = await Promise.all([
    countAlertesActives(niveauFiltre),
    countAlertesActives(niveauFiltre, { lu: false }),
    countNonLues(),
    listAlertes({
      resolue: false,
      ...(niveauFiltre !== undefined ? { niveau: niveauFiltre } : {}),
      limit: PLAFOND_ALERTES,
    }),
  ]);
  const tronque = total > alertes.length;

  /*
    🔴 CE QUE LA CIBLE EST, EN TOUTES LETTRES.

    L'écran affichait « Cible : TrainingSession — 0d4e0c8b-3aaa-… ». Le LIEN
    avait déjà été réparé, mais personne ne lit un UUID : pour savoir de qui ou
    de quoi parlait l'alerte, il fallait cliquer, attendre l'écran, revenir. Sur
    vingt alertes, vingt allers-retours pour trier ce qui est urgent.

    ⚠️ UNE requête par TYPE présent, pas une par alerte — cet écran a déjà planté
    à l'hydratation une fois, c'est le dernier endroit où ajouter quarante
    allers-retours.
  */
  const libellesCibles = await libellesDesCibles(alertes);

  // Grouper par niveau
  const grouped = new Map<AlerteNiveau, typeof alertes>();
  for (const niveau of NIVEAU_ORDER) {
    grouped.set(
      niveau,
      alertes.filter((a) => a.niveau === niveau),
    );
  }

  // Formater la date en français
  function fmtDate(d: Date): string {
    return d.toLocaleDateString("fr-FR", {
      timeZone: "Europe/Paris",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <AdminPageShell width="wide">
      {/* En-tête + badge SSE temps réel */}
      <div className="mb-[var(--space-admin-6)] flex flex-col gap-[var(--space-admin-3)] sm:flex-row sm:items-start sm:justify-between">
        <AdminPageHeader
          title="Alertes système"
          description="Surveillance en temps réel des obligations Qualiopi, documents manquants, financements et expirations."
        />
        <div className="flex shrink-0 flex-col items-end gap-[var(--space-admin-3)]">
          {/* Badge SSE — mis à jour en temps réel */}
          <AlertesLiveBadge initialCount={nonLuesGlobal} />
          {/* Bouton synchroniser */}
          <AlerteActions mode="synchroniser" synchroniserAction={synchroniserAlertesAction} />
          {/* Bouton tout marquer comme lu */}
          {nonLuesGlobal > 0 && (
            <AlerteActions mode="tout-lu" marquerToutLuAction={marquerToutLuAction} />
          )}
        </div>
      </div>

      {/*
        ── L'ÉTAT DU MOTEUR, EN TÊTE ────────────────────────────────────────

        En tête, et pas en pied : si le moteur boite, tout ce qui suit est à
        lire autrement. Une liste d'alertes figée ressemble trait pour trait à
        une liste d'alertes à jour.
      */}
      {balayage !== null && balayage.reglesEnEchec.length > 0 && (
        <div className="admin-alert admin-alert-error mb-[var(--space-admin-5)]" role="alert">
          <strong>La fermeture automatique des alertes est suspendue.</strong> Le dernier balayage
          n&apos;a pas pu exécuter{" "}
          {balayage.reglesEnEchec.length === 1 ? "cette règle" : "ces règles"} :{" "}
          {/*
            ⚠️ LES NOMS, JAMAIS UN COMPTE. « 3 règles en échec » est un nombre qui
            bouge pour plusieurs raisons et qu'on apprend à survoler ; un nom qui
            apparaît est un fait, et c'est lui qui permet d'agir.
          */}
          <code>{balayage.reglesEnEchec.join(", ")}</code>. Tant que c&apos;est le cas,{" "}
          <strong>aucune alerte ne se referme d&apos;elle-même</strong> — celles que vous voyez
          peuvent être résolues depuis longtemps, et celles que ces règles surveillent
          n&apos;apparaissent pas. La cause est presque toujours une colonne absente en base après
          un déploiement.
        </div>
      )}
      {balayage === null && (
        // ⚠️ « On ne sait pas » n'est PAS « tout va bien » : le confondre
        // rétablirait le silence qu'on corrige. Le cas est normal tant qu'aucun
        // balayage n'a eu lieu depuis la livraison de ce marqueur.
        <div className="admin-alert admin-alert-warning mb-[var(--space-admin-5)]" role="status">
          <strong>État du moteur inconnu.</strong> Aucun balayage n&apos;a encore été consigné.
          Lancez « Synchroniser » pour le savoir.
        </div>
      )}

      {/* Résumé compteurs */}
      <div className="mb-[var(--space-admin-6)] flex flex-wrap gap-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
        <span>
          <span className="font-semibold text-[color:var(--color-admin-fg)]">{total}</span> alerte
          {total !== 1 ? "s" : ""} active{total !== 1 ? "s" : ""}
        </span>
        {nonLuesFiltre > 0 && (
          <span className="text-[color:var(--color-admin-warning-fg)]">
            <span className="font-semibold">{nonLuesFiltre}</span> non lue
            {nonLuesFiltre !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Filtre par niveau — liens serveur, aucun JS. C'est le recours que le
          plafond doit offrir : sans lui, « affinez par niveau » serait une
          consigne sans bouton. */}
      <nav
        aria-label="Filtrer les alertes par niveau"
        className="mb-[var(--space-admin-5)] flex flex-wrap gap-[var(--space-admin-2)]"
      >
        {[
          { cle: undefined as AlerteNiveau | undefined, libelle: "Tous les niveaux" },
          ...NIVEAU_ORDER.map((n) => ({ cle: n, libelle: NIVEAU_LABELS[n] })),
        ].map(({ cle, libelle }) => {
          const actif = niveauFiltre === cle;
          return (
            <Link
              key={libelle}
              href={cle === undefined ? self : `${self}?niveau=${cle}`}
              aria-current={actif ? "page" : undefined}
              className={`rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-4)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] ${
                actif
                  ? "bg-[color:var(--color-admin-surface)] font-semibold text-[color:var(--color-admin-fg)]"
                  : "text-[color:var(--color-admin-fg-muted)] hover:text-[color:var(--color-admin-fg)]"
              }`}
            >
              {libelle}
            </Link>
          );
        })}
        <Link
          href={`${self}?vue=fermees`}
          className="rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-4)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)] hover:text-[color:var(--color-admin-fg)]"
        >
          Alertes fermées
        </Link>
      </nav>

      {/* Une troncature muette se lit comme une liste complète : on dit le
          plafond LÀ où il mord, et par quoi le contourner. */}
      {tronque && (
        <p className="mb-[var(--space-admin-5)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
          {`Liste plafonnée : ${total} alerte${total > 1 ? "s" : ""} active${total > 1 ? "s" : ""} au registre, ${alertes.length} affichée${alertes.length > 1 ? "s" : ""} ici, les plus récentes d'abord. Filtrez par niveau pour voir les autres.`}
        </p>
      )}

      {total === 0 ? (
        <div className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-6)] py-[var(--space-admin-8)] text-center">
          <p className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg-soft)]">
            Aucune alerte active. Tout est conforme.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-[var(--space-admin-8)]">
          {NIVEAU_ORDER.map((niveau) => {
            const items = grouped.get(niveau) ?? [];
            if (items.length === 0) return null;

            return (
              <section key={niveau}>
                <GroupeHeader niveau={niveau} count={items.length} />
                <div className="flex flex-col gap-[var(--space-admin-3)]">
                  {items.map((alerte) => (
                    <div
                      key={alerte.id}
                      className={`rounded-[var(--radius-admin-md)] border bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] ${
                        !alerte.lu
                          ? "border-[color:var(--color-admin-accent)]"
                          : "border-[color:var(--color-admin-border)]"
                      }`}
                    >
                      {/* En-tête carte */}
                      <div className="mb-[var(--space-admin-2)] flex flex-wrap items-start justify-between gap-[var(--space-admin-3)]">
                        <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                          <NiveauBadge niveau={alerte.niveau} />
                          {!alerte.lu && (
                            <span className="rounded-full bg-[color:var(--color-admin-accent)] px-[var(--space-admin-2)] py-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] font-medium text-[color:var(--color-admin-accent-fg)]">
                              Nouveau
                            </span>
                          )}
                          <span className="font-mono text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                            {alerte.code}
                          </span>
                        </div>
                        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                          {fmtDate(alerte.createdAt)}
                        </span>
                      </div>

                      {/* Titre + message */}
                      <p className="mb-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg)]">
                        {alerte.titre}
                      </p>
                      <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
                        {/* Lot OPCO A8 — le téléphone du contact d'une alerte
                            « à appeler » se compose d'un clic (console seulement). */}
                        {segmentsAvecTelephone(alerte.code, alerte.message).map((seg, i) =>
                          seg.tel ? (
                            <a key={i} href={`tel:${seg.tel}`} className="underline">
                              {seg.texte}
                            </a>
                          ) : (
                            <span key={i}>{seg.texte}</span>
                          ),
                        )}
                      </p>

                      {/*
                        ── LA CIBLE, ET LE CHEMIN POUR Y ALLER ─────────────────

                        🔴 Cette ligne affichait « Cible : Trainer — 1111…1111 » :
                        un type technique et un UUID. Pour AGIR, l'opérateur
                        devait reconnaître le type, deviner l'écran, et recopier
                        l'identifiant dans une URL composée à la main.

                        C'est la dernière marche de « une alerte prescrit un
                        geste qui existe » : le geste existe, l'écran qui le
                        porte existe, et l'alerte ne menait pas jusqu'à lui.

                        ⚠️ Le lien n'apparaît QUE si l'écran existe. Neuf des
                        quinze types de cibles n'en ont pas, et ils gardent
                        l'affichage textuel — un lien mort est pire que pas de
                        lien : il fait cliquer, rend une 404, et apprend à ne
                        plus cliquer sur les autres.
                      */}
                      {alerte.cibleType &&
                        (() => {
                          const href = lienCible(alerte.cibleType, alerte.cibleId, baseAdmin);
                          const texte =
                            texteCible(alerte.cibleType, alerte.cibleId, libellesCibles) ??
                            alerte.cibleType;
                          return (
                            <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                              Cible&nbsp;:{" "}
                              {href === null ? (
                                texte
                              ) : (
                                <Link href={href} className="underline">
                                  {texte}
                                </Link>
                              )}
                            </p>
                          );
                        })()}

                      {(() => {
                        const href = lienPagePublique(alerte.metadata, baseAdmin);
                        return href === null ? null : (
                          <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-xs)]">
                            <Link href={href} className="underline">
                              Retirer la page publique
                            </Link>
                          </p>
                        );
                      })()}

                      {/* Actions */}
                      <AlerteActions
                        mode="item"
                        alerteId={alerte.id}
                        lu={alerte.lu}
                        resoudreAction={resoudreAlerteAction}
                        marquerLuAction={marquerLuAction}
                        synchroniserAction={synchroniserAlertesAction}
                      />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </AdminPageShell>
  );
}
