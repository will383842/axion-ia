import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import { EspaceCadre } from "../../EspaceCadre";
import { Carte } from "../blocs/Carte";
import { TEXTES_PHOTOS_RECENTES_V10 as T } from "../textes-v10/photo";
import type { PhotoRecente } from "./lecture";

const LIEN =
  "border-border text-fg bg-paper focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-xl border px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

const jourFr = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(d);

/** « Photos récentes » (DS-25) : même gabarit que « Ma photo ». Liste vide : état vide propre. Serveur. */
export function VuePhotosRecentesV10({
  dossier,
  jeton,
  photos,
}: {
  dossier: Pick<DossierVue, "id" | "prenom">;
  jeton: string;
  photos: readonly PhotoRecente[];
}) {
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={T.titre}
    >
      <div className="mt-5 grid max-w-[480px] gap-5">
        <Carte>
          <p className="text-fg-soft text-[18px]">{T.intro}</p>
        </Carte>
        {photos.length === 0 ? (
          <Carte>
            <p role="status" className="text-fg text-[18px]" data-etat="vide">
              {T.vide}
            </p>
          </Carte>
        ) : (
          <Carte>
            <ul aria-label={T.listeLibelle} className="divide-border grid divide-y">
              {photos.map((p) => (
                <li
                  key={p.rang}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-3"
                >
                  <span className="text-fg text-[18px] font-bold">{T.etats[p.etat]}</span>
                  <span className="text-fg-soft text-[18px]">
                    {T.le} {jourFr(p.date)}
                  </span>
                </li>
              ))}
            </ul>
          </Carte>
        )}
        <div>
          <a href={`${base}/photo`} className={LIEN}>
            {T.lienMaPhoto}
          </a>
        </div>
      </div>
    </EspaceCadre>
  );
}
