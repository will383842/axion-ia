/**
 * Lot 6-H9 — journal des autofactures au nouveau dessin. Les totaux sont calculés par la page,
 * comme avant ; ici on ne fait que les écrire. Mêmes pièces, mêmes liens, mêmes exports.
 */
import Link from "next/link";
import { Download, FileText, TriangleAlert } from "lucide-react";

import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import {
  jourFr,
  LIBELLE_TOTAUX_ABSENTS,
  montantFr,
} from "@/features/apporteurs-reseau/journal-autofactures-csv";
import {
  totauxAbsents,
  type LigneJournal,
} from "@/features/apporteurs-reseau/journal-autofactures-types";

function Piece({
  l,
  adminPrefix,
  peutExporter,
  libelleRecue,
}: {
  l: LigneJournal;
  adminPrefix: string;
  peutExporter: boolean;
  libelleRecue: (recue: NonNullable<LigneJournal["recue"]>, base: string | null) => React.ReactNode;
}): React.ReactElement {
  const absent = totauxAbsents(l);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <Avatar nom={l.denomination ?? "?"} />
      <p className="flex-1 basis-[200px] [overflow-wrap:anywhere]">
        <span className="block text-[17px] font-bold">
          {l.denomination ?? "—"} {l.siren ?? ""}
        </span>
        <span className="doux block">
          {l.numero} · {jourFr(l.emiseAt)} ·{" "}
          {l.genre === "avoir"
            ? `Avoir (de ${l.factureRectifiee ?? "?"})`
            : l.recue
              ? libelleRecue(
                  l.recue,
                  peutExporter ? `/fr/${adminPrefix}/apporteurs/commissions` : null,
                )
              : "Autofacture"}
        </span>
        <span className="doux block">
          {l.regimeTva === "assujetti" ? "Assujetti" : "Franchise 293 B"}
          {l.viree.length > 0 ? ` · Virée le ${l.viree.map(jourFr).join(" / ")}` : ""}
        </span>
      </p>
      {l.genre === "avoir" ? (
        <AdminBadge plein tone="neutral">
          Avoir
        </AdminBadge>
      ) : l.viree.length > 0 ? (
        <AdminBadge plein tone="success">
          Virée
        </AdminBadge>
      ) : null}
      {absent ? (
        <p>{LIBELLE_TOTAUX_ABSENTS}</p>
      ) : (
        <dl className="grid grid-cols-[auto_auto] gap-x-4 text-right">
          <dt className="doux">HT</dt>
          <dd>{montantFr(l.totalHtCents!)}</dd>
          <dt className="doux">TVA</dt>
          <dd>{montantFr(l.totalTvaCents!)}</dd>
          <dt className="doux">TTC</dt>
          <dd className="font-bold">{montantFr(l.totalTtcCents!)}</dd>
        </dl>
      )}
    </li>
  );
}

export function JournalDessin({
  adminPrefix,
  du,
  au,
  valide,
  lignes,
  trous,
  absents,
  total,
  peutExporter,
  hrefExport,
  libelleRecue,
}: {
  adminPrefix: string;
  du: string;
  au: string;
  valide: boolean;
  lignes: ReadonlyArray<LigneJournal>;
  trous: ReadonlyArray<string>;
  absents: number;
  /** Totaux nets déjà écrits par la page. */
  total: { ht: string; tva: string; ttc: string };
  peutExporter: boolean;
  hrefExport: string;
  libelleRecue: (recue: NonNullable<LigneJournal["recue"]>, base: string | null) => React.ReactNode;
}): React.ReactElement {
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/commissions`}
        className="inline-flex min-h-[44px] items-center font-semibold underline"
      >
        ← Commissions
      </Link>
      <AdminPageHeader
        title="Journal des autofactures"
        titreSurPlusieursLignes
        description="Les pièces de la série AXI-APP émises sur la période, pour l'expert-comptable."
        actions={
          peutExporter && valide ? (
            <div className="flex flex-wrap gap-[var(--space-admin-2)]">
              <a href={`${hrefExport}&format=csv`} className="admin-button-secondary">
                <Download size={16} aria-hidden="true" /> Export CSV
              </a>
              <a href={`${hrefExport}&format=fec`} className="admin-button-secondary">
                <Download size={16} aria-hidden="true" /> Export FEC (comptes à confirmer)
              </a>
            </div>
          ) : undefined
        }
      />
      {trous.length > 0 ? (
        <Bandeau ton="alerte" icone={TriangleAlert} titre="Trous de numérotation">
          Numéros absents à l&apos;intérieur de la série (affichage seulement) : {trous.join(", ")}.
        </Bandeau>
      ) : null}
      {absents > 0 ? (
        <Bandeau icone={TriangleAlert} titre="Pièces sans totaux">
          {absents} pièce{absents > 1 ? "s" : ""} reprise{absents > 1 ? "s" : ""} sans totaux : le
          FEC sera refusé tant qu&apos;elles sont dans la période.
        </Bandeau>
      ) : null}
      <Carte aria-label="Période et total" className="flex flex-col gap-4">
        <div>
          <p className="font-semibold">Total net (autofactures moins avoirs)</p>
          <p className="grand text-[32px] sm:text-[38px]">HT {total.ht}</p>
          <p>
            TVA {total.tva} · TTC {total.ttc}
          </p>
        </div>
        <form method="get" className="flex flex-wrap items-end gap-[var(--space-admin-3)]">
          <label className="flex flex-col font-semibold">
            Du
            <input type="date" name="du" defaultValue={du} className="admin-input" />
          </label>
          <label className="flex flex-col font-semibold">
            Au
            <input type="date" name="au" defaultValue={au} className="admin-input" />
          </label>
          <button type="submit" className="admin-button-secondary">
            Filtrer
          </button>
        </form>
        {!valide ? <p role="alert">La date de début doit précéder la date de fin.</p> : null}
      </Carte>
      {lignes.length === 0 ? (
        <EtatVide icone={FileText} mot="Aucune pièce sur la période." />
      ) : (
        <ul
          aria-label="Pièces de la période"
          className="carte divide-y divide-[color:var(--cd-trait)] overflow-hidden"
        >
          {lignes.map((l) => (
            <Piece
              key={l.numero}
              l={l}
              adminPrefix={adminPrefix}
              peutExporter={peutExporter}
              libelleRecue={libelleRecue}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
