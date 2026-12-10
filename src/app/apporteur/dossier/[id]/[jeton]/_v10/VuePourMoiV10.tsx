// « Pour moi » (écran E-18) : le hub de ce qui sert l'apporteur lui-même. Tuiles : Ma page web, Mes réseaux
// (le kit si son interrupteur est allumé, sinon les outils), Me former (fiches « Pour vous seul » et guide),
// puis Mon compte et Aide. Serveur, zéro JavaScript client. La page « Ma page web » n'est PAS réécrite :
// la tuile y mène (même adresse). Publications, médias et avis : leurs interrupteurs n'existent pas encore,
// donc aucune tuile. L'anneau de « Bien démarrer » est absent tant que cet écran n'existe pas.
// Vue administrateur : même rendu, liens de documents sans cible, aucun formulaire.

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { familleDe, fichesAffichables } from "@/features/apporteurs-reseau/supports/catalogue";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";

import { EspaceCadre } from "../EspaceCadre";
import { lienDocument, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { Carte } from "./blocs/Carte";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { PastilleInitiales } from "./blocs/PastilleInitiales";
import { TEXTES_POUR_MOI as T } from "./textes-v10/pour-moi";
import { SOUS_TITRE_MA_PAGE_WEB, type EtatMaPageWeb } from "./pour-moi/lecture-ma-page-web";

const LIEN =
  "border-border text-fg bg-paper focus-visible:outline-terracotta inline-flex min-h-[48px] items-center rounded-xl border px-5 text-[17px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** Un lien d'une tuile : cliquable, ou simple texte en vue administrateur (document sans cible). */
function Lien({ href, children }: { href: string | null; children: React.ReactNode }) {
  return href === null ? (
    <span className="text-fg-soft text-[17px] font-semibold">{children}</span>
  ) : (
    <a href={href} className={LIEN}>
      {children}
    </a>
  );
}

export function VuePourMoiV10({
  dossier,
  contexte,
  etatPage,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  /** L'état de « Ma page web » côté apporteur (lu par la page ; voir `lecture-ma-page-web.ts`). */
  etatPage: EtatMaPageWeb;
}): React.JSX.Element {
  const kit = kitReseauxActif();
  const fiches = fichesAffichables().filter((f) => familleDe(f) === "pour-moi");
  const nom = dossier.prenom;

  return (
    <EspaceCadre
      actif="mapage"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      titre={T.titre}
    >
      <p className="text-fg-soft mt-2 text-[18px] leading-relaxed">{T.phrase}</p>

      <section className="mt-6 flex items-center gap-4" aria-label={nom}>
        <PastilleInitiales
          nom={`${dossier.prenom} ${dossier.nom}`}
          className="size-16 text-[24px]"
        />
        <p className="text-[22px] font-extrabold">{`${dossier.prenom} ${dossier.nom}`.trim()}</p>
      </section>

      <div className="mt-8 grid gap-4 min-[900px]:grid-cols-2">
        <Carte>
          <EnTeteSection titre={T.maPage.titre} phrase={SOUS_TITRE_MA_PAGE_WEB} />
          <p className="mt-3 text-[18px] font-bold" data-etat={etatPage}>
            {T.maPage.etats[etatPage]}
          </p>
          <div className="mt-4">
            <BoutonPrincipal href={lienOnglet(contexte, "/ma-page")}>
              {T.maPage.action}
            </BoutonPrincipal>
          </div>
        </Carte>

        <Carte>
          <EnTeteSection
            titre={kit ? T.reseaux.titre : T.reseaux.titreOutils}
            phrase={kit ? T.reseaux.phraseKit : T.reseaux.phraseOutils}
          />
          <div className="mt-4">
            <Lien href={lienDocument(contexte, kit ? "/supports/kit-reseaux" : "/outils")}>
              {kit ? T.reseaux.actionKit : T.reseaux.actionOutils}
            </Lien>
          </div>
        </Carte>

        <Carte className="min-[900px]:col-span-2">
          <EnTeteSection titre={T.former.titre} phrase={T.former.phrase} />
          <ul className="mt-4 flex flex-col gap-3">
            <li className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[18px] font-bold">
                {T.former.guide} · {T.former.guideFormat}
              </span>
              <Lien href={lienDocument(contexte, "/guide")}>{T.former.ouvrir}</Lien>
            </li>
            {fiches.map((f) => (
              <li key={f.cle} className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[18px] font-bold">{f.titre}</span>
                <Lien href={lienDocument(contexte, `/supports/fiche/${f.cle}/pdf`)}>
                  {T.former.ouvrir}
                </Lien>
              </li>
            ))}
          </ul>
        </Carte>

        <Carte>
          <EnTeteSection titre={T.compte.titre} phrase={T.compte.phrase} />
          <div className="mt-4">
            <Lien href={lienOnglet(contexte, "/documents")}>{T.compte.action}</Lien>
          </div>
        </Carte>

        <Carte>
          <EnTeteSection titre={T.aide.titre} phrase={T.aide.phrase} />
          <div className="mt-4">
            <Lien href={lienOnglet(contexte, "/aide")}>{T.aide.action}</Lien>
          </div>
        </Carte>
      </div>
    </EspaceCadre>
  );
}
