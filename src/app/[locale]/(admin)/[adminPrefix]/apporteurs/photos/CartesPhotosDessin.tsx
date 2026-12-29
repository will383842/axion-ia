/**
 * Photos au nouveau dessin (lot 6-H4) : une carte par photo, mêmes informations et même retrait
 * que `LignePhotoConsole`. Composant SERVEUR, zéro JavaScript.
 */
import Link from "next/link";

import { AdminBadge } from "@/components/admin/ui";
import { Avatar } from "@/components/admin/ui/console/Avatar";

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
import { RetraitPhoto } from "./LignePhotoConsole";

const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

export function CartesPhotosDessin({
  lignes,
  adminPrefix,
  avecNom,
}: {
  lignes: ReadonlyArray<LignePhoto>;
  adminPrefix: string;
  avecNom: boolean;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/apporteurs`;
  return (
    <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
      {lignes.map((l) => {
        const etat = l.etat === "publiee" && !l.enPlace ? PLUS_AFFICHEE : libelle(ETATS, l.etat);
        const raison =
          l.etat === "refusee" && l.refusMotif
            ? libelle(RAISONS_REFUS, l.refusMotif)
            : l.etat === "non_publiee" && l.raisonNonPublication
              ? libelle(RAISONS_NON_PUBLICATION, l.raisonNonPublication)
              : null;
        return (
          <li key={l.id} className="carte flex flex-col gap-2 p-3 [overflow-wrap:anywhere]">
            {l.enPlace ? (
              // eslint-disable-next-line @next/next/no-img-element -- route admin protégée, no-store : pas d'optimiseur
              <img
                src={`/api/admin/equipe/photo/${l.memberId}`}
                alt={`Photo de ${l.nom}`}
                width={240}
                height={240}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full rounded-[var(--radius-admin-md)] bg-[color:var(--cd-sable)] object-cover"
              />
            ) : (
              <span className="flex aspect-square w-full items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-sable)]">
                <Avatar nom={l.nom} taille={84} />
              </span>
            )}
            {avecNom ? (
              <Link
                href={`${base}/${l.apporteurId}`}
                className="inline-flex min-h-[44px] items-center text-[16px] font-bold underline"
              >
                {l.nom}
              </Link>
            ) : null}
            <p className="flex flex-wrap items-center gap-2">
              <AdminBadge
                plein
                tone={
                  etat === ETATS.publiee
                    ? "success"
                    : l.etat === "refusee"
                      ? "destructive"
                      : "neutral"
                }
              >
                {etat}
              </AdminBadge>
              <span className="doux">{libelle(ORIGINES, l.origine)}</span>
            </p>
            {raison ? <p className="doux">Raison : {raison}</p> : null}
            <p className="doux">
              Reçue le {DATE.format(l.creeAt)}
              {l.publieeAt ? ` · mise en place le ${DATE.format(l.publieeAt)}` : ""}
              {l.remplaceeAt ? ` · remplacée le ${DATE.format(l.remplaceeAt)}` : ""}
              {l.retireeAt ? ` · retirée le ${DATE.format(l.retireeAt)}` : ""}
            </p>
            {l.retraitOrigine ? (
              <p className="doux">
                {l.retraitOrigine === "personne"
                  ? "Retirée par la personne"
                  : "Retirée par Axion-IA.com"}
                {l.retraitMotif ? ` : ${libelle(MOTIFS_RETRAIT, l.retraitMotif)}` : ""}
              </p>
            ) : null}
            {avecNom ? (
              <Link
                href={`${base}/photos/${l.apporteurId}`}
                className="inline-flex min-h-[44px] items-center underline"
              >
                <span>
                  Voir l&apos;historique<span className="sr-only"> de {l.nom}</span>
                </span>
              </Link>
            ) : null}
            <RetraitPhoto ligne={l} adminPrefix={adminPrefix} />
          </li>
        );
      })}
    </ul>
  );
}
