// Une ligne de l'historique des photos (lot 6-C1). Composant serveur, zéro JavaScript : le retrait est un
// formulaire natif dans un `<details>`, avec motif fermé et confirmation obligatoire.
import Link from "next/link";

import { AdminCard } from "@/components/admin/ui";
import { MOTIFS_RETRAIT_PHOTO_CONSOLE } from "@/features/apporteurs-reseau/page-equipe-regles";

import { retirerPhotoConsoleAction } from "./actions";
import type { LignePhoto } from "./lecture";
import { ETATS, MOTIFS_RETRAIT, ORIGINES, libelle, peutEtreRetiree } from "./libelles";

const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

export function LignePhotoConsole({
  ligne,
  adminPrefix,
  avecNom,
}: {
  ligne: LignePhoto;
  adminPrefix: string;
  /** Liste générale : le nom et les liens. Historique d'un apporteur : déjà dans le titre. */
  avecNom: boolean;
}) {
  const base = `/fr/${adminPrefix}/apporteurs`;
  return (
    <AdminCard as="article">
      <div className="flex flex-wrap items-start gap-[var(--space-admin-3)]">
        {ligne.etat === "publiee" ? (
          // eslint-disable-next-line @next/next/no-img-element -- route admin protégée, no-store : pas d'optimiseur
          <img
            src={`/api/admin/equipe/photo/${ligne.memberId}`}
            alt={`Photo de ${ligne.nom}`}
            width={72}
            height={72}
            loading="lazy"
            decoding="async"
            className="rounded-full border border-[color:var(--color-admin-border)] object-cover"
            style={{ width: 72, height: 72 }}
          />
        ) : null}
        <div className="min-w-0 flex-1 break-words">
          {avecNom ? (
            <p className="font-semibold">
              <Link href={`${base}/${ligne.apporteurId}`} className="underline">
                {ligne.nom}
              </Link>
            </p>
          ) : null}
          <p>
            <span className="font-semibold">{libelle(ETATS, ligne.etat)}</span> ·{" "}
            {libelle(ORIGINES, ligne.origine)}
          </p>
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Reçue le {DATE.format(ligne.creeAt)}
            {ligne.publieeAt ? ` · mise en place le ${DATE.format(ligne.publieeAt)}` : ""}
            {ligne.remplaceeAt ? ` · remplacée le ${DATE.format(ligne.remplaceeAt)}` : ""}
            {ligne.retireeAt ? ` · retirée le ${DATE.format(ligne.retireeAt)}` : ""}
          </p>
          {ligne.retraitOrigine ? (
            <p className="text-[length:var(--text-admin-sm)]">
              {ligne.retraitOrigine === "personne"
                ? "Retirée par la personne"
                : "Retirée par Axion-IA.com"}
              {ligne.retraitMotif ? ` : ${libelle(MOTIFS_RETRAIT, ligne.retraitMotif)}` : ""}
            </p>
          ) : null}
          {avecNom ? (
            <p>
              <Link href={`${base}/photos/${ligne.apporteurId}`} className="underline">
                Voir l&apos;historique
              </Link>
            </p>
          ) : null}
          {peutEtreRetiree(ligne.etat) ? (
            <details className="mt-[var(--space-admin-2)]">
              <summary className="cursor-pointer underline">Retirer cette photo</summary>
              <form
                action={retirerPhotoConsoleAction}
                className="mt-[var(--space-admin-2)] space-y-2"
              >
                <input type="hidden" name="adminPrefix" value={adminPrefix} />
                <input type="hidden" name="apporteurId" value={ligne.apporteurId} />
                <input type="hidden" name="photoId" value={ligne.id} />
                <label className="block">
                  Motif
                  <select
                    name="motif"
                    required
                    defaultValue=""
                    className="mt-1 block w-full max-w-xs border p-2"
                  >
                    <option value="" disabled>
                      Choisir un motif
                    </option>
                    {MOTIFS_RETRAIT_PHOTO_CONSOLE.map((m) => (
                      <option key={m} value={m}>
                        {MOTIFS_RETRAIT[m]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-start gap-2">
                  <input type="checkbox" name="confirmation" value="oui" required />
                  <span>
                    Je confirme. La photo est mise à l&apos;écart, rien n&apos;est effacé.
                    L&apos;accord de la personne est gardé.
                  </span>
                </label>
                <button type="submit" className="admin-button-secondary">
                  Retirer la photo
                </button>
              </form>
            </details>
          ) : null}
        </div>
      </div>
    </AdminCard>
  );
}
