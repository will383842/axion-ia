/**
 * Liste des apporteurs au nouveau dessin (lot 6-H4). Composant SERVEUR, zéro JavaScript.
 *
 * Mêmes lectures, mêmes droits et mêmes formulaires que `ListeApporteursV10` (dont il reçoit les
 * propriétés) : recherche, tri, filtres, colonnes et vues (`OutilsListeV10`), export, gestes
 * groupés, invitation, avenants. Aucune donnée en plus : la barre ne montre que « à verser » et
 * « versé », les pastilles seulement ce que la page a lu.
 */
import Link from "next/link";
import {
  Building2,
  ChevronRight,
  Handshake,
  PenLine,
  ScrollText,
  Send,
  UserRoundX,
  UserX,
  type LucideIcon,
} from "lucide-react";

import { NouvelApporteurForm } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { AdminBadge, AdminPageShell } from "@/components/admin/ui";
import { AdminPagination } from "@/components/admin/ui/AdminPagination";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { libelleStatutApporteur } from "@/features/apporteurs-reseau/mots-reseau";
import { LIBELLE_EN_PREAVIS } from "@/features/apporteurs-reseau/preavis-affichage";
import { euros } from "@/features/apporteurs-reseau/regles";
import { LIBELLE_STATUT_APPORTEUR } from "@/features/apporteurs-reseau/requetes-console";
import { DEFINITION_VERSE_CONSOLE } from "@/features/apporteurs-reseau/totaux-commissions";

import { adresseListe, nombreDeFiltres, parametresDe, type CleColonne } from "./criteres-liste";
import { PlusDActionsV10, type ListeApporteursV10Props } from "./ListeApporteursV10";
import { STATUTS_GROUPABLES, gesteDeLOnglet, lireRefus } from "./masse-liste";
import { BarreMasseV10, RefusMasseV10 } from "./MasseListeV10";
import { OutilsListeV10 } from "./OutilsListeV10";

const fr = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

const LIBELLE_AVENANT: Record<string, string> = {
  propose: "Proposé",
  accepte: "Accepté",
  enregistre: "Enregistré",
};

const TON: Record<string, "success" | "warning" | "neutral"> = {
  signe: "success",
  a_verifier: "warning",
  a_completer: "warning",
};

/** Les onglets, en tuiles. La couleur ne dit rien seule : chaque tuile porte son nom et son compte. */
const TEINTE: Record<string, string> = {
  en_cours: "border-[color:var(--cd-ambre-doux)] bg-[color:var(--cd-ambre-doux)]",
  a_verifier: "border-[color:var(--cd-ambre)] bg-[color:var(--cd-ambre)]",
  actifs: "border-[color:var(--cd-vert)] bg-[color:var(--cd-vert)] text-white",
  fermes: "border-[color:var(--cd-trait)] bg-[color:var(--cd-trait)]",
  retires: "border-[color:var(--cd-sable)] bg-[color:var(--cd-sable)]",
};
const ICONE: Record<string, LucideIcon> = {
  en_cours: Send,
  a_verifier: PenLine,
  actifs: Handshake,
  fermes: ScrollText,
  retires: UserX,
};
const ORDRE = ["en_cours", "a_verifier", "actifs", "fermes", "retires"];

function Montants({
  du,
  verse,
  max,
  voirDu,
  voirVerse,
}: {
  du: number;
  verse: number;
  max: number;
  voirDu: boolean;
  voirVerse: boolean;
}): React.ReactElement | null {
  if (!voirDu && !voirVerse) return null;
  const part = (n: number) => `${max > 0 ? (n / max) * 100 : 0}%`;
  return (
    <div className="flex w-full flex-col gap-1 md:w-[260px]">
      {/* Rien à verser ni versé : les montants suffisent, une barre vide ne dit rien. */}
      {(voirVerse && verse > 0) || (voirDu && du > 0) ? (
        <span
          aria-hidden="true"
          className="flex h-4 overflow-hidden rounded-[4px] bg-[color:var(--cd-sable)]"
        >
          {voirVerse ? (
            <span className="bg-[color:var(--cd-brique-clair)]" style={{ width: part(verse) }} />
          ) : null}
          {voirDu ? <span className="hachure" style={{ width: part(du) }} /> : null}
        </span>
      ) : null}
      <span className="flex flex-wrap gap-x-3 text-[14px] text-[color:var(--cd-doux)]">
        {voirDu ? <span className="whitespace-nowrap">À verser {euros(du)}</span> : null}
        {voirVerse ? <span className="whitespace-nowrap">Versé {euros(verse)}</span> : null}
      </span>
    </div>
  );
}

export function ListeApporteursDessin(p: ListeApporteursV10Props): React.ReactElement {
  const { base, onglet, compte, lignes, criteres } = p;
  const q = criteres.q;
  const filtres = nombreDeFiltres(criteres);
  const voir = (c: CleColonne) => criteres.colonnes.includes(c);
  const actifs = onglet.cle === "actifs";
  const geste = p.masse ? gesteDeLOnglet(onglet.cle) : null;
  const cochable = (statut: string) => geste !== null && STATUTS_GROUPABLES.includes(statut);
  const avecCases = p.groupe || lignes.some((a) => cochable(a.statut));
  const max = Math.max(0, ...lignes.map((a) => a.commissionsDuesCents + a.commissionsVerseesCents));
  const onglets = [...p.onglets].sort((a, b) => ORDRE.indexOf(a.cle) - ORDRE.indexOf(b.cle));
  return (
    <AdminPageShell width="wide">
      <div className="flex flex-col gap-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-[28px] font-bold">Apporteurs</h1>
          {p.peutCreer === false ? null : <NouvelApporteurForm base={base} />}
        </header>
        {p.retour.retrait ? (
          <p role="status" className="admin-alert admin-alert-success">
            {p.retour.retrait.slice(0, 400)}
          </p>
        ) : null}
        {p.retour.groupe && p.retour.message ? (
          <p
            role={p.retour.groupe === "ok" ? "status" : "alert"}
            className={`admin-alert ${p.retour.groupe === "ok" ? "admin-alert-success" : "admin-alert-error"}`}
          >
            {p.retour.message.slice(0, 600)}
          </p>
        ) : null}
        <RefusMasseV10 base={base} refus={lireRefus(p.retour.refus)} lignes={lignes} />
        <nav aria-label="Filtrer">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {onglets.map((o) => {
              const actif = o.cle === onglet.cle;
              const Icone = ICONE[o.cle];
              return (
                <li key={o.cle}>
                  <Link
                    href={adresseListe(base, o.cle, criteres)}
                    aria-current={actif ? "page" : undefined}
                    className={`touche flex h-full min-h-[84px] flex-col justify-between gap-2 rounded-[var(--radius-admin-md)] border-2 p-3 ${TEINTE[o.cle] ?? ""} ${actif ? "ring-2 ring-[color:var(--cd-texte)] ring-offset-2" : ""}`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="grand text-[30px]">{compte(o.statuts, o.cle)}</span>
                      {Icone ? <Icone size={20} aria-hidden="true" className="shrink-0" /> : null}
                    </span>
                    <span className="text-[15px] font-semibold">{o.libelle}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <p className="flex flex-wrap items-center gap-x-2 text-[16px]">
          <Link
            href={`${base}/commissions`}
            className="inline-flex min-h-[44px] items-center font-semibold underline"
          >
            À verser, dont en attente de pièces : {euros(p.commissionsDuesCents)}
          </Link>
        </p>
        <OutilsListeV10
          base={base}
          adminPrefix={p.adminPrefix}
          onglet={onglet.cle}
          criteres={criteres}
          identiteSeulement={p.identiteSeulement}
          vues={p.vues}
        />
        {p.masse ? (
          <p>
            <a
              href={`${base}/export?${new URLSearchParams({ onglet: onglet.cle, ...parametresDe(criteres) }).toString()}`}
              className="admin-button-secondary"
            >
              Exporter la liste (tableur)
            </a>
          </p>
        ) : null}
        {q || filtres > 0 ? (
          <p role="status">
            {p.total === 0 ? "Aucun résultat" : `${p.total} résultat${p.total > 1 ? "s" : ""}`}
            {q ? ` pour « ${q} »` : ""} dans l’onglet « {onglet.libelle} ». Les autres onglets ne
            sont pas fouillés.
          </p>
        ) : null}
        {lignes.length === 0 ? (
          <EtatVide
            icone={UserRoundX}
            mot={
              q || filtres > 0
                ? "Aucun apporteur ne correspond"
                : "Aucun apporteur ici pour l'instant"
            }
            geste={
              <p className="doux">
                {q || filtres > 0
                  ? "Essayez un autre mot, d'autres filtres, ou un autre onglet."
                  : p.peutCreer === false
                    ? "Changez d'onglet."
                    : "Changez d'onglet, ou ouvrez un dossier avec « Nouvel apporteur »."}
              </p>
            }
          />
        ) : (
          <ul
            aria-label="Apporteurs"
            className="carte divide-y divide-[color:var(--cd-trait)] overflow-hidden"
          >
            {lignes.map((a) => {
              const avenant = p.avenants[a.id];
              const retire = onglet.cle === "retires";
              const preavis = p.preavis?.[a.id];
              return (
                <li
                  key={a.id}
                  className="relative flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 hover:bg-[color:var(--cd-ivoire)]"
                >
                  {p.groupe ? (
                    <input
                      type="checkbox"
                      name="ids"
                      value={a.id}
                      form="invitation-groupee"
                      aria-label={`Inviter ${a.nom}`}
                      className="relative z-10 size-5"
                    />
                  ) : cochable(a.statut) ? (
                    <input
                      type="checkbox"
                      name="ids"
                      value={a.id}
                      form="actions-masse"
                      aria-label={`Sélectionner ${a.nom}`}
                      className="relative z-10 size-5"
                    />
                  ) : avecCases ? (
                    <span className="size-5" />
                  ) : null}
                  <Avatar nom={a.nom} />
                  <span className="min-w-[10rem] flex-1 [overflow-wrap:anywhere]">
                    <Link
                      href={`${base}/${a.id}`}
                      className="block text-[16px] leading-tight font-bold after:absolute after:inset-0"
                    >
                      {a.nom}
                    </Link>
                    {a.denomination ? <span className="doux block">{a.denomination}</span> : null}
                    {voir("entree") || voir("contrat") ? (
                      <span className="doux block">
                        {voir("entree") ? `Entrée ${fr(a.creeAt)}` : ""}
                        {voir("entree") && voir("contrat") ? " · " : ""}
                        {voir("contrat")
                          ? `Contrat depuis ${fr(a.signeParSocieteAt ?? a.creeAt)}`
                          : ""}
                      </span>
                    ) : null}
                  </span>
                  <Montants
                    du={a.commissionsDuesCents}
                    verse={a.commissionsVerseesCents}
                    max={max}
                    voirDu={voir("a_verser")}
                    voirVerse={voir("verse")}
                  />
                  <span className="flex flex-wrap items-center gap-2">
                    {voir("etat") ? (
                      <AdminBadge
                        plein
                        tone={
                          retire ? "neutral" : preavis ? "warning" : (TON[a.statut] ?? "neutral")
                        }
                      >
                        {preavis
                          ? LIBELLE_EN_PREAVIS
                          : libelleStatutApporteur(
                              LIBELLE_STATUT_APPORTEUR[a.statut],
                              a.statut,
                              true,
                            )}
                      </AdminBadge>
                    ) : null}
                    {voir("pieces") && a.piecesAJuger > 0 ? (
                      <AdminBadge plein tone="warning">
                        {a.piecesAJuger} pièce{a.piecesAJuger > 1 ? "s" : ""} à juger
                      </AdminBadge>
                    ) : null}
                    {actifs && voir("page") && p.pagesEquipe[a.id] ? (
                      <AdminBadge tone="neutral">Page : {p.pagesEquipe[a.id]!.libelle}</AdminBadge>
                    ) : null}
                    {actifs && voir("avenant") && avenant ? (
                      <AdminBadge tone={avenant.relancePossible ? "warning" : "neutral"}>
                        Avenant :{" "}
                        {avenant.relancePossible
                          ? "À relancer"
                          : (LIBELLE_AVENANT[avenant.statut] ?? avenant.statut)}
                      </AdminBadge>
                    ) : null}
                  </span>
                  {voir("entreprises") ? (
                    <span className="flex items-center gap-1 text-[16px] font-bold">
                      <Building2
                        size={17}
                        aria-hidden="true"
                        className="text-[color:var(--cd-doux)]"
                      />
                      {a.entreprises}
                      <span className="sr-only"> entreprise{a.entreprises > 1 ? "s" : ""}</span>
                    </span>
                  ) : null}
                  <ChevronRight
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-[color:var(--cd-controle)]"
                  />
                </li>
              );
            })}
          </ul>
        )}
        {lignes.length > 0 ? (
          <p className="doux">
            {DEFINITION_VERSE_CONSOLE} Sous contrat : dossier signé. Un apporteur « actif » a au
            moins un euro de vente (voir Pilotage).
          </p>
        ) : null}
        {p.masse && geste && lignes.some((a) => cochable(a.statut)) ? (
          <BarreMasseV10
            geste={geste}
            action={p.masse}
            adminPrefix={p.adminPrefix}
            onglet={onglet.cle}
            requete={new URLSearchParams(parametresDe(criteres)).toString()}
            page={p.page}
          />
        ) : null}
        <AdminPagination
          page={p.page}
          totalPages={p.pages}
          baseHref={base}
          preservedParams={{ onglet: onglet.cle, ...parametresDe(criteres) }}
        />
        <PlusDActionsV10 p={p} actifs={actifs} />
      </div>
    </AdminPageShell>
  );
}
