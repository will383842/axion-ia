/**
 * Panneau « Chaîne » d'un job (lot L7) : état atteint, coût par rôle, réécritures, refus avec leur
 * preuve, note et version de la porte. Lecture seule : aucune saisie, rien à cliquer. N'apparaît
 * pas pour un job qui n'est pas du plan 365 ; une source illisible dit « indisponible », jamais 0.
 */

import { AdminCard } from "@/components/admin/ui";
import type { PanneauJob } from "@/server/content-gen/chaine/vue-job-io";
import { montantUsd } from "@/lib/montant-usd";

const usd = (n: number | null): string => (n === null ? "indisponible" : montantUsd(n));

const LIBELLE_ISSUE: Readonly<Record<string, string>> = {
  a_relire: "à relire par un humain",
  abandonne: "abandonné",
  reporte: "reporté",
  en_attente: "en attente (source non évaluée)",
  a_trancher: "à trancher par un humain",
  repli_humain: "relecture humaine (chaîne non lancée)",
};

export function PanneauChaine({ donnees }: { donnees: PanneauJob }): React.ReactElement | null {
  if (!donnees.concerne) return null;
  const s = donnees.panneau;
  if (s.etat === "indisponible") {
    return (
      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Chaîne éditoriale</h2>
        <p className="admin-meta-block">Indisponible : {s.raison}</p>
      </AdminCard>
    );
  }
  const p = s.valeur;
  return (
    <AdminCard className="mb-[var(--space-admin-5)]">
      <h2 className="admin-h2">Chaîne éditoriale</h2>
      <p className="admin-meta-block">
        Voie {p.voie === "depot" ? "dépôt" : "API"} · issue :{" "}
        <strong>{LIBELLE_ISSUE[p.issue] ?? p.issue}</strong>
        {p.code ? ` (${p.code})` : ""}
        {p.detail ? ` — ${p.detail}` : ""} · coût {usd(p.coutUsd)} · réécritures{" "}
        {p.reecritures ?? "indisponible"} · note de la porte {p.note ?? "indisponible"}
        {p.versionPorte ? ` (version ${p.versionPorte})` : ""}
      </p>
      {p.parRole.etat === "indisponible" ? (
        <p className="admin-meta-block">Coût par rôle indisponible : {p.parRole.raison}</p>
      ) : p.parRole.valeur.length > 0 ? (
        <ul className="admin-meta-block">
          {p.parRole.valeur.map((r) => (
            <li key={r.role}>
              {r.role} : {usd(r.usd)}
            </li>
          ))}
        </ul>
      ) : null}
      {p.refus.etat === "indisponible" ? (
        <p className="admin-meta-block">Refus indisponibles : {p.refus.raison}</p>
      ) : p.refus.valeur.length > 0 ? (
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Refus de la chaîne éditoriale"
        >
          <table className="admin-table">
            <thead>
              <tr>
                <th>Tentative</th>
                <th>Rôle</th>
                <th>Code</th>
                <th>Critère</th>
                <th>Section</th>
                <th>Preuve</th>
              </tr>
            </thead>
            <tbody>
              {p.refus.valeur.map((r, i) => (
                <tr key={i}>
                  <td>{r.tentative}</td>
                  <td>{r.role}</td>
                  <td>{r.code}</td>
                  <td>{r.critere ?? "—"}</td>
                  <td>{r.section ?? "—"}</td>
                  <td title={r.preuve ?? ""}>{(r.preuve ?? "").slice(0, 160)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="admin-meta-block">Aucun refus enregistré pour ce contenu.</p>
      )}
      {p.corrections.length > 0 ? (
        <>
          <h3 className="admin-h3">Corrections demandées, non appliquées</h3>
          <ul className="admin-meta-block">
            {p.corrections.map((c, i) => (
              <li key={i}>
                section {c.section} · {c.demandeePar} : {c.probleme}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {p.avant ? (
        <details>
          <summary>Texte d&apos;avant la réécriture (comparer avec l&apos;article)</summary>
          <p className="admin-meta-block">{p.avant.directAnswer}</p>
          <pre className="admin-meta-block whitespace-pre-wrap">{p.avant.bodyHtml}</pre>
        </details>
      ) : null}
    </AdminCard>
  );
}
