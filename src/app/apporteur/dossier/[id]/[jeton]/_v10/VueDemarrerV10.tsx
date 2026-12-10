// « Bien démarrer » (écran E-19, lot DS-16) : l'anneau, les 9 étapes repliables, « Déclarer ma première
// entreprise » à part, le cachet « Votre espace est prêt » et « Ranger le parcours ». Serveur, zéro JavaScript
// client nouveau. Les cases sont des boutons de formulaire liés aux Server Actions (apporteurId, jeton).
// Vue administrateur : lecture seule, aucun formulaire.

import type { LectureDemarrage } from "@/features/apporteurs-reseau/demarrage/lecture";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import { EspaceCadre } from "../EspaceCadre";
import { lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { Carte } from "./blocs/Carte";
import { EtatErreur } from "./blocs/EtatErreur";
import { Anneau } from "./demarrage/Anneau";
import { EtapeDemarrage, type ActionsDemarrage } from "./demarrage/EtapeDemarrage";
import { TEXTES_DEMARRAGE as T } from "./textes-v10/demarrage";

type ActionRangement = (() => Promise<void>) | null;

export function VueDemarrerV10({
  dossier,
  lecture,
  contexte,
  ouvrir,
  googleOui,
  kitAllume,
  maintenant,
  actions,
  ranger,
  rouvrir,
}: {
  dossier: DossierVue;
  /** `null` : la lecture a échoué (état d'erreur, rien n'est perdu). */
  lecture: LectureDemarrage | null;
  contexte: ContexteEspace;
  /** L'étape à déplier (retour d'une case cochée). */
  ouvrir: string | null;
  googleOui: boolean;
  kitAllume: boolean;
  maintenant: Date;
  actions: ActionsDemarrage | null;
  ranger: ActionRangement;
  rouvrir: ActionRangement;
}): React.JSX.Element {
  const base = contexte.base;
  const parcours = lecture?.parcours ?? null;
  const date = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(maintenant);

  return (
    <EspaceCadre
      actif="accueil"
      base={base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      titre={T.titre}
    >
      <div className="mt-4 space-y-6" data-demarrage="">
        <p className="text-fg-soft text-[18px] leading-relaxed">{T.intro}</p>

        {lecture === null || parcours === null ? (
          <div data-etat-vue="erreur">
            <EtatErreur href={lienOnglet(contexte, "/demarrer")} />
            <p className="text-fg-soft mt-3 text-[18px]">{T.erreurPerte}</p>
          </div>
        ) : (
          <>
            {parcours.range ? (
              <Carte className="flex flex-wrap items-center gap-4">
                <Anneau faites={parcours.faites} total={parcours.total} taille={56} />
                <div className="min-w-0 flex-1" data-etat-vue="range">
                  <h2 className="text-[22px] font-extrabold">{T.termineTitre}</h2>
                  <p className="text-fg-soft text-[18px]">
                    {T.etapesSur(parcours.faites, parcours.total)}
                  </p>
                </div>
                {rouvrir ? (
                  <form action={rouvrir}>
                    <button
                      type="submit"
                      className="border-terracotta text-terracotta-deep focus-visible:outline-terracotta min-h-[48px] cursor-pointer rounded-xl border-2 px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
                    >
                      {T.rouvrir}
                    </button>
                  </form>
                ) : null}
              </Carte>
            ) : parcours.toutFait ? (
              <Carte className="text-center">
                <div data-etat-vue="complet">
                  <h2 className="font-serif text-[32px] leading-tight font-medium">
                    {T.cachetTitre}
                  </h2>
                  <p className="text-fg-soft mt-1 text-[18px]">{date}</p>
                  <p className="mt-2 text-[18px] leading-relaxed">{T.cachetPhrase}</p>
                  {ranger ? (
                    <form action={ranger} className="mt-4">
                      <button
                        type="submit"
                        className="bg-terracotta focus-visible:outline-terracotta min-h-[56px] cursor-pointer rounded-xl px-6 text-[18px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
                      >
                        {T.ranger}
                      </button>
                    </form>
                  ) : null}
                </div>
              </Carte>
            ) : (
              <Carte className="flex flex-wrap items-center gap-5">
                <Anneau faites={parcours.faites} total={parcours.total} />
                <div className="min-w-0 flex-1" data-etat-vue="parcours">
                  <h2 className="text-[26px] font-extrabold">
                    {T.etapesSur(parcours.faites, parcours.total)}
                  </h2>
                  {parcours.prochaine ? (
                    <p className="mt-1 text-[18px]">
                      {T.prochaine} <b>{parcours.prochaine.titre}</b>
                    </p>
                  ) : null}
                </div>
              </Carte>
            )}

            <ol className="space-y-3" data-etapes="">
              {parcours.lignes.map((l, i) => (
                <EtapeDemarrage
                  key={l.def.cle}
                  ligne={l}
                  numero={i + 1}
                  base={base}
                  accord={lecture.accord}
                  kitAllume={kitAllume}
                  ouvert={
                    ouvrir === l.def.cle ||
                    (ouvrir === null && l.def.cle === parcours.prochaine?.cle)
                  }
                  googleOui={googleOui}
                  actions={actions}
                />
              ))}
            </ol>

            <Carte>
              <div data-premiere-entreprise={lecture.premiereEntrepriseFaite ? "faite" : "a-faire"}>
                <h2 className="text-[22px] font-extrabold">{T.premiereTitre}</h2>
                <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">
                  {lecture.premiereEntrepriseFaite ? T.premiereFaite : T.premierePhrase}
                </p>
                {actions && !lecture.premiereEntrepriseFaite ? (
                  <BoutonPrincipal href={`${base}/entreprises#declarer`} className="mt-3">
                    {T.premiereBouton}
                  </BoutonPrincipal>
                ) : null}
              </div>
            </Carte>
          </>
        )}
        {actions === null ? <p className="text-fg-soft text-[18px]">{T.consoleLecture}</p> : null}
      </div>
    </EspaceCadre>
  );
}
