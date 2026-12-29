// « AIDE » V10 (écran E-06 de la maquette) : « Une question ? ». SERVEUR, zéro JavaScript client nouveau :
// le formulaire (FormulaireAide, composant client) est construit par la page et passé en propriété,
// comme pour l'ancienne vue. « Proposer une idée », « Signaler une difficulté » et « Mes demandes »
// viennent avec le lot des retours (E2, E5) : ils ne sont rendus nulle part ici.
import { cloneElement, isValidElement } from "react";

import { documentsRemis } from "@/features/apporteurs-reseau/documents-remis";

import { ActionReservee } from "../_vues/ActionReservee";
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { Bloc, type Fond } from "./blocs/Bloc";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { LIEN, LIEN_SOMBRE } from "./compte/CartesCompte";
import { Icone } from "./icones";
import { TEXTES_AIDE_V10 as T } from "./textes-v10/aide";

const CLES_TUTORIELS = ["guide", "fiche-commissions", "charte", "outils"] as const;

/** Les bulles de la maquette : un fond franc par question, dans l'ordre. */
const BULLES: readonly Fond[] = ["pechevif", "jaune", "vertdoux", "sable", "peche"];

function Bulle({ fond, q, children }: { fond: Fond; q: string; children: React.ReactNode }) {
  return (
    <Bloc fond={fond} className="!p-0">
      <details>
        <summary className="focus-visible:outline-terracotta flex min-h-[56px] cursor-pointer items-center px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-solid">
          {q}
        </summary>
        {children}
      </details>
    </Bloc>
  );
}

/** Le formulaire est partagé avec l'espace actuel : le nouveau dessin lui demande ses textes en 18 px. */
function lisible(formulaire: React.ReactNode): React.ReactNode {
  return isValidElement<{ corps18?: boolean }>(formulaire) && typeof formulaire.type !== "string"
    ? cloneElement(formulaire, { corps18: true })
    : formulaire;
}

export function VueAideV10({
  ctx,
  formulaire,
  reservation,
}: {
  ctx: ContexteEspace;
  /** Le formulaire réel (composant client) construit par la PAGE ; ignoré en vue administrateur. */
  formulaire?: React.ReactNode;
  /** Les lignes « Comment ça se passe » (`textes-comment.ts`), selon le contrat de la personne (C13). */
  reservation?: readonly string[] | undefined;
}): React.JSX.Element {
  const enConsole = estConsole(ctx);
  const tutoriels = documentsRemis({
    espace: ctx.base,
    sousContrat: true,
    contratSigneDisponible: false,
    livretDisponible: false,
  }).filter((d) => (CLES_TUTORIELS as readonly string[]).includes(d.cle));
  const lien = (href: string, texte: string) =>
    enConsole ? (
      <LienInerte texte={texte} />
    ) : (
      <a href={href} className={LIEN}>
        {texte}
      </a>
    );
  return (
    <div data-v10="aide" className="mt-4 grid gap-4 md:gap-5">
      <Bloc fond="terracotta">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[18px] leading-relaxed">{T.intro}</p>
          <Icone nom="bouee" taille={72} className="shrink-0" />
        </div>
        {enConsole || !formulaire ? null : (
          <a
            href="#question"
            className="bg-paper text-terracotta-deep inline-flex min-h-[56px] items-center justify-center self-start rounded-full px-6 text-[19px] font-bold"
          >
            {T.ecrire}
          </a>
        )}
      </Bloc>

      <Bloc fond="blanc" id="question" className="scroll-mt-20">
        <EnTeteSection titre={T.poser.titre} phrase={T.poser.phrase} />
        {enConsole || !formulaire ? (
          <ActionReservee libelle={T.poser.titre} />
        ) : (
          lisible(formulaire)
        )}
      </Bloc>

      <section className="grid gap-2">
        <EnTeteSection titre={T.faq.titre} />
        <div className="grid items-start gap-2 min-[900px]:grid-cols-2">
          {T.questions.map((x, i) => (
            <Bulle key={x.q} fond={BULLES[i % BULLES.length]!} q={x.q}>
              <p className="px-4 pb-4 text-[18px] leading-relaxed [overflow-wrap:anywhere]">
                {x.r}
              </p>
              {"lien" in x ? <p className="px-4 pb-4">{lien(x.lien.href, x.lien.texte)}</p> : null}
            </Bulle>
          ))}
          {reservation?.length ? (
            <Bulle fond="jaune" q={T.reservation}>
              <ul className="grid gap-2 px-4 pb-4 text-[18px] leading-relaxed">
                {reservation.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </Bulle>
          ) : null}
        </div>
      </section>

      <Bloc fond="encre">
        <section id="tutoriels" className="scroll-mt-20">
          <h2 className="font-extrabold">{T.tutoriels.titre}</h2>
          <p className="mt-1 text-[18px] leading-relaxed">{T.tutoriels.phrase}</p>
          <ul className="mt-3 grid gap-1">
            {tutoriels.map((d) => (
              <li key={d.cle}>
                {enConsole ? (
                  <LienInerte texte={d.titre} />
                ) : (
                  <a
                    href={d.href}
                    className={LIEN_SOMBRE}
                    {...(d.nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
                  >
                    {d.titre}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      </Bloc>

      {enConsole ? null : (
        <a href={ctx.base} className={LIEN}>
          {T.retour}
        </a>
      )}
    </div>
  );
}
