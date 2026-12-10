import { AdminBadge, AdminCard } from "@/components/admin/ui";

import type { Filtre, LignePhotoConsole } from "./lecture";
import { LIBELLE_MOTIF, type MotifRetrait } from "./motifs";
import { TiroirRetrait } from "./TiroirRetrait";

const ETAT: Record<
  string,
  { libelle: string; ton: "success" | "neutral" | "warning" | "destructive" }
> = {
  publiee: { libelle: "En place", ton: "success" },
  precedente: { libelle: "Précédente", ton: "neutral" },
  retiree: { libelle: "Retirée", ton: "destructive" },
  refusee: { libelle: "Refusée par l'examen", ton: "warning" },
  non_publiee: { libelle: "Non publiée", ton: "warning" },
  en_examen: { libelle: "En examen", ton: "neutral" },
};

const FILTRES_LIBELLE: Record<Filtre, string> = {
  recentes: "Récentes",
  retirees: "Retirées",
  refusees: "Refusées",
  toutes: "Historique",
};

const jour = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" }).format(d);

/** Liste des photos : onglets en liens GET, une carte par photo, retrait seulement sur celle qui est en place. Serveur. */
export function ListePhotos({
  lignes,
  filtre,
  base,
  peutRetirer,
}: {
  lignes: LignePhotoConsole[];
  filtre: Filtre;
  base: string;
  peutRetirer: boolean;
}) {
  return (
    <>
      <nav aria-label="Photos" className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(FILTRES_LIBELLE) as Filtre[]).map((f) => (
          <a
            key={f}
            href={`${base}?etat=${f}`}
            aria-current={f === filtre ? "page" : undefined}
            className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-[15px] font-semibold ${
              f === filtre ? "admin-button-primary" : "admin-button-secondary"
            }`}
          >
            {FILTRES_LIBELLE[f]}
          </a>
        ))}
      </nav>
      {lignes.length === 0 ? <p>Aucune photo dans cette liste.</p> : null}
      <ul className="grid gap-3">
        {lignes.map((l) => {
          const e = ETAT[l.etat] ?? { libelle: l.etat, ton: "neutral" as const };
          return (
            <li key={l.id} data-photo-id={l.id}>
              <AdminCard as="article">
                <div className="flex flex-wrap items-center gap-3">
                  {l.etat === "publiee" ? (
                    // eslint-disable-next-line @next/next/no-img-element -- route admin protégée, no-store
                    <img
                      src={`/api/admin/equipe/photo/${l.memberId}`}
                      alt={`Photo de ${l.prenom ?? "l'apporteur"}`}
                      width={64}
                      height={64}
                      className="size-16 rounded-full object-cover"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold">{l.prenom ?? "Apporteur"}</p>
                    <p className="text-[15px]">Déposée le {jour(l.creeAt)}</p>
                  </div>
                  <AdminBadge tone={e.ton}>{e.libelle}</AdminBadge>
                </div>
                {l.etat === "retiree" ? (
                  <p className="mt-2 text-[15px]">
                    Retirée{" "}
                    {l.retraitOrigine === "console" ? "par Axion-IA.com" : "par la personne"}
                    {l.retireeAt ? ` le ${jour(l.retireeAt)}` : ""}
                    {l.retraitMotif && l.retraitMotif in LIBELLE_MOTIF
                      ? ` — ${LIBELLE_MOTIF[l.retraitMotif as MotifRetrait]}`
                      : ""}
                    .
                  </p>
                ) : null}
                {peutRetirer &&
                (l.etat === "publiee" || l.etat === "precedente") &&
                l.apporteurId ? (
                  <TiroirRetrait photoId={l.id} retour={base} />
                ) : null}
              </AdminCard>
            </li>
          );
        })}
      </ul>
    </>
  );
}
