/** Chiffres de la page d'un collaborateur sur 28 jours (fiche H1). Composant serveur, aucun bouton. */
import { lireChiffresPage } from "@/server/equipe/chiffres/chiffres-page";

const INDISPONIBLE = "indisponible";

export async function ChiffresPage({
  memberId,
  slug,
  publiee,
}: {
  memberId: string;
  slug: string;
  publiee: boolean;
}) {
  if (!publiee) return null;
  const c = await lireChiffresPage({ memberId, slug });
  if (!c) return null;
  const visites = c.visites.statut === "ok" ? String(c.visites.visites) : INDISPONIBLE;
  const google =
    c.google.statut === "ok"
      ? `${c.google.clics} clics, position moyenne ${c.google.position}`
      : INDISPONIBLE;
  const demandes = c.demandes.statut === "ok" ? String(c.demandes.total) : INDISPONIBLE;
  return (
    <section className="mt-8" aria-label="Chiffres de la page">
      <h2 className="text-lg font-semibold">Sa page, sur les 28 derniers jours</h2>
      <dl className="mt-2 grid gap-3 sm:grid-cols-3">
        <div className="rounded border p-3">
          <dt className="text-sm">Visites</dt>
          <dd className="text-xl font-semibold">{visites}</dd>
        </div>
        <div className="rounded border p-3">
          <dt className="text-sm">Recherche Google</dt>
          <dd className="text-xl font-semibold">{google}</dd>
        </div>
        <div className="rounded border p-3">
          <dt className="text-sm">Demandes reçues par la page</dt>
          <dd className="text-xl font-semibold">{demandes}</dd>
        </div>
      </dl>
      <p className="mt-2 text-sm">Ces chiffres décrivent la page, pas le travail de la personne.</p>
    </section>
  );
}
