// « Ma page web » au style B (nouvel espace seulement, lot 2-H5d). Mêmes props, mêmes états, mêmes textes, mêmes actions
// et mêmes formulaires que `MaPageV2`, qui reste l'écran de l'espace actuel. Composant SERVEUR.

import type { ReactNode } from "react";

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import type { VuePageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { TEXTES_POUR_DEMARRER } from "@/features/apporteurs-reseau/pour-demarrer/textes";

import { LienAvenantPage } from "../../_communs/LienAvenantPage";
import { EspaceCadre } from "../../EspaceCadre";
import {
  annulerRefusAction,
  refuserMaPageAction,
  validerApercuAction,
} from "../../ma-page/actions-v2";
import { BoutonCopier } from "../../ma-page/BoutonCopier";
import { BoutonRedemander } from "../../ma-page/BoutonRedemander";
import { etatAffiche, type EtatMaPage } from "../../ma-page/EtapesMaPage";
import { FormulaireMaPageV2 } from "../../ma-page/FormulaireMaPageV2";
import { codesErreur } from "../../ma-page/MaPageV2";
import { Picto } from "../../ma-page/Pictos";
import type { QrPage } from "../../ma-page/qr-page";
import { TEXTES_PAGE as T1 } from "../../ma-page/textes";
import { ANCRE_ERREUR_V2, TEXTES_MA_PAGE_V2 as T } from "../../ma-page/textes-v2";
import { Bloc, type Fond } from "../blocs/Bloc";
import { Vitrine } from "../blocs/dessins";
import { Icone, type NomIcone } from "../icones";
import { BOUTON_BRIQUE, BOUTON_CLAIR, BOUTON_CONTOUR, BOUTON_SAFRAN, LIEN } from "./boutons";
import { EtapesV10 } from "./EtapesV10";
import { TEXTES_VUE_PAGE_V10 as V } from "./textes";

/** Titre d'un bloc : le dernier mot en italique de la charte. */
function Titre({ texte, id }: { texte: string; id?: string }) {
  const i = texte.lastIndexOf(" ");
  return (
    <h2 id={id} className="sb-titre-page">
      {i < 0 ? "" : texte.slice(0, i + 1)}
      <em data-accent="">{texte.slice(i + 1)}</em>
    </h2>
  );
}

/** Le bloc sombre de tête : l'état de la page, ses 4 étapes, puis le contenu propre à l'état. */
function Tete({
  etat,
  sansEtapes = false,
  children,
}: {
  etat: EtatMaPage;
  /** Le formulaire compte déjà ses propres étapes : pas un second décompte au-dessus. */
  sansEtapes?: boolean;
  children?: ReactNode;
}) {
  return (
    <Bloc fond="encre" className="sb-tete">
      <h1 className="sb-titre-page">
        {T1.titre.slice(0, T1.titre.lastIndexOf(" ") + 1)}
        <em data-accent="">{T1.titre.slice(T1.titre.lastIndexOf(" ") + 1)}</em>
      </h1>
      <div data-etat-page="">
        <Titre texte={T.etats[etat]} />
      </div>
      {sansEtapes ? null : <EtapesV10 etat={etat} />}
      {children}
    </Bloc>
  );
}

function Annonce({
  fond,
  role,
  children,
}: {
  fond: Fond;
  role?: "status" | "alert";
  children: ReactNode;
}) {
  return (
    <Bloc fond={fond}>
      <div role={role}>{children}</div>
    </Bloc>
  );
}

function Tuile({
  href,
  fond,
  icone,
  texte,
}: {
  href: string;
  fond: Fond;
  icone: NomIcone;
  texte: string;
}) {
  return (
    <Bloc fond={fond} href={href} className="min-h-[96px] justify-between font-extrabold">
      <Icone nom={icone} taille={28} />
      <span>{texte}</span>
    </Bloc>
  );
}

function BlocPrecisions({ vue }: { vue: VuePageEquipeV2 }) {
  const p = vue.precisions;
  if (!p) return null;
  return (
    <Bloc fond="peche">
      <h2 id="precisions-titre">{T.precisionsTitre}</h2>
      <ul className="list-disc pl-5 leading-relaxed">
        {p.motifs.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      {p.note ? (
        <p className="leading-relaxed">
          {T.precisionsMot}« {p.note} »
        </p>
      ) : null}
      {p.photo ? <p className="leading-relaxed">{p.photo}</p> : null}
    </Bloc>
  );
}

const ANCRE_FORMULAIRE = "remplir-ma-page";

const PILE = "mt-5 flex flex-col gap-4";

export function VueMaPageV10({
  avenantPage = false,
  dossier,
  jeton,
  vue,
  recherche,
  lienExemple,
  enLigne,
  redemande,
  choixRedaction = false,
  reprisePhoto = false,
  demandesContact = false,
}: {
  /** Un avenant de la page web attend une réponse. */
  avenantPage?: boolean;
  dossier: DossierVue;
  jeton: string;
  vue: VuePageEquipeV2;
  recherche: Record<string, string | string[] | undefined>;
  /** Adresse de « Voir un exemple de page » (EXEMPLE-1). */
  lienExemple: string;
  /** État `en_ligne` : l'adresse publique et son QR code (fabriqués par le serveur). */
  enLigne?: QrPage;
  /** « Redemander une mise en forme » : interrupteur de la mise en forme allumé, et limite du mois atteinte. */
  redemande?: { actif: boolean; limiteAtteinte: boolean };
  /** Interrupteur `equipe.redaction_choix` : les réponses à cliquer (lot 2b). */
  choixRedaction?: boolean;
  /** La photo déjà déposée dans l'espace est proposée dans le formulaire. */
  reprisePhoto?: boolean;
  /** Vrai seulement si l'accès aux demandes de contact est allumé. */
  demandesContact?: boolean;
}) {
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const erreurs = codesErreur(recherche);
  const brouillonOk = recherche["ok"] === "brouillon";
  const retiree = recherche["ok"] === "retiree";
  const peutRefuser = vue.etat === "aucune" || vue.etat === "brouillon";
  const confirmerRefus = peutRefuser && recherche["refus"] === "1";
  const champsCaches = (
    <>
      <input type="hidden" name="id" value={dossier.id} />
      <input type="hidden" name="jeton" value={jeton} />
    </>
  );
  const commun = {
    base,
    id: dossier.id,
    jeton,
    prenom: dossier.prenom,
    signeLe: dossier.signeParSocieteAt,
    titre: T1.titre,
  };
  const lienAvenant = avenantPage ? (
    <div className="sb-plancher">
      <LienAvenantPage base={base} />
    </div>
  ) : null;
  const retour = (
    <a href={base} className={`${LIEN} self-start`}>
      {T1.retour}
    </a>
  );

  if (vue.etat === "refusee") {
    return (
      <EspaceCadre actif="mapage" {...commun}>
        <div className={PILE}>
          {lienAvenant}
          <Bloc fond="sable" decor={<Vitrine className="sb-decor-vitrine max-sm:hidden" />}>
            <p aria-live="polite" className="max-w-[46ch] font-bold">
              {vue.refusDepuis ? T.refusEtat(vue.refusDepuis) : T.refusEtat(new Date())}
            </p>
            <form action={annulerRefusAction}>
              {champsCaches}
              <button type="submit" className={BOUTON_BRIQUE}>
                {T.refusAnnuler}
              </button>
            </form>
          </Bloc>
          {retour}
        </div>
      </EspaceCadre>
    );
  }

  if (enLigne) {
    const L = T.enLigne;
    return (
      <EspaceCadre actif="mapage" {...commun}>
        <div className={PILE}>
          {lienAvenant}
          <Bloc
            fond="vert"
            decor={<Vitrine className="sb-decor-vitrine max-sm:hidden" />}
            className="sb-tete"
          >
            <p role="status" className="sb-titre-page font-extrabold">
              {L.titre}
            </p>
            <a
              href={enLigne.adresse}
              target="_blank"
              rel="noreferrer noopener"
              referrerPolicy="no-referrer"
              className="inline-flex min-h-[48px] items-center font-bold break-all underline underline-offset-4"
            >
              {enLigne.adresse}
            </a>
            <div className="flex flex-wrap items-start gap-3">
              <a
                href={enLigne.adresse}
                target="_blank"
                rel="noreferrer noopener"
                referrerPolicy="no-referrer"
                className={BOUTON_SAFRAN}
              >
                {T1.voirLaPage}
              </a>
              <div className="[&_button]:bg-paper [&_button]:mt-0 [&_button]:rounded-full">
                <BoutonCopier texte={enLigne.adresse} libelle={V.copier} copie={V.copie} />
              </div>
            </div>
          </Bloc>
          <Bloc fond="peche">
            <h2>{V.monQr}</h2>
            <div className="flex flex-wrap items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- QR en data:, rien à optimiser */}
              <img
                src={enLigne.svg}
                alt={L.qrAlt}
                width="200"
                height="200"
                className="bg-paper rounded-2xl p-2"
              />
              <div className="flex flex-col items-start gap-3">
                <a href={enLigne.svg} download="ma-page-axion-ia-qr.svg" className={BOUTON_BRIQUE}>
                  {L.qrSvg}
                </a>
                <a href={enLigne.png} download="ma-page-axion-ia-qr.png" className={BOUTON_CLAIR}>
                  {L.qrPng}
                </a>
              </div>
            </div>
            <p className="leading-relaxed">{L.qrLigne}</p>
          </Bloc>
          <div className="grid gap-4 sm:grid-cols-2">
            {demandesContact ? (
              <Tuile
                href={`${base}/ma-page/demandes-contact`}
                fond="jaune"
                icone="clients"
                texte={V.demandesContact}
              />
            ) : null}
            <Tuile
              href={`${base}/aide?sujet=page`}
              fond="pechevif"
              icone="aide"
              texte={L.corriger}
            />
          </div>
          <a href={`${base}/ma-page/retirer`} className={`${LIEN} self-start`}>
            {L.retirer}
          </a>
          {retour}
        </div>
      </EspaceCadre>
    );
  }

  const encadreBrouillon = vue.brouillon ? (
    <Bloc fond="peche">
      <div aria-live="polite" data-modifications-en-attente="" className="flex flex-col gap-3">
        <p className="leading-relaxed font-bold">{T.modificationsEnAttente}</p>
        <a href={`${base}/ma-page?modifier=1`} className={`${BOUTON_BRIQUE} self-start`}>
          {T.reprendreModifications}
        </a>
      </div>
    </Bloc>
  ) : null;

  if (
    vue.etat === "preparation" ||
    vue.etat === "apercu_pret" ||
    vue.etat === "apercu_repli" ||
    vue.etat === "en_relecture"
  ) {
    const etat = etatAffiche(vue.etat, false);
    return (
      <EspaceCadre actif="mapage" {...commun} titreDansLaVue>
        <div className={PILE}>
          {lienAvenant}
          {vue.etat === "preparation" ? (
            <>
              <meta httpEquiv="refresh" content="6" />
              <Tete etat={etat}>
                <div aria-live="polite" className="w-full">
                  <h3 className="font-extrabold">{T.preparationTitre}</h3>
                  <p className="leading-relaxed">
                    {vue.agentsPreparent
                      ? "Nos agents IA préparent votre page web… Vous la retrouverez ici dans quelques instants."
                      : T.preparationTexte}
                  </p>
                </div>
                <a href={`${base}/ma-page`} className={BOUTON_SAFRAN}>
                  {T.actualiser}
                </a>
              </Tete>
            </>
          ) : vue.etat === "en_relecture" ? (
            <>
              <Tete etat={etat}>
                <div aria-live="polite" data-page-envoyee="" className="w-full">
                  <h3 className="font-extrabold">{T.envoyeeTitre}</h3>
                  <p className="leading-relaxed">
                    {vue.dernierRegard ? T.dernierRegard : T.enRelecture}
                  </p>
                </div>
                <a href={`${base}/ma-page/apercu`} className={BOUTON_SAFRAN}>
                  {T.revoirApercu}
                </a>
                <a href={`${base}/ma-page?modifier=1`} className={BOUTON_CONTOUR}>
                  {T.modifier}
                </a>
              </Tete>
              {encadreBrouillon}
            </>
          ) : (
            <>
              <Tete etat={etat}>
                <p aria-live="polite" className="w-full leading-relaxed font-bold">
                  {vue.etat === "apercu_repli" ? T.apercuRepli : T.apercuPret}
                </p>
                <a href={`${base}/ma-page/apercu`} className={BOUTON_SAFRAN}>
                  {T.voirApercu}
                </a>
              </Tete>
              <BlocPrecisions vue={vue} />
              {encadreBrouillon}
              {erreurs.length > 0 ? (
                <Annonce fond="peche" role="alert">
                  {erreurs.map((c) => (
                    <p key={c}>{T.erreurs[c]}</p>
                  ))}
                </Annonce>
              ) : null}
              <form action={validerApercuAction}>
                {champsCaches}
                <button type="submit" className={BOUTON_BRIQUE}>
                  {T.envoyer}
                </button>
              </form>
              <a href={`${base}/ma-page?modifier=1`} className={`${LIEN} self-start`}>
                {T.modifier}
              </a>
              {typeof recherche["amelioration"] === "string" &&
              T.retourRedemande[recherche["amelioration"]] ? (
                <Annonce fond="sable" role="status">
                  <p>{T.retourRedemande[recherche["amelioration"]]}</p>
                </Annonce>
              ) : null}
              <div className="sb-plancher">
                <BoutonRedemander
                  id={dossier.id}
                  jeton={jeton}
                  actif={redemande?.actif ?? false}
                  limiteAtteinte={
                    redemande?.limiteAtteinte === true || recherche["amelioration"] === "limite"
                  }
                />
              </div>
            </>
          )}
          {retour}
        </div>
      </EspaceCadre>
    );
  }

  return (
    <EspaceCadre actif="mapage" {...commun} titreDansLaVue>
      <div className={PILE}>
        {lienAvenant}
        <Tete etat="a-faire" sansEtapes>
          <p className="w-full leading-relaxed">{T.intro}</p>
          {/* Le bandeau des autres écrans mène ici : son bouton descend au formulaire, au lieu de recharger la page. */}
          {vue.slug === null ? (
            <a href={`#${ANCRE_FORMULAIRE}`} className={BOUTON_SAFRAN}>
              {TEXTES_POUR_DEMARRER.boutonBandeau}
            </a>
          ) : null}
        </Tete>
        <Bloc fond="peche">
          <ul className="grid gap-2 sm:grid-cols-3">
            {(["gratuit", "facultatif", "valider"] as const).map((p, i) => (
              <li key={p} className="flex min-h-[48px] items-center gap-3 font-bold">
                <Picto nom={p} className="text-terracotta-deep size-7 shrink-0" />
                <span>{T.introPictos[i]}</span>
              </li>
            ))}
          </ul>
        </Bloc>
        {peutRefuser && !confirmerRefus ? (
          <>
            <Bloc fond="blanc">
              <details>
                <summary className="min-h-[44px] cursor-pointer font-extrabold">
                  {T.pourquoiPage}
                </summary>
                <p className="mt-2 leading-relaxed">{T.motivationPage}</p>
              </details>
            </Bloc>
            <a href={`${base}/ma-page?refus=1`} className={`${LIEN} self-start`}>
              {T.refuserLien}
            </a>
          </>
        ) : null}
        {confirmerRefus ? (
          <Bloc fond="sable">
            <form action={refuserMaPageAction} aria-labelledby="refus-confirmation">
              {champsCaches}
              <p id="refus-confirmation" className="leading-relaxed">
                {T.refusConfirmation}
              </p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                <button type="submit" className={BOUTON_BRIQUE}>
                  {T.refusBouton}
                </button>
                <a href={`${base}/ma-page`} className={BOUTON_CLAIR}>
                  {T.refusRevenir}
                </a>
              </div>
            </form>
          </Bloc>
        ) : null}
        <BlocPrecisions vue={vue} />
        {vue.etat === "non_retenue" || (vue.etat === "accord_a_renouveler" && vue.nonRetenue) ? (
          <Bloc fond="peche">
            <p aria-live="polite" className="leading-relaxed font-bold">
              {T.nonRetenue}
              {vue.nonRetenue
                ? ` ${T.nonRetenueMot}« ${vue.nonRetenue.note.replace(/[.\s]+$/, "")} ».`
                : ""}{" "}
              {T.nonRetenueSuite}
            </p>
          </Bloc>
        ) : null}
        {vue.brouillon ? (
          <Annonce fond="sable">
            <p>{T.reprise(vue.brouillon.majAt)}</p>
          </Annonce>
        ) : null}
        {retiree || vue.etat === "retiree" ? (
          <Annonce fond="vertdoux" role="status">
            <p className="font-bold">{T.retiree}</p>
          </Annonce>
        ) : null}
        {brouillonOk ? (
          <Annonce fond="vertdoux" role="status">
            <p className="font-bold">{T.brouillonOk}</p>
          </Annonce>
        ) : null}
        {erreurs.length > 0 ? (
          <div id="erreurs" role="alert" className="scroll-mt-4">
            <Bloc fond="peche">
              <p className="font-bold">{T.manque}</p>
              <ul className="list-disc pl-5">
                {erreurs.map((c) => (
                  <li key={c}>
                    {ANCRE_ERREUR_V2[c] ? (
                      <a href={ANCRE_ERREUR_V2[c]} className="underline underline-offset-2">
                        {T.erreurs[c]}
                      </a>
                    ) : (
                      T.erreurs[c]
                    )}
                  </li>
                ))}
              </ul>
            </Bloc>
          </div>
        ) : null}
        {vue.etat === "accord_a_renouveler" ? (
          <Bloc fond="jaune">
            <h2 id="accord-a-renouveler">{T.accordTitre}</h2>
            <p className="leading-relaxed">{T.accordTexte}</p>
          </Bloc>
        ) : null}
        <div id={ANCRE_FORMULAIRE} className="sb-plancher scroll-mt-20">
          <FormulaireMaPageV2
            id={dossier.id}
            jeton={jeton}
            brouillon={vue.brouillon ?? vue.preRemplissage ?? null}
            lienExemple={lienExemple}
            reprisePhoto={reprisePhoto && !erreurs.includes("photo_espace")}
            erreurs={erreurs}
            choixRedaction={choixRedaction}
            modeModifier={recherche["modifier"] === "1"}
          />
        </div>
        {retour}
      </div>
    </EspaceCadre>
  );
}
