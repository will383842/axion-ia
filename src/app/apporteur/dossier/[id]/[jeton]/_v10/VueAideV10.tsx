// « AIDE » V10 (écran E-06 de la maquette) : « Une question ? ». SERVEUR, zéro JavaScript client nouveau :
// le formulaire (FormulaireAide, composant client) est construit par la page et passé en propriété,
// comme pour l'ancienne vue. « Proposer une idée », « Signaler une difficulté » et « Mes demandes »
// viennent avec le lot des retours (E2, E5) : ils ne sont rendus nulle part ici.
import { cloneElement, isValidElement } from "react";

import { documentsRemis } from "@/features/apporteurs-reseau/documents-remis";
import { calculerEtapes } from "@/features/apporteurs-reseau/pour-demarrer/etat";
import {
  ETAPES_POUR_DEMARRER,
  TITRE_POUR_DEMARRER,
} from "@/features/apporteurs-reseau/pour-demarrer/textes";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";

import { ActionReservee } from "../_vues/ActionReservee";
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { Carte } from "./blocs/Carte";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { LIEN } from "./compte/CartesCompte";
import { TEXTES_AIDE_V10 as T } from "./textes-v10/aide";

const CLES_TUTORIELS = ["guide", "fiche-commissions", "charte", "outils"] as const;

/** Le formulaire est partagé avec l'espace actuel : le nouveau dessin lui demande ses textes en 18 px. */
function lisible(formulaire: React.ReactNode): React.ReactNode {
  return isValidElement<{ corps18?: boolean }>(formulaire) && typeof formulaire.type !== "string"
    ? cloneElement(formulaire, { corps18: true })
    : formulaire;
}

export function VueAideV10({
  ctx,
  formulaire,
}: {
  ctx: ContexteEspace;
  /** Le formulaire réel (composant client) construit par la PAGE ; ignoré en vue administrateur. */
  formulaire?: React.ReactNode;
}): React.JSX.Element {
  const enConsole = estConsole(ctx);
  const tutoriels = documentsRemis({
    espace: ctx.base,
    sousContrat: true,
    contratSigneDisponible: false,
    livretDisponible: false,
  }).filter((d) => (CLES_TUTORIELS as readonly string[]).includes(d.cle));
  const demarrer = calculerEtapes(
    { pageEnLigne: false, carteFaite: false, reseauxFaits: false },
    ctx.base,
    kitReseauxActif(),
  );
  return (
    <div data-v10="aide" className="mt-4 grid gap-5">
      <p className="text-fg-soft text-[18px] leading-relaxed">{T.intro}</p>

      <Carte>
        <EnTeteSection titre={T.poser.titre} phrase={T.poser.phrase} />
        {enConsole || !formulaire ? (
          <ActionReservee libelle={T.poser.titre} />
        ) : (
          lisible(formulaire)
        )}
      </Carte>

      <Carte>
        <section id="tutoriels" className="scroll-mt-20">
          <EnTeteSection titre={T.tutoriels.titre} phrase={T.tutoriels.phrase} />
          <ul className="mt-3 grid gap-1">
            {tutoriels.map((d) => (
              <li key={d.cle}>
                {enConsole ? (
                  <LienInerte texte={d.titre} />
                ) : (
                  <a
                    href={d.href}
                    className={LIEN}
                    {...(d.nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
                  >
                    {d.titre}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      </Carte>

      {/* M-07 : les trois liens de « Pour démarrer » restent ici quand le bloc de l'accueil est replié. */}
      <Carte>
        <EnTeteSection titre={TITRE_POUR_DEMARRER} />
        <ul className="mt-3 grid gap-1">
          {demarrer.map((e) => {
            const texte = ETAPES_POUR_DEMARRER.find((t) => t.cle === e.cle)!.bouton;
            return (
              <li key={e.cle}>
                {enConsole ? (
                  <LienInerte texte={texte} />
                ) : (
                  <a href={e.href} className={LIEN}>
                    {texte}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </Carte>

      <Carte>
        <EnTeteSection titre={T.faq.titre} />
        <div className="mt-3 grid gap-2">
          {T.questions.map((x) => (
            <details key={x.q} className="border-border rounded-xl border">
              <summary className="focus-visible:outline-terracotta flex min-h-[48px] cursor-pointer items-center px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
                {x.q}
              </summary>
              <p className="text-fg-soft px-4 pb-4 text-[18px] leading-relaxed [overflow-wrap:anywhere]">
                {x.r}
              </p>
              {"lien" in x ? (
                <p className="px-4 pb-4">
                  {enConsole ? (
                    <LienInerte texte={x.lien.texte} />
                  ) : (
                    <a href={x.lien.href} className={LIEN}>
                      {x.lien.texte}
                    </a>
                  )}
                </p>
              ) : null}
            </details>
          ))}
        </div>
      </Carte>

      {enConsole ? null : (
        <a href={ctx.base} className={LIEN}>
          {T.retour}
        </a>
      )}
    </div>
  );
}
