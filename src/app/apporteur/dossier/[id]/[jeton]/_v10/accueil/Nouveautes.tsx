// « Nouveautés » : absente tant qu'aucune source n'alimente la liste (l'ancien accueil n'en a pas d'autre
// que les déclarations, déjà montrées plus haut). Serveur.
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type Nouveaute = { cle: string; date: string; titre: string; ligne: string; href: string };

export function Nouveautes({ items }: { items: readonly Nouveaute[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-8">
      <EnTeteSection titre={T.nouveautesTitre} />
      <ul className="mt-3 grid gap-3">
        {items.map((n) => (
          <li key={n.cle}>
            <Carte className="p-4! md:p-4!">
              <a href={n.href} className="block min-h-[48px]">
                <span className="text-fg-soft block text-[18px]">{n.date}</span>
                <span className="block text-[18px] font-bold">{n.titre}</span>
                <span className="block text-[18px]">{n.ligne}</span>
              </a>
            </Carte>
          </li>
        ))}
      </ul>
    </section>
  );
}
