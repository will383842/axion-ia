// Fiche d'un avis collaborateur : lecture, publication, masquage, refus (motif obligatoire),
// réponse, archivage. Décisions réservées au super administrateur.

import Link from "next/link";
import { notFound } from "next/navigation";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { peutOuvrirLesAvis } from "@/server/auth/habilitations";
import { AdminPageShell, AdminPageHeader, AdminCard, AdminBadge } from "@/components/admin/ui";
import { detailAvisCollaborateur } from "@/features/admin-avis-collaborateurs/actions";
import { MOTIFS_REFUS } from "@/lib/reviews/motifs-refus";
import { estPublieSansPhoto, TEXTE_PUBLIE_SANS_PHOTO } from "@/lib/reviews/publication-sans-photo";
import { MENTION_COLLABORATEUR } from "@/lib/reviews/collaborateurs-pages";
import { archiverForm, masquerForm, publierForm, refuserForm, repondreForm } from "../actions-form";

export const dynamic = "force-dynamic";

const STATUTS: Record<string, string> = {
  pending: "En attente",
  published: "Publié",
  hidden: "Masqué",
  rejected: "Refusé",
  archived: "Archivé",
};
const DATE_FMT = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  dateStyle: "long",
  timeStyle: "short",
});

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AvisCollaborateurDetailPage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const sp = await searchParams;
  const erreur = Array.isArray(sp["erreur"]) ? sp["erreur"][0] : sp["erreur"];
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, peutOuvrirLesAvis);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }
  const role = acces.role;
  const peutDecider = role === "super_admin";

  const a = await detailAvisCollaborateur(id);
  if (!a) notFound();
  const base = `/fr/${adminPrefix}/avis/collaborateurs`;
  const auteur = `${a.auteurPrenom} ${a.auteurInitiale}`.trim();

  return (
    <AdminPageShell width="full">
      <AdminPageHeader
        title={`Avis de ${auteur}`}
        description={`Note ${a.note} sur 5 · reçu le ${DATE_FMT.format(a.createdAt)}`}
        actions={
          <Link href={base} className="admin-button-ghost">
            ← Retour
          </Link>
        }
      />
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error mb-[var(--space-admin-4)]">
          {erreur}
        </p>
      ) : null}
      {estPublieSansPhoto(sp["publie"]) ? (
        <p role="status" className="admin-alert admin-alert-warning mb-[var(--space-admin-4)]">
          {TEXTE_PUBLIE_SANS_PHOTO}
        </p>
      ) : null}

      <div className="grid gap-[var(--space-admin-5)] lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-[var(--space-admin-5)]">
          <AdminCard>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <AdminBadge tone={a.status === "published" ? "success" : "warning"}>
                {STATUTS[a.status] ?? a.status}
              </AdminBadge>
              <span className="admin-meta-small">{MENTION_COLLABORATEUR}</span>
            </div>
            {a.titre ? <h2 className="mb-2 text-lg font-semibold">{a.titre}</h2> : null}
            <p className="whitespace-pre-wrap">{a.commentaire}</p>
            <dl className="admin-meta-small mt-4 grid grid-cols-2 gap-x-4 gap-y-1">
              <dt>Ville</dt>
              <dd>{a.villeNom ?? "—"}</dd>
              <dt>Photo</dt>
              <dd>
                {a.photoUrl
                  ? "Publiée"
                  : a.photoStoragePath
                    ? a.status === "published"
                      ? "Fournie, non publiée"
                      : "Fournie, publiée à la validation"
                    : "Aucune (avatar automatique)"}
              </dd>
              <dt>Consentement</dt>
              <dd>{a.consentVersion ?? "—"}</dd>
              <dt>Première publication</dt>
              <dd>{a.premierePublicationAt ? DATE_FMT.format(a.premierePublicationAt) : "—"}</dd>
              <dt>Dernière mise à jour</dt>
              <dd>{a.publishedAt ? DATE_FMT.format(a.publishedAt) : "—"}</dd>
              {a.motifRefus ? (
                <>
                  <dt>Motif de refus</dt>
                  <dd>
                    {MOTIFS_REFUS.find((m) => m.code === a.motifRefus)?.libelle ?? a.motifRefus}
                  </dd>
                </>
              ) : null}
            </dl>
          </AdminCard>

          <AdminCard>
            <h3 className="mb-2 font-semibold">Réponse d’Axion-IA (publique)</h3>
            {peutDecider ? (
              <form action={repondreForm} className="space-y-3">
                <input type="hidden" name="id" value={a.id} />
                <label htmlFor="reponse" className="admin-label">
                  Votre réponse publique
                </label>
                <textarea
                  id="reponse"
                  name="reponse"
                  rows={4}
                  maxLength={3000}
                  defaultValue={a.reponse ?? ""}
                  className="admin-input"
                />
                <button type="submit" className="admin-button">
                  Enregistrer la réponse
                </button>
                {a.reponduAt ? (
                  <span className="admin-meta-small ml-3">
                    Dernière réponse : {DATE_FMT.format(a.reponduAt)}
                  </span>
                ) : null}
              </form>
            ) : (
              <p className="admin-meta-small">{a.reponse ?? "Aucune réponse."}</p>
            )}
          </AdminCard>
        </div>

        <AdminCard>
          <h3 className="mb-3 font-semibold">Modération</h3>
          {peutDecider ? (
            <div className="flex flex-col gap-2">
              {a.status !== "published" ? (
                <form action={publierForm}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="admin-button admin-button-block">
                    Publier
                  </button>
                </form>
              ) : (
                <form action={masquerForm}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="admin-button-ghost admin-button-block">
                    Masquer
                  </button>
                </form>
              )}
              {a.status !== "archived" ? (
                <form action={archiverForm}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="admin-button-ghost admin-button-block">
                    Archiver
                  </button>
                </form>
              ) : null}
              <form action={refuserForm} className="mt-2 space-y-2">
                <input type="hidden" name="id" value={a.id} />
                <label htmlFor="motif" className="admin-label">
                  Motif du refus (obligatoire)
                </label>
                <select id="motif" name="motif" required defaultValue="" className="admin-input">
                  <option value="" disabled>
                    Choisir un motif…
                  </option>
                  {MOTIFS_REFUS.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.libelle}
                    </option>
                  ))}
                </select>
                <button type="submit" className="admin-button-ghost admin-button-block">
                  Refuser
                </button>
              </form>
            </div>
          ) : (
            <p className="admin-meta-small">Décisions réservées au super administrateur.</p>
          )}
        </AdminCard>
      </div>
    </AdminPageShell>
  );
}
