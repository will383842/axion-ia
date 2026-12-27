// « Pour mes clients » : la fiche Journée IA avec « Imprimer » (lien direct vers son PDF, 0 geste de plus) et
// « Télécharger ma carte » (jamais « Commander »). Une entrée absente quand son interrupteur est éteint ; en
// vue administrateur le lien est `null` : un texte inerte. Serveur.
import { LienInerte } from "../../_vues/LienInerte";
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type EntreeClients = {
  cle: string;
  libelle: string;
  action: string;
  icone: NomIcone;
  href: string | null;
};

export function PourMesClientsCarte({ entrees }: { entrees: readonly EntreeClients[] }) {
  if (entrees.length === 0) return null;
  return (
    <section className="mt-8">
      <EnTeteSection titre={T.clientsTitre} />
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {entrees.map((e) => (
          <li key={e.cle}>
            <Carte className="flex h-full min-w-0 flex-wrap items-center justify-between gap-4 p-4! md:p-4!">
              <p className="min-w-0 flex-[1_1_10rem] text-[18px] font-bold">{e.libelle}</p>
              {e.href ? (
                <a
                  href={e.href}
                  className="text-terracotta-deep border-border-strong focus-visible:outline-terracotta inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl border px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
                >
                  <Icone nom={e.icone} taille={22} />
                  {e.action}
                </a>
              ) : (
                <p className="text-[18px] font-bold">
                  <LienInerte texte={e.action} />
                </p>
              )}
            </Carte>
          </li>
        ))}
      </ul>
    </section>
  );
}
