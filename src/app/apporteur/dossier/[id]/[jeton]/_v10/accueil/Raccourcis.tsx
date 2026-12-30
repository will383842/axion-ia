// « Raccourcis » : des liens, jamais un bouton plein (la seule action pleine de l'Accueil est le héros).
// Un lien `null` (vue administrateur) devient un texte inerte. Serveur.
import { LienInerte } from "../../_vues/LienInerte";
import { Bloc } from "../blocs/Bloc";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type Raccourci = { cle: string; libelle: string; icone: NomIcone; href: string | null };

const FONDS = ["peche", "pechevif", "jaune", "sable"] as const;

export function Raccourcis({ raccourcis }: { raccourcis: readonly Raccourci[] }) {
  if (raccourcis.length === 0) return null;
  return (
    <section className="mt-3.5">
      <h2 className="text-[length:var(--sb-carte)] font-extrabold">{T.raccourcisTitre}</h2>
      <ul className="mt-3 grid grid-cols-2 gap-3.5 min-[1100px]:grid-cols-4">
        {raccourcis.map((r, i) => {
          const fond = FONDS[i % FONDS.length]!;
          const contenu = (
            <>
              <Icone nom={r.icone} taille={28} />
              <span className="mt-auto font-extrabold [overflow-wrap:anywhere]">
                {r.href ? r.libelle : <LienInerte texte={r.libelle} />}
              </span>
            </>
          );
          return (
            <li key={r.cle} className="flex">
              <Bloc fond={fond} href={r.href ?? undefined} className="min-h-[112px] w-full">
                {contenu}
              </Bloc>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
