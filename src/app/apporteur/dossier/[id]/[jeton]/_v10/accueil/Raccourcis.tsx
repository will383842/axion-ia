// « Raccourcis » : des liens, jamais un bouton plein (la seule action pleine de l'Accueil est le héros).
// Un lien `null` (vue administrateur) devient un texte inerte. Serveur.
import { LienInerte } from "../../_vues/LienInerte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type Raccourci = { cle: string; libelle: string; icone: NomIcone; href: string | null };

export function Raccourcis({ raccourcis }: { raccourcis: readonly Raccourci[] }) {
  if (raccourcis.length === 0) return null;
  return (
    <section className="mt-8">
      <EnTeteSection titre={T.raccourcisTitre} />
      <ul className="mt-3 flex flex-wrap gap-3">
        {raccourcis.map((r) => (
          <li key={r.cle}>
            {r.href ? (
              <a
                href={r.href}
                className="bg-paper border-border focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 rounded-full border px-5 text-[17px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
              >
                <Icone nom={r.icone} taille={22} />
                {r.libelle}
              </a>
            ) : (
              <p className="inline-flex min-h-[48px] items-center text-[18px] font-semibold">
                <LienInerte texte={r.libelle} />
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
