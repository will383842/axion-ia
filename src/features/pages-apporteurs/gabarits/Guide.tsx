/**
 * Gabarit « Guide » (pages 2, 3, 4, 63) : un trajet. Héros sur sable avec un itinéraire numéroté, étapes en escalier,
 * deux voies face aux rôles (vous, l'équipe), renvoi à l'offre en bandeau.
 */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { Fin } from "../blocs/Fin";
import { Hero } from "../blocs/Hero";
import { SectionsB1 } from "../blocs/SectionsB1";
import { Escalier, Itineraire, Voies } from "../blocs/Trajet";
import type { BlocDe } from "../types";
import type { ProprietesGabarit } from "./Page";

export default function Guide({ ctx, entree }: ProprietesGabarit) {
  const { page } = ctx;
  const frise = page.sections.find((s) => s.bloc.type === "frise")?.bloc as
    BlocDe<"frise"> | undefined;
  return (
    <>
      <Hero
        c={ctx.c}
        page={page}
        entree={entree}
        visuel={<Itineraire etapes={frise?.etapes ?? []} mots={page.illustration.mots ?? []} />}
      />
      <SectionsB1
        ctx={ctx}
        mise={(bloc) => {
          if (bloc.type === "frise") {
            return { classe: "aa-b1-marches", contenu: <Escalier etapes={bloc.etapes} /> };
          }
          if (bloc.type === "colonnes") {
            return { classe: "aa-b1-roles", contenu: <Voies colonnes={bloc.colonnes} /> };
          }
          if (bloc.type === "offre") {
            return {
              classe: "aa-b1-bandeau",
              contenu: (
                <div className="aa-b1-offre">
                  <span className="aa-b1-sceau" aria-hidden="true">
                    <PictoTrait nom="calendrier" classe="aa-b1-grande-ic" />
                  </span>
                  <div className="aa-texte">
                    {bloc.paragraphes.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                    {/* Lien HTML simple, voulu : `next/link` est un module client (aucun sur ces pages). */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a className="aa-lien" href="/fr/journee-ia">
                      Voir la page de La Journée IA
                      <PictoTrait nom="fleche" classe="aa-ic" />
                    </a>
                  </div>
                </div>
              ),
            };
          }
          return {};
        }}
      />
      <Fin ctx={ctx} entree={entree} />
    </>
  );
}
