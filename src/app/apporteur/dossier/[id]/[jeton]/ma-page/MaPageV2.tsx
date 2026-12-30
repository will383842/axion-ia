// « Ma page web » v2 (composant SERVEUR) : intro, reprise du brouillon, messages d'erreur, formulaire.
// États rendus ici : formulaire, refus, et (B2c1) attente, aperçu prêt ou de repli, en relecture. Les autres états
// (en ligne…) restent ceux de la v1 tant que leurs fiches ne sont pas en ligne.

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import type { VuePageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";

import { BandeauPageWeb } from "../_communs/BandeauPageWeb";
import { PAGE_ATTEND_PHOTO } from "../_communs/textes-page-web";
import { LienAvenantPage } from "../_communs/LienAvenantPage";
import { EspaceCadre } from "../EspaceCadre";

import { annulerRefusAction, refuserMaPageAction, validerApercuAction } from "./actions-v2";
import { BoutonCopier } from "./BoutonCopier";
import { BoutonRedemander } from "./BoutonRedemander";
import { PartagerAdresse } from "./PartagerAdresse";
import { EtapesMaPage, etatAffiche } from "./EtapesMaPage";
import { FormulaireMaPageV2 } from "./FormulaireMaPageV2";
import { Picto } from "./Pictos";
import type { QrPage } from "./qr-page";
import { TEXTES_PAGE as T1 } from "./textes";
import { ANCRE_ERREUR_V2, TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

/** Les codes `?e=` reconnus, dans l'ordre reçu, sans doublon. */
export function codesErreur(recherche: Record<string, string | string[] | undefined>): string[] {
  const brut = recherche["e"];
  const texte = Array.isArray(brut) ? brut.join(",") : (brut ?? "");
  const codes: string[] = [];
  for (const c of texte.split(",")) {
    if (Object.hasOwn(T.erreurs, c) && !codes.includes(c)) codes.push(c);
  }
  return codes;
}

const BOUTON_PLEIN =
  "bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid sm:w-auto";
const BOUTON_CONTOUR =
  "border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl border-2 px-6 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid sm:w-auto";
const LIEN_DISCRET_SANS_MARGE =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";
const LIEN_DISCRET =
  "text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";

/**
 * Un geste qui a échoué revient avec `?e=` : chaque écran sans formulaire le dit ici. `erreur` :
 * la phrase propre à l'écran (le code « erreur » est le même pour tous les gestes).
 */
function BlocErreurs({ erreurs, erreur }: { erreurs: readonly string[]; erreur?: string }) {
  if (erreurs.length === 0) return null;
  return (
    <div role="alert" className="bg-terracotta-soft mt-4 rounded-xl p-3 text-[18px]">
      {erreurs.map((c) => (
        <p key={c}>{c === "erreur" && erreur ? erreur : T.erreurs[c]}</p>
      ))}
    </div>
  );
}

function BlocPrecisions({ vue }: { vue: VuePageEquipeV2 }) {
  const p = vue.precisions;
  if (!p) return null;
  return (
    <section className="bg-sand mt-5 rounded-2xl p-4" aria-labelledby="precisions-titre">
      <h2 id="precisions-titre" className="text-[18px] font-bold">
        {T.precisionsTitre}
      </h2>
      <ul className="mt-2 list-disc pl-5 text-[18px] leading-relaxed">
        {p.motifs.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      {p.note ? (
        <p className="mt-2 text-[18px] leading-relaxed">
          {T.precisionsMot}« {p.note} »
        </p>
      ) : null}
      {p.photo ? <p className="mt-2 text-[18px] leading-relaxed">{p.photo}</p> : null}
    </section>
  );
}

export function MaPageV2({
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

  // Refus actif : un écran dédié, réversible. Le brouillon reste en base ; il réapparaît après « Finalement… ».
  if (vue.etat === "refusee") {
    return (
      <EspaceCadre
        actif="mapage"
        base={base}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={T1.titre}
      >
        {avenantPage ? <LienAvenantPage base={base} /> : null}
        <section className="bg-sand mt-5 rounded-2xl p-4" aria-live="polite">
          <p className="text-[18px] font-bold">
            {vue.refusDepuis ? T.refusEtat(vue.refusDepuis) : T.refusEtat(new Date())}
          </p>
        </section>
        <BlocErreurs erreurs={erreurs} erreur={T.erreurChoix} />
        <form action={annulerRefusAction} className="mt-5">
          {champsCaches}
          <button type="submit" className={BOUTON_PLEIN}>
            {T.refusAnnuler}
          </button>
        </form>
        <a
          href={base}
          className="text-terracotta-deep mt-8 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
        >
          {T1.retour}
        </a>
      </EspaceCadre>
    );
  }

  if (enLigne) {
    const L = T.enLigne;
    const lien =
      "text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";
    return (
      <EspaceCadre
        actif="mapage"
        base={base}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={T1.titre}
      >
        {avenantPage ? <LienAvenantPage base={base} /> : null}
        <EtapesMaPage etat="en-ligne" />
        <p role="status" className="bg-sage-soft mt-5 rounded-xl p-3 text-[18px] font-semibold">
          {L.titre}
        </p>
        <BlocErreurs erreurs={erreurs} erreur={T.erreurRetrait} />
        <p className="mt-4 text-[18px] break-all">
          <a
            href={enLigne.adresse}
            target="_blank"
            rel="noreferrer noopener"
            referrerPolicy="no-referrer"
            className={lien}
          >
            {enLigne.adresse}
          </a>
        </p>
        {/* AO-M09 : l'adresse publique seule, à copier ou à partager. */}
        {espaceV10Pour(dossier.id) ? (
          <div className="flex flex-wrap gap-3">
            <BoutonCopier texte={enLigne.adresse} libelle={L.copier} copie={L.copiee} />
            <PartagerAdresse adresse={enLigne.adresse} libelle={L.partager} copie={L.copiee} />
          </div>
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element -- QR en data:, rien à optimiser */}
        <img src={enLigne.svg} alt={L.qrAlt} width="200" height="200" className="mt-4" />
        <div className="mt-2 flex flex-col">
          <a href={enLigne.svg} download="ma-page-axion-ia-qr.svg" className={lien}>
            {L.qrSvg}
          </a>
          <a href={enLigne.png} download="ma-page-axion-ia-qr.png" className={lien}>
            {L.qrPng}
          </a>
        </div>
        <p className="text-fg-soft mt-2 text-[18px] leading-relaxed">{L.qrLigne}</p>
        <div className="mt-4 flex flex-col">
          <a href={`${base}/aide?sujet=page`} className={lien}>
            {L.corriger}
          </a>
          <a href={`${base}/ma-page/retirer`} className={lien}>
            {L.retirer}
          </a>
        </div>
        {/* E9c : lien « Demandes reçues par ma page » vers ${base}/demandes, posé par E9c. */}
        <a
          href={base}
          className="text-terracotta-deep mt-8 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
        >
          {T1.retour}
        </a>
      </EspaceCadre>
    );
  }

  // A3 : le brouillon est VIDÉ à chaque envoi ; s'il existe encore ici, il date d'après la fiche (modifications
  // enregistrées, pas encore envoyées). Jamais perdues, jamais confondues avec l'aperçu affiché.
  const encadreBrouillon = vue.brouillon ? (
    <section
      className="bg-terracotta-soft mt-5 rounded-2xl p-4"
      aria-live="polite"
      data-modifications-en-attente=""
    >
      <p className="text-[18px] leading-relaxed font-bold">{T.modificationsEnAttente}</p>
      <a href={`${base}/ma-page?modifier=1`} className={`${BOUTON_PLEIN} mt-3`}>
        {T.reprendreModifications}
      </a>
    </section>
  ) : null;

  // B2c1 : attente, aperçu prêt ou de repli, en relecture.
  if (
    vue.etat === "preparation" ||
    vue.etat === "apercu_pret" ||
    vue.etat === "apercu_repli" ||
    vue.etat === "en_relecture"
  ) {
    return (
      <EspaceCadre
        actif="accueil"
        base={base}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={T1.titre}
      >
        {avenantPage ? <LienAvenantPage base={base} /> : null}
        <EtapesMaPage etat={etatAffiche(vue.etat, false)} />
        {vue.etat === "preparation" ? (
          <>
            <meta httpEquiv="refresh" content="6" />
            <BlocErreurs erreurs={erreurs} erreur={T.erreurChoix} />
            <section className="bg-sand mt-5 rounded-2xl p-4" aria-live="polite">
              <h2 className="font-serif text-[20px] font-medium">{T.preparationTitre}</h2>
              <p className="mt-1 text-[18px] leading-relaxed">
                {vue.agentsPreparent
                  ? "Nos agents IA préparent votre page web… Vous la retrouverez ici dans quelques instants."
                  : T.preparationTexte}
              </p>
            </section>
            <div className="mt-3 flex flex-col items-start">
              <a href={`${base}/ma-page`} className={LIEN_DISCRET_SANS_MARGE}>
                {T.actualiser}
              </a>
            </div>
          </>
        ) : vue.etat === "en_relecture" ? (
          <section
            className="bg-sage-soft mt-5 rounded-2xl p-4"
            aria-live="polite"
            data-page-envoyee=""
          >
            {encadreBrouillon}
            <BlocErreurs erreurs={erreurs} erreur={T.erreurChoix} />
            <h2 className="text-[20px] font-bold">{T.envoyeeTitre}</h2>
            <p className="mt-1 text-[18px] leading-relaxed">
              {vue.dernierRegard ? T.dernierRegard : T.enRelecture}
            </p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <a href={`${base}/ma-page/apercu`} className={BOUTON_CONTOUR}>
                {T.revoirApercu}
              </a>
            </div>
            <a href={`${base}/ma-page?modifier=1`} className={LIEN_DISCRET}>
              {T.modifier}
            </a>
          </section>
        ) : (
          <>
            <BlocPrecisions vue={vue} />
            {encadreBrouillon}
            <section className="bg-sand mt-5 rounded-2xl p-4" aria-live="polite">
              <p className="text-[18px] leading-relaxed font-bold">
                {vue.etat === "apercu_repli" ? T.apercuRepli : T.apercuPret}
              </p>
            </section>
            <BlocErreurs erreurs={erreurs} />
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <a href={`${base}/ma-page/apercu`} className={BOUTON_CONTOUR}>
                {T.voirApercu}
              </a>
              <form action={validerApercuAction}>
                {champsCaches}
                <button type="submit" className={BOUTON_PLEIN}>
                  {T.envoyer}
                </button>
              </form>
            </div>
            <a href={`${base}/ma-page?modifier=1`} className={LIEN_DISCRET}>
              {T.modifier}
            </a>
            {typeof recherche["amelioration"] === "string" &&
            T.retourRedemande[recherche["amelioration"]] ? (
              <p role="status" className="bg-sand mt-4 rounded-xl p-3 text-[18px]">
                {T.retourRedemande[recherche["amelioration"]]}
              </p>
            ) : null}
            <BoutonRedemander
              id={dossier.id}
              jeton={jeton}
              actif={redemande?.actif ?? false}
              limiteAtteinte={
                redemande?.limiteAtteinte === true || recherche["amelioration"] === "limite"
              }
            />
          </>
        )}
        <div className="mt-8 flex flex-col items-start">
          <a
            href={base}
            className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
          >
            {T1.retour}
          </a>
        </div>
      </EspaceCadre>
    );
  }

  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T1.titre}
    >
      {avenantPage ? <LienAvenantPage base={base} /> : null}
      {vue.slug === null ? <BandeauPageWeb base={base} /> : null}
      <EtapesMaPage etat="a-faire" />
      <p className="text-fg-soft mt-5 text-[18px] leading-relaxed">{T.intro}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-3">
        {(["gratuit", "facultatif", "valider"] as const).map((p, i) => (
          <li
            key={p}
            className="bg-paper border-border flex min-h-[56px] items-center gap-3 rounded-xl border px-3 py-2 text-[18px] font-semibold"
          >
            <Picto nom={p} className="text-terracotta-deep size-7 shrink-0" />
            <span>{T.introPictos[i]}</span>
          </li>
        ))}
      </ul>
      {peutRefuser && !confirmerRefus ? (
        <details className="bg-sage-soft mt-4 rounded-xl p-4">
          <summary className="min-h-[44px] cursor-pointer text-[18px] font-semibold">
            {T.pourquoiPage}
          </summary>
          <p className="mt-2 text-[18px] leading-relaxed">{T.motivationPage}</p>
        </details>
      ) : null}
      {peutRefuser && !confirmerRefus ? (
        <a href={`${base}/ma-page?refus=1`} className={LIEN_DISCRET}>
          {T.refuserLien}
        </a>
      ) : null}
      {confirmerRefus ? (
        <form
          action={refuserMaPageAction}
          className="bg-sand mt-4 rounded-2xl p-4"
          aria-labelledby="refus-confirmation"
        >
          {champsCaches}
          <p id="refus-confirmation" className="text-[18px] leading-relaxed">
            {T.refusConfirmation}
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <button type="submit" className={BOUTON_PLEIN}>
              {T.refusBouton}
            </button>
            <a href={`${base}/ma-page`} className={BOUTON_CONTOUR}>
              {T.refusRevenir}
            </a>
          </div>
        </form>
      ) : null}
      {vue.etat === "photo_a_refaire" && !vue.precisions?.photo ? (
        <section className="bg-sand mt-5 rounded-2xl p-4" aria-live="polite">
          {/* Sans motif ni photo, rien n'est « à refaire » : la page attend une première photo. */}
          {!vue.motifPhoto && !vue.aUnePhoto ? (
            <p className="text-[18px] leading-relaxed font-bold">{PAGE_ATTEND_PHOTO}</p>
          ) : (
            <>
              <p className="text-[18px] leading-relaxed font-bold">{T1.etats.photo_a_refaire}</p>
              <p className="mt-1 text-[18px] leading-relaxed">
                {(vue.motifPhoto ? T1.motifs[vue.motifPhoto] : null) ?? T1.motifs.autre}
              </p>
            </>
          )}
        </section>
      ) : null}
      <BlocPrecisions vue={vue} />
      {vue.etat === "non_retenue" || (vue.etat === "accord_a_renouveler" && vue.nonRetenue) ? (
        <section className="bg-sand mt-5 rounded-2xl p-4" aria-live="polite">
          <p className="text-[18px] leading-relaxed font-bold">
            {T.nonRetenue}
            {vue.nonRetenue
              ? ` ${T.nonRetenueMot}« ${vue.nonRetenue.note.replace(/[.\s]+$/, "")} ».`
              : ""}{" "}
            {T.nonRetenueSuite}
          </p>
        </section>
      ) : null}
      {vue.brouillon ? (
        <p className="bg-sand mt-4 rounded-xl p-3 text-[18px]">{T.reprise(vue.brouillon.majAt)}</p>
      ) : null}
      {retiree || vue.etat === "retiree" ? (
        <p role="status" className="bg-sage-soft mt-4 rounded-xl p-3 text-[18px] font-semibold">
          {T.retiree}
        </p>
      ) : null}
      {brouillonOk ? (
        <p role="status" className="bg-sage-soft mt-4 rounded-xl p-3 text-[18px] font-semibold">
          {T.brouillonOk}
        </p>
      ) : null}
      {erreurs.length > 0 ? (
        <div
          id="erreurs"
          role="alert"
          className="bg-terracotta-soft mt-4 scroll-mt-4 rounded-xl p-3 text-[18px]"
        >
          <p className="font-semibold">{T.manque}</p>
          <ul className="mt-1 list-disc pl-5">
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
        </div>
      ) : null}
      {vue.etat === "accord_a_renouveler" ? (
        <section className="bg-sand mt-4 rounded-2xl p-4" aria-labelledby="accord-a-renouveler">
          <h2 id="accord-a-renouveler" className="font-serif text-[20px] font-medium">
            {T.accordTitre}
          </h2>
          <p className="mt-1 text-[18px] leading-relaxed">{T.accordTexte}</p>
        </section>
      ) : null}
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
      <a
        href={base}
        className="text-terracotta-deep mt-8 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
      >
        {T1.retour}
      </a>
    </EspaceCadre>
  );
}
