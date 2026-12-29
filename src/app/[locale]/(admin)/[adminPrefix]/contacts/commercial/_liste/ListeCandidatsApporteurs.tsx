// La liste « Candidats apporteurs », claire (2026-12-07, maquette validée par Will).
//
// Un seul rang d'onglets (« À faire » par défaut), Archivés et Corbeille à
// droite, une seule colonne d'action, plus de lien étiré sur la ligne. Les
// autres listes de messages (`SubmissionsV2`) ne changent pas.
//
// Server Component. Rien n'est caché ni supprimé automatiquement : les fiches de
// test se REPÈRENT (étiquette « Test ? », filtre « Tests (n) »).

import Link from "next/link";

import {
  AdminBadge,
  AdminEmptyState,
  AdminFilterTabs,
  AdminPageHeader,
  AdminPageShell,
  AdminPagination,
  AdminTable,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AnnonceContratListe } from "@/components/admin/contacts/AnnonceContratListe";
import { listCandidatsParOngletAction } from "@/features/admin-submissions/actions";
import {
  ONGLET_PAR_DEFAUT,
  ONGLETS_CANDIDATS,
  texteAppel,
} from "@/lib/commercial-application/onglets-candidats-apporteurs";

import { lireFiltres, lireOnglet, lireVue } from "./lire-adresse";
import { SelectionCandidats } from "./SelectionCandidats";
import { BarreEtapes, ListeDessin } from "./ListeDessin";
import { ligneCandidat, nomPourLibelle } from "./LigneCandidat";
import { BlocRetenusSansFiche } from "@/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/BlocRetenusSansFiche";

export const LIGNES_PAR_PAGE = 50;

interface Props {
  readonly adminPrefix: string;
  readonly searchParams: Record<string, string | undefined>;
  readonly peutEnvoyerContrat: boolean;
  /** super_admin : seul à pouvoir effacer pour de bon, depuis la corbeille. */
  readonly peutEffacer: boolean;
  /** super_admin et admin : interdire une adresse de réservation, ou lever l'interdiction. */
  readonly peutInterdire?: boolean;
  /** Nouveau dessin de la console (lot 6-H3). Absent = écran actuel. */
  readonly dessin?: boolean;
}

const PARAMS_RECHERCHE = ["search", "dateFrom", "dateTo"] as const;

export async function ListeCandidatsApporteurs({
  adminPrefix,
  searchParams,
  peutEnvoyerContrat,
  peutEffacer,
  peutInterdire = false,
  dessin = false,
}: Props): Promise<React.ReactElement> {
  const base = `/fr/${adminPrefix}/contacts/commercial`;
  const onglet = lireOnglet(searchParams);
  const vue = lireVue(searchParams);
  const seulementTests = searchParams["tests"] === "1";
  const seulementDoublons = searchParams["doublons"] === "1";
  const page = Math.max(1, parseInt(searchParams["page"] ?? "1", 10) || 1);

  const filtres = lireFiltres(searchParams);
  const liste = await listCandidatsParOngletAction(
    {
      search: searchParams["search"],
      ...filtres,
      page,
      pageSize: LIGNES_PAR_PAGE,
    },
    { onglet, vue, seulementTests, seulementDoublons },
  );
  const maintenant = new Date();

  // Un lien garde la recherche et les dates ; il change ce qu'il dit, la page repart à 1.
  const lien = (changes: Record<string, string | null>): string => {
    // Une Map, pas `URLSearchParams.delete` : le cliquet RGPD compte tout `.delete(`.
    const valeurs = new Map<string, string>();
    for (const k of PARAMS_RECHERCHE) {
      const v = searchParams[k];
      if (v) valeurs.set(k, v);
    }
    // Le tri, les tests et les doublons survivent au changement d'onglet ou de vue ;
    // un lien qui les change les nomme dans `changes` (null = retirer).
    for (const k of ["tri", "tests", "doublons"] as const) {
      const v = k === "tri" ? filtres.tri : searchParams[k] === "1" ? "1" : undefined;
      if (v) valeurs.set(k, v);
    }
    for (const [k, v] of Object.entries(changes)) {
      if (v) valeurs.set(k, v);
      else valeurs.set(k, "");
    }
    const q = new URLSearchParams([...valeurs].filter(([, v]) => v !== ""));
    const qs = q.toString();
    return qs ? `${base}?${qs}` : base;
  };

  const optionsOnglets = ONGLETS_CANDIDATS.map((o) => ({
    value: o.onglet,
    label: o.libelle,
    href: lien({ onglet: o.onglet === ONGLET_PAR_DEFAUT ? null : o.onglet }),
    count: liste.compteurs[o.onglet],
    grise: liste.compteurs[o.onglet] === 0,
    ...(o.onglet === "a-faire" && liste.compteurs["a-faire"] > 0
      ? { tone: "warning" as const }
      : {}),
  }));
  const optionsVues = [
    {
      value: "archives",
      label: "Archivés",
      href: lien({ vue: "archives" }),
      count: liste.nombreArchives,
      grise: liste.nombreArchives === 0,
    },
    {
      value: "corbeille",
      label: "Corbeille",
      href: lien({ vue: "corbeille" }),
      count: liste.nombreCorbeille,
      grise: liste.nombreCorbeille === 0,
    },
  ];

  const csvParams = new URLSearchParams({ perimetre: "apporteurs" });
  csvParams.append("unifiedTypeIn", "recrutement");
  for (const k of PARAMS_RECHERCHE) {
    const v = searchParams[k];
    if (v) csvParams.set(k, v);
  }
  if (vue === "archives") {
    csvParams.set("includeArchived", "true");
    csvParams.set("status", "archived");
  }
  if (vue === "corbeille") csvParams.set("deleted", "true");

  const lignes = liste.items.map((item) =>
    ligneCandidat({
      adminPrefix,
      item,
      etape: liste.etapeDe.get(item.id)!,
      onglet: liste.ongletDe.get(item.id)!,
      suivi: liste.invitations.get(item.id) ?? null,
      dossier: liste.dossiers.get(item.id) ?? null,
      maintenant,
      peutEnvoyerContrat,
      peutEffacer,
      corbeille: vue === "corbeille",
      peutInterdire,
      interditId: liste.interdits.get(item.id) ?? null,
      aRepondu: liste.aRepondu?.has(item.id) ?? false,
      ...(liste.appelDe.has(item.id)
        ? {
            aAppeler: {
              texte: texteAppel(liste.appelDe.get(item.id)!),
              apporteurId: liste.appelDe.get(item.id)!.apporteurId,
              nombre: liste.appelDe.get(item.id)!.nombre,
            },
          }
        : {}),
    }),
  );
  const colonnes: ReadonlyArray<AdminTableColumn<(typeof lignes)[number]>> = [
    {
      key: "case",
      header: "Sélection",
      headerSrOnly: true,
      cell: (l) => l.cells[0],
      width: "2.5rem",
    },
    { key: "personne", header: "Personne", cell: (l) => l.cells[1] },
    { key: "etape", header: "Étape", cell: (l) => l.cells[2] },
    { key: "date", header: "Date utile", cell: (l) => l.cells[3] },
    { key: "message", header: "Message", cell: (l) => l.cells[4] },
    { key: "action", header: "Action", cell: (l) => l.cells[5], align: "right" },
  ];

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Candidats apporteurs"
        actions={
          <>
            <Link href={`${base}/nouveau`} className="admin-button">
              Ajouter
            </Link>
            {/* Pas de <Link> : le préchargement lancerait l'export à chaque affichage. */}
            <a
              href={`/api/admin/submissions/export?${csvParams.toString()}`}
              className="admin-button-ghost"
              download
            >
              Exporter
            </a>
          </>
        }
      />
      <AnnonceContratListe />
      {dessin && vue === "actifs" ? (
        <BarreEtapes compteurs={liste.compteurs} lien={(o) => lien({ onglet: o })} />
      ) : null}
      {vue === "actifs" && onglet === "contrat-a-envoyer" ? (
        <BlocRetenusSansFiche
          retenus={liste.retenusSansFiche}
          base={`/fr/${adminPrefix}`}
          peutEnvoyer={peutEnvoyerContrat}
        />
      ) : null}

      <nav
        aria-label="Étapes"
        className="mb-[var(--space-admin-4)] flex flex-wrap items-center justify-between gap-[var(--space-admin-4)]"
      >
        <AdminFilterTabs options={optionsOnglets} current={vue === "actifs" ? onglet : ""} />
        <AdminFilterTabs
          options={optionsVues}
          current={vue === "actifs" ? "" : vue}
          className="text-[color:var(--color-admin-fg-muted)]"
        />
      </nav>
      {liste.compteursIncomplets ? (
        <p
          role="status"
          className="mb-[var(--space-admin-3)] text-[color:var(--color-admin-warning-fg)]"
        >
          Compteurs incomplets : une lecture a échoué, rechargez la page.
        </p>
      ) : null}

      <form
        method="get"
        action={base}
        role="search"
        className="mb-[var(--space-admin-4)] flex flex-wrap items-center gap-[var(--space-admin-3)]"
      >
        {onglet !== ONGLET_PAR_DEFAUT ? <input type="hidden" name="onglet" value={onglet} /> : null}
        {vue !== "actifs" ? <input type="hidden" name="vue" value={vue} /> : null}
        {seulementTests ? <input type="hidden" name="tests" value="1" /> : null}
        {seulementDoublons ? <input type="hidden" name="doublons" value="1" /> : null}
        <label className="sr-only" htmlFor="candidats-recherche">
          Rechercher un nom, un e-mail ou un téléphone
        </label>
        <input
          id="candidats-recherche"
          type="search"
          name="search"
          defaultValue={searchParams["search"] ?? ""}
          placeholder="Rechercher…"
          className="admin-input max-w-[20rem]"
        />
        <details className="relative">
          <summary className="admin-button-ghost admin-button-sm cursor-pointer list-none">
            Dates{searchParams["dateFrom"] || searchParams["dateTo"] ? " •" : " ▾"}
          </summary>
          <div className="absolute z-10 mt-[var(--space-admin-2)] flex gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-3)] shadow-lg">
            <label className="flex flex-col text-[length:var(--text-admin-xs)]">
              Du
              <input
                type="date"
                name="dateFrom"
                defaultValue={searchParams["dateFrom"] ?? ""}
                className="admin-input"
              />
            </label>
            <label className="flex flex-col text-[length:var(--text-admin-xs)]">
              Au
              <input
                type="date"
                name="dateTo"
                defaultValue={searchParams["dateTo"] ?? ""}
                className="admin-input"
              />
            </label>
          </div>
        </details>
        <button type="submit" className="admin-button-secondary admin-button-sm">
          Rechercher
        </button>
        <span className="flex items-center gap-[var(--space-admin-2)]">
          <Link
            href={lien({
              onglet: onglet === ONGLET_PAR_DEFAUT ? null : onglet,
              vue: vue === "actifs" ? null : vue,
              tests: seulementTests ? null : "1",
              doublons: seulementDoublons ? "1" : null,
            })}
            aria-current={seulementTests ? "true" : undefined}
            {...(dessin ? { className: "inline-flex min-h-[44px] items-center" } : {})}
          >
            <AdminBadge tone={seulementTests ? "warning" : "outline"}>
              Tests ({liste.nombreTests})
            </AdminBadge>
          </Link>
          <Link
            href={lien({
              onglet: onglet === ONGLET_PAR_DEFAUT ? null : onglet,
              vue: vue === "actifs" ? null : vue,
              tests: seulementTests ? "1" : null,
              doublons: seulementDoublons ? null : "1",
            })}
            aria-current={seulementDoublons ? "true" : undefined}
            {...(dessin ? { className: "inline-flex min-h-[44px] items-center" } : {})}
          >
            <AdminBadge tone={seulementDoublons ? "warning" : "outline"}>
              Doublons ({liste.nombreDoublons})
            </AdminBadge>
          </Link>
        </span>
      </form>

      {/* La clé reprend tout ce que l'adresse dit : un changement de vue, d'onglet, de page, de
          recherche ou de filtre REMONTE la sélection, donc la vide (aucune sélection fantôme). */}
      <SelectionCandidats
        key={JSON.stringify([
          vue,
          onglet,
          page,
          searchParams["search"] ?? "",
          filtres.tri ?? "",
          filtres.dateFrom ?? "",
          filtres.dateTo ?? "",
          seulementTests,
          seulementDoublons,
        ])}
        vue={vue}
        peutEffacer={peutEffacer}
      >
        {dessin ? (
          <ListeDessin
            lignes={lignes.map((l, i) => ({
              ...l,
              nom: nomPourLibelle(liste.items[i]!),
              onglet: liste.ongletDe.get(l.id)!,
              avecMessage: Boolean(liste.items[i]!.messageExtrait),
            }))}
            vide={<AdminEmptyState title="Personne dans cet onglet" variant="card" />}
          />
        ) : (
          <AdminTable
            caption="Candidats apporteurs"
            columns={colonnes}
            rows={lignes}
            getRowId={(l) => l.id}
            emptyState={<AdminEmptyState title="Personne dans cet onglet" variant="card" />}
          />
        )}
      </SelectionCandidats>
      <AdminPagination
        page={liste.page}
        totalPages={liste.totalPages}
        baseHref={base}
        preservedParams={{
          onglet: searchParams["onglet"],
          vue: vue === "actifs" ? undefined : vue,
          tests: searchParams["tests"],
          doublons: searchParams["doublons"],
          search: searchParams["search"],
          dateFrom: searchParams["dateFrom"],
          dateTo: searchParams["dateTo"],
          tri: filtres.tri,
        }}
      />
    </AdminPageShell>
  );
}
