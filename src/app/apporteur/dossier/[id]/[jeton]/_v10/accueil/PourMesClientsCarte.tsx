// « Pour mes clients » : la fiche Journée IA avec « Imprimer » (lien direct vers son PDF, 0 geste de plus) et
// « Télécharger ma carte » (jamais « Commander »). Une entrée absente quand son interrupteur est éteint ; en
// vue administrateur le lien est `null` : un texte inerte. Serveur.
import { LienInerte } from "../../_vues/LienInerte";
import { Bloc } from "../blocs/Bloc";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type EntreeClients = {
  cle: string;
  libelle: string;
  action: string;
  icone: NomIcone;
  href: string | null;
  /** Une vignette qui n'est pas celle d'une fiche (flyer 2027). */
  miniature?: string;
};

export function PourMesClientsCarte({ entrees }: { entrees: readonly EntreeClients[] }) {
  if (entrees.length === 0) return null;
  return (
    <div className="mt-3.5">
      <Bloc fond="encre">
        <h2 className="font-extrabold">{T.clientsTitre}</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {entrees.map((e) => (
            <li
              key={e.cle}
              className="bg-paper text-fg flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
            >
              <p className="min-w-0 flex-[1_1_10rem] font-extrabold">{e.libelle}</p>
              {e.href ? (
                <a
                  href={e.href}
                  className="text-terracotta-deep border-border-strong focus-visible:outline-mocha inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl border px-4 font-bold"
                >
                  <Icone nom={e.icone} taille={22} />
                  {e.action}
                </a>
              ) : (
                <p className="font-bold">
                  <LienInerte texte={e.action} />
                </p>
              )}
            </li>
          ))}
        </ul>
      </Bloc>
    </div>
  );
}
