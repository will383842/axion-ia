/**
 * Note de vérification web du job (`outputJsonRaw.verificationWeb`), en lecture seule.
 * Aucune action. N'affiche rien si le job n'en porte pas.
 */

import { AdminCard } from "@/components/admin/ui";
import { libelleVerdict, lireNoteVerificationWeb, type FaitLu } from "./note-verification-web";

function TableFaits({
  titre,
  faits,
}: {
  titre: string;
  faits: ReadonlyArray<FaitLu>;
}): React.ReactElement {
  return (
    <div className="admin-table-wrapper" tabIndex={0} role="region" aria-label={titre}>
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
          {faits.map((f, i) => (
            <tr key={i}>
              <td>{libelleVerdict(f)}</td>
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
  );
}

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
      {n.faits.length > 0 ? <TableFaits titre="Faits vérifiés sur le web" faits={n.faits} /> : null}
      {n.faitsAnterieurs.length > 0 ? (
        <>
          <p className="admin-meta-block">
            Vérifiés sur une version précédente du texte, non comptés ci-dessus :
          </p>
          <TableFaits titre="Faits vérifiés sur une version précédente" faits={n.faitsAnterieurs} />
        </>
      ) : null}
    </AdminCard>
  );
}
