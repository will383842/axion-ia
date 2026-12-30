import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import { EspaceCadre } from "../../EspaceCadre";
import { Bloc } from "../blocs/Bloc";
import { Pastille, type TonPastille } from "../blocs/Pastille";
import { TEXTES_PHOTOS_RECENTES_V10 as T } from "../textes-v10/photo";
import type { PhotoRecente } from "./lecture";

const LIEN =
  "border-border text-fg bg-paper focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-full border-2 px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

const TON: Partial<Record<PhotoRecente["etat"], TonPastille>> = {
  publiee: "vert",
  refusee: "brique",
  en_examen: "safran",
};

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
  dossier: Pick<DossierVue, "id" | "prenom"> & { signeParSocieteAt?: Date | null };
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
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      sousTitre={T.intro}
      bandeau={{}}
    >
      <div className="mt-5 grid max-w-[640px] gap-4">
        {photos.length === 0 ? (
          <Bloc fond="sable">
            <p role="status" data-etat="vide">
              {T.vide}
            </p>
          </Bloc>
        ) : (
          <ul aria-label={T.listeLibelle} className="grid gap-4 sm:grid-cols-2">
            {photos.map((p) => (
              <li key={p.rang} className="flex">
                <Bloc fond="blanc" className="flex-1 items-start">
                  <Pastille mot={T.etats[p.etat]} ton={TON[p.etat] ?? "neutre"} />
                  <span className="font-bold">
                    {T.le} {jourFr(p.date)}
                  </span>
                </Bloc>
              </li>
            ))}
          </ul>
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
