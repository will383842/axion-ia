import type { DeclarationVue } from "@/features/apporteurs-reseau/declaration-entreprise";
import type { CommissionDeLaPresentation } from "@/features/apporteurs-reseau/prestation-presentation";

import { Icone, type NomIcone } from "../icones";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";
import type { FiltreEntreprises } from "./BandeResume";
import { CarteEntreprise } from "./CarteEntreprise";

type Commissions = ReadonlyMap<string, ReadonlyArray<CommissionDeLaPresentation>>;

/**
 * Les déclarations groupées par état, avec intertitres : à suivre, réservées, terminées, puis « Pas
 * disponible » (grisé, discret, sans cause). Un groupe vide n'a pas d'intertitre. Les groupes viennent
 * de `grouperDeclarations` : la liste et les tuiles de la bande de résumé sont une seule lecture. Serveur.
 */
export function ListeGroupee({
  groupes,
  indisponibles,
  filtre,
  commissions,
  enExamen,
  contratDepuis2_8,
  liens,
  prenomApporteur,
  completer,
  ouverte,
  redeclarer,
}: {
  redeclarer?: { id: string; jeton: string } | undefined;
  groupes: Record<FiltreEntreprises, DeclarationVue[]>;
  indisponibles: DeclarationVue[];
  /** Un filtre actif n'affiche que son groupe ; « Pas disponible » n'est jamais un filtre. */
  filtre: FiltreEntreprises | null;
  commissions: Commissions;
  /** Les ventes que l'équipe examine : leur commission due ne se dit pas acquise. */
  enExamen: ReadonlySet<string>;
  contratDepuis2_8: boolean;
  /** Lien personnel de réservation par déclaration (id → adresse). */
  liens?: ReadonlyMap<string, string>;
  prenomApporteur: string;
  completer?: (presentationId: string) => React.ReactNode;
  /** La carte à déplier (retour d'un envoi). */
  ouverte?: string | undefined;
}) {
  const tous: Array<{
    cle: FiltreEntreprises | "indisponibles";
    titre: string;
    icone: NomIcone | null;
    cartes: DeclarationVue[];
  }> = [
    { cle: "suivre", titre: T.groupeSuivre, icone: "horloge", cartes: groupes.suivre },
    { cle: "protegees", titre: T.groupeProtegees, icone: "cadenas", cartes: groupes.protegees },
    { cle: "terminees", titre: T.groupeTerminees, icone: "coche", cartes: groupes.terminees },
    { cle: "indisponibles", titre: T.groupeIndisponibles, icone: null, cartes: indisponibles },
  ];
  const visibles = tous.filter((g) => g.cartes.length > 0 && (!filtre || g.cle === filtre));
  return (
    <div className="space-y-8">
      {visibles.map((g) => (
        <section
          key={g.cle}
          data-groupe={g.cle}
          aria-labelledby={`groupe-${g.cle}`}
          {...(g.cle === "protegees" ? { "data-fond": "vert", className: "rounded-3xl p-3" } : {})}
        >
          <h2
            id={`groupe-${g.cle}`}
            data-intertitre
            className={`flex items-center gap-2 text-[20px] font-extrabold ${g.cle === "indisponibles" ? "text-fg-soft" : g.cle === "protegees" ? "px-1" : "text-fg"}`}
          >
            {g.icone ? <Icone nom={g.icone} taille={22} /> : null}
            {g.titre}
          </h2>
          <ul
            className={`mt-3 grid items-start gap-3 p-0 ${g.cle === "protegees" ? "min-[1200px]:grid-cols-2" : ""}`}
          >
            {g.cartes.map((d) => (
              <CarteEntreprise
                key={d.id}
                groupe={g.cle}
                redeclarer={redeclarer}
                declaration={d}
                contratDepuis2_8={contratDepuis2_8}
                lienReservation={liens?.get(d.id)}
                prenomApporteur={prenomApporteur}
                completer={completer?.(d.id)}
                ouverte={d.id === ouverte}
                {...(g.cle === "terminees" || g.cle === "protegees"
                  ? { commissions: commissions.get(d.id) ?? [], enExamen: enExamen.has(d.id) }
                  : {})}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
