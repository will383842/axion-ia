/**
 * Note de vérification web du job (`outputJsonRaw.verificationWeb`), en lecture seule.
 * Aucune action. N'affiche rien si le job n'en porte pas.
 */

import { AdminCard } from "@/components/admin/ui";
import { lireNoteVerificationWeb, type VerdictLu } from "./note-verification-web";

const LIBELLES: Record<VerdictLu, string> = {
  refutee: "Contredit",
  "non-verifiee": "Sans preuve",
  verifiee: "Confirmé",
};

export function PanneauVerificationWeb({
  outputJsonRaw,
}: {
  outputJsonRaw: unknown;
}): React.ReactElement | null {
  const n = lireNoteVerificationWeb(outputJsonRaw);
  if (!n) return null;
  return (
    <AdminCard className="mb-[var(--space-admin-5)]">
      <h2 className="admin-h2">Vérification web</h2>
      <p className="admin-meta-block">
        État : <strong>{n.etat}</strong>
        {n.raison ? ` — ${n.raison}` : ""} · {n.confirmes} fait(s) confirmé(s), {n.contredits}{" "}
        contredit(s), {n.sansPreuve} sans preuve
      </p>
      {n.texteReecrit ? (
        <p className="admin-meta-block">Le texte a été réécrit depuis cette vérification.</p>
      ) : null}
      <p className="admin-meta-block">
        Information seulement : cette note ne bloque pas l&apos;article.
      </p>
      {n.faits.length > 0 ? (
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Faits vérifiés sur le web"
        >
          <table className="admin-table">
            <thead>
              <tr>
                <th>Verdict</th>
                <th>Fait</th>
                <th>Note</th>
                <th>Sources</th>
              </tr>
            </thead>
            <tbody>
              {n.faits.map((f, i) => (
                <tr key={i}>
                  <td>{LIBELLES[f.statut]}</td>
                  <td>{f.affirmation}</td>
                  <td>{f.note}</td>
                  <td>
                    {f.sources.map((url) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block break-all underline"
                      >
                        {url}
                      </a>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </AdminCard>
  );
}
