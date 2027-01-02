// « Versés » (vert) à côté de « Mes supports » (vignettes). Serveur. Le total versé est celui que la lecture
// des statistiques donne déjà (douze mois) : rien n'est additionné ici.
import { cheminMiniature } from "@/features/apporteurs-reseau/supports/miniatures";

import { LienInerte } from "../../_vues/LienInerte";
import { Bloc } from "../blocs/Bloc";
import { Cible } from "../blocs/dessins";
import { Icone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import type { EntreeClients } from "./PourMesClientsCarte";

export function Verses({
  montant,
  detail,
  declarees,
  protegees,
  suivies = null,
}: {
  /** Fiches éteintes : le nombre d'entreprises suivies, comme sur l'accueil actuel. */
  suivies?: number | null;
  /** Déjà mis en forme ; `null` : pas de statistiques (rubrique des commissions éteinte). */
  montant: string | null;
  detail?: string | null;
  declarees: number;
  protegees: number;
}) {
  return (
    <Bloc fond="vert" className="h-full">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          {montant === null ? null : (
            <>
              <h2 className="font-extrabold">{T.verseDouzeMois}</h2>
              <p className="text-[length:var(--sb-chiffre)] leading-tight font-extrabold">
                {montant}
              </p>
              {detail ? <p>{detail}</p> : null}
            </>
          )}
          <p className="mt-2 font-bold">{T.declareesEtProtegees(declarees, protegees)}</p>
          {suivies === null ? null : (
            <p>
              {T.entreprisesSuivies} {suivies}
            </p>
          )}
        </div>
        <Cible className="w-28 shrink-0 max-[479px]:hidden" />
      </div>
    </Bloc>
  );
}

export function MesSupports({
  entrees,
  fiche,
  commander,
}: {
  entrees: readonly EntreeClients[];
  /** La clé de la fiche dont la vignette est montrée ; `null` : aucune. */
  fiche: string | null;
  commander: { href: string; libelle: string } | null;
}) {
  if (entrees.length === 0 && !commander) return null;
  return (
    <Bloc fond="encre" className="h-full">
      <h2 className="font-extrabold">{T.supportsTitre}</h2>
      <ul className="flex flex-wrap gap-x-10 gap-y-3">
        {entrees.map((e) => (
          <li key={e.cle} className="flex min-w-0 items-center gap-3">
            {e.cle === fiche || e.miniature ? (
              // eslint-disable-next-line @next/next/no-img-element -- vignette statique déjà à sa taille.
              <img
                src={e.miniature ?? cheminMiniature(e.cle)}
                alt=""
                width={56}
                height={80}
                className="rounded-lg"
              />
            ) : null}
            <div className="min-w-0">
              <p className="font-bold">{e.libelle}</p>
              {e.href ? (
                <a
                  href={e.href}
                  className="bg-paper text-terracotta-deep focus-visible:outline-mocha-fg mt-1 inline-flex min-h-[48px] items-center gap-2 rounded-full px-4 font-bold focus-visible:outline-3 focus-visible:outline-solid"
                >
                  <Icone nom={e.icone} taille={20} />
                  {e.action}
                </a>
              ) : (
                <p className="font-bold">
                  <LienInerte texte={e.action} />
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {commander ? (
        <a
          href={commander.href}
          className="inline-flex min-h-[48px] items-center self-start font-bold underline underline-offset-4"
        >
          {commander.libelle} →
        </a>
      ) : null}
    </Bloc>
  );
}
