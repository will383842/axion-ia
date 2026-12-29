// Le chemin d'une vente : une station par étape, les entreprises posées là où le serveur les dit (`etape`).
// Aucun montant, aucun calcul ici. Serveur, sans JavaScript.
import type { DeclarationVue } from "@/features/apporteurs-reseau/declaration-entreprise";
import { ETAPES_VENTE } from "@/features/apporteurs-reseau/etape-vente";

import { Facade } from "../blocs/dessins";
import { initiales } from "../blocs/PastilleInitiales";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

export function CheminVente({ declarations }: { declarations: ReadonlyArray<DeclarationVue> }) {
  if (!declarations.some((d) => d.etape)) return null;
  return (
    <section aria-labelledby="chemin-vente" data-fond="encre" className="rounded-3xl p-4">
      <h2 id="chemin-vente" className="text-[20px] font-extrabold">
        {T.cheminTitre}
      </h2>
      <ol className="sb-chemin">
        {ETAPES_VENTE.map((etape) => {
          const ici = declarations.filter((d) => d.etape === etape);
          return (
            <li key={etape} data-etape={etape} data-occupee={ici.length > 0 || undefined}>
              <span className="block text-[18px] font-bold">{T.etapes[etape]}</span>
              {ici.length === 0 ? (
                <span className="sr-only">{T.aucuneEntreprise}</span>
              ) : (
                <ul>
                  {ici.map((d) => (
                    <li key={d.id}>
                      <a href={`#ent-${d.id}`} className="sb-chemin-lien">
                        <Facade initiales={initiales(d.denomination)} />
                        <span className="sr-only">{d.denomination}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
