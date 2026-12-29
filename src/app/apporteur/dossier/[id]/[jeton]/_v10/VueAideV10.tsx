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
import { ficheServie } from "@/features/apporteurs-reseau/supports/catalogue";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { cheminMiniature } from "@/features/apporteurs-reseau/supports/miniatures";

import { ActionReservee } from "../_vues/ActionReservee";
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { Bloc, type Fond } from "./blocs/Bloc";
import { Chevron } from "./blocs/Chevron";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { BOUTON_SAFRAN, LIEN } from "./compte/CartesCompte";
import { Icone } from "./icones";
import { TEXTES_AIDE_V10 as T } from "./textes-v10/aide";

const CLES_TUTORIELS = ["guide", "fiche-commissions", "charte", "outils"] as const;

/** Les bulles de la maquette : un fond franc par question, dans l'ordre. */
const BULLES: readonly Fond[] = ["pechevif", "jaune", "vertdoux", "sable", "peche"];

function Bulle({ fond, q, children }: { fond: Fond; q: string; children: React.ReactNode }) {
  return (
    <Bloc fond={fond} className="!p-0">
      <details className="group">
        <summary className="focus-visible:outline-terracotta flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
          {q}
          <Chevron />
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
  sousOnglets,
}: {
  /** Les sous-onglets de la rubrique, posés sous le bloc de tête. */
  sousOnglets?: React.ReactNode;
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
  // Les deux fiches « pour moi », seulement si elles sont servies (jamais en console : lien à jeton).
  const vignettes =
    enConsole || !supportsFichesActifs()
      ? []
      : ["aide-memoire", "paiement"].flatMap((cle) => ficheServie(cle) ?? []);
  const sujetChoisi =
    isValidElement<{ sujetInitial?: string }>(formulaire) &&
    formulaire.props.sujetInitial !== undefined;
  const lien = (href: string, texte: string) =>
    enConsole ? (
      <LienInerte texte={texte} />
    ) : (
      <a href={href} className={LIEN}>
        {texte}
      </a>
    );
  const demarrer = calculerEtapes(
    { pageEnLigne: false, carteFaite: false, reseauxFaits: false },
    ctx.base,
    kitReseauxActif(),
  );
  return (
    <div data-v10="aide" className="mt-4 grid gap-4 md:gap-5">
      <Bloc fond="terracotta" className="sb-tete">
        <h1 className="sb-titre-page">
          {T.titre.slice(0, T.titre.indexOf(" ") + 1)}
          <em data-accent="">{T.titre.slice(T.titre.indexOf(" ") + 1)}</em>
        </h1>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[18px] leading-relaxed">{T.intro}</p>
          <Icone nom="bouee" taille={96} className="shrink-0 max-[379px]:hidden" />
        </div>
        {/* Le formulaire reste replié derrière son bouton ; ouvert d'office si le lien nomme un sujet. */}
        <details id="question" className="group scroll-mt-20" open={sujetChoisi || undefined}>
          <summary className="bg-paper text-terracotta-deep focus-visible:outline-mocha inline-flex min-h-[56px] cursor-pointer list-none items-center justify-center gap-3 rounded-full px-6 text-[19px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid max-[479px]:flex [&::-webkit-details-marker]:hidden">
            {T.ecrire}
            <Chevron />
          </summary>
          <div data-fond="blanc" className="mt-3 rounded-2xl p-4">
            <p className="text-[18px] leading-relaxed">{T.poser.phrase}</p>
            {enConsole || !formulaire ? (
              <ActionReservee libelle={T.poser.titre} />
            ) : (
              lisible(formulaire)
            )}
          </div>
        </details>
      </Bloc>

      {sousOnglets ? <div>{sousOnglets}</div> : null}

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
          {vignettes.length ? (
            <ul className="mt-3 flex flex-wrap gap-3" data-vignettes="">
              {vignettes.map((v) => (
                <li key={v.cle} className="w-28">
                  <a
                    href={`${ctx.base}/supports/fiche/${v.cle}/pdf`}
                    target="_blank"
                    rel="noopener"
                    className="focus-visible:outline-mocha-fg block rounded-xl focus-visible:outline-3 focus-visible:outline-solid"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- vignette statique déjà à sa taille. */}
                    <img
                      src={cheminMiniature(v.cle)}
                      alt=""
                      width={224}
                      height={317}
                      loading="lazy"
                      className="h-auto w-full rounded-xl"
                    />
                    <span className="mt-1 block text-[18px] font-bold">{v.titre}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          <ul className="mt-3 flex flex-wrap gap-3">
            {tutoriels.map((d) => (
              <li key={d.cle} className="max-[479px]:w-full">
                {enConsole ? (
                  <LienInerte texte={d.titre} />
                ) : (
                  <a
                    href={d.href}
                    className={BOUTON_SAFRAN}
                    {...(d.nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
                  >
                    <Icone nom="fiche" taille={22} className="shrink-0" />
                    {d.titre}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      </Bloc>

      {/* M-07 : les trois liens de « Pour démarrer » restent ici quand le bloc de l'accueil est replié. */}
      <Bloc fond="sable">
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
      </Bloc>

      {enConsole ? null : (
        <a href={ctx.base} className={LIEN}>
          {T.retour}
        </a>
      )}
    </div>
  );
}
