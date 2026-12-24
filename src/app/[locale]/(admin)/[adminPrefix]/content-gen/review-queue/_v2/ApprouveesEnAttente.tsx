// PUB-VIS — « Approuvées en attente de publication » : lecture seule de l'état du job de publication.
// Aucun bouton : on n'y force pas la publication et on n'y relève pas le plafond.
import Link from "next/link";
import { AdminCard } from "@/components/admin/ui";
import { listReviewPaginated } from "@/server/actions/content-gen/review";
import {
  etatPublication,
  phraseEtatPublication,
} from "@/server/content-gen/publication/etat-publication";

export async function ApprouveesEnAttente({
  adminPrefix,
}: {
  adminPrefix: string;
}): Promise<React.ReactElement | null> {
  const { rows } = await listReviewPaginated("approved", 1).catch(() => ({ rows: [] }));
  if (rows.length === 0) return null;
  const etats = await etatPublication(rows.map((r) => r.id));
  const lignes = rows
    .map((r) => ({
      r,
      phrase: (() => {
        const e = etats.get(r.id);
        return e ? phraseEtatPublication(e) : null;
      })(),
    }))
    .filter((l) => l.phrase !== null);
  if (lignes.length === 0) return null;
  return (
    <AdminCard>
      <h2 className="admin-h2">Approuvées en attente de publication</h2>
      <ul>
        {lignes.map(({ r, phrase }) => (
          <li key={r.id}>
            <Link
              href={`/fr/${adminPrefix}/content-gen/review-queue/${r.id}`}
              className="admin-link"
            >
              {r.jobTitle ?? "Titre indisponible"}
            </Link>
            <p role="status" className="admin-meta-block">
              {phrase}
            </p>
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}
