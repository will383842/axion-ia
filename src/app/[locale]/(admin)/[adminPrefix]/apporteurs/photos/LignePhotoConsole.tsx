// Une ligne de l'historique des photos (lot 6-C1). Composant serveur, zéro JavaScript : le retrait est un
// formulaire natif dans un `<details>`, avec motif fermé et confirmation obligatoire.
import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import Link from "next/link";

import { AdminCard } from "@/components/admin/ui";
import { MOTIFS_RETRAIT_PHOTO_CONSOLE } from "@/features/apporteurs-reseau/page-equipe-regles";

import { retirerPhotoConsoleAction } from "./actions";
import type { LignePhoto } from "./lecture";
import {
  ETATS,
  MOTIFS_RETRAIT,
  ORIGINES,
  PLUS_AFFICHEE,
  RAISONS_NON_PUBLICATION,
  RAISONS_REFUS,
  libelle,
} from "./libelles";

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
  const etat =
    ligne.etat === "publiee" && !ligne.enPlace ? PLUS_AFFICHEE : libelle(ETATS, ligne.etat);
  const raison =
    ligne.etat === "refusee" && ligne.refusMotif
      ? libelle(RAISONS_REFUS, ligne.refusMotif)
      : ligne.etat === "non_publiee" && ligne.raisonNonPublication
        ? libelle(RAISONS_NON_PUBLICATION, ligne.raisonNonPublication)
        : null;
  return (
    <AdminCard as="article">
      <div className="flex flex-wrap items-start gap-[var(--space-admin-3)]">
        {ligne.enPlace ? (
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
              <Link
                href={`${base}/${ligne.apporteurId}`}
                className="inline-flex min-h-[44px] items-center underline"
              >
                {ligne.nom}
              </Link>
            </p>
          ) : null}
          <p>
            <span className="font-semibold">{etat}</span> · {libelle(ORIGINES, ligne.origine)}
          </p>
          {raison ? <p className="text-[length:var(--text-admin-sm)]">Raison : {raison}</p> : null}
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
              <Link
                href={`${base}/photos/${ligne.apporteurId}`}
                className="inline-flex min-h-[44px] items-center underline"
              >
                <span>
                  Voir l&apos;historique<span className="sr-only"> de {ligne.nom}</span>
                </span>
              </Link>
            </p>
          ) : null}
          {ligne.retirable ? (
            <details className="mt-[var(--space-admin-2)]">
              <summary className="min-h-[44px] cursor-pointer py-3 underline">
                Retirer cette photo<span className="sr-only"> de {ligne.nom}</span>
              </summary>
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
                    Je confirme. La photo est mise à l&apos;écart, rien n&apos;est effacé. Aucun
                    e-mail ne part. L&apos;accord de la personne est gardé.
                  </span>
                </label>
                <BoutonEnvoi className="admin-button-secondary">Retirer la photo</BoutonEnvoi>
              </form>
            </details>
          ) : null}
        </div>
      </div>
    </AdminCard>
  );
}
