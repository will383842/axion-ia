// « Ma page » v2 (composant SERVEUR) : intro, reprise du brouillon, messages d'erreur, formulaire.
// Les écrans des autres états (aperçu, relecture, en ligne…) restent ceux de la v1 tant que leurs fiches ne sont
// pas en ligne : `page.tsx` ne rend ce composant que pour les états « formulaire ».

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import type { VuePageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";

import { EspaceCadre } from "../EspaceCadre";

import { FormulaireMaPageV2 } from "./FormulaireMaPageV2";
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

export function MaPageV2({
  dossier,
  jeton,
  vue,
  recherche,
  lienExemple,
  enLigne,
}: {
  dossier: DossierVue;
  jeton: string;
  vue: VuePageEquipeV2;
  recherche: Record<string, string | string[] | undefined>;
  /** Adresse de « Voir un exemple de page » (EXEMPLE-1). */
  lienExemple: string;
  /** État `en_ligne` : l'adresse publique et son QR code (fabriqués par le serveur). */
  enLigne?: QrPage;
}) {
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const erreurs = codesErreur(recherche);
  const brouillonOk = recherche["ok"] === "brouillon";
  const retiree = recherche["ok"] === "retiree";
  if (enLigne) {
    const L = T.enLigne;
    const lien =
      "text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4";
    return (
      <EspaceCadre
        actif="mapage"
        base={base}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        titre={T1.titre}
      >
        <p role="status" className="bg-sage-soft mt-5 rounded-xl p-3 text-[17px] font-semibold">
          {L.titre}
        </p>
        <p className="mt-4 text-[17px] break-all">
          <a href={enLigne.adresse} className={lien}>
            {enLigne.adresse}
          </a>
        </p>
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
        <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">{L.qrLigne}</p>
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
          className="text-terracotta-deep mt-8 inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4"
        >
          {T1.retour}
        </a>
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
      titre={T1.titre}
    >
      <p className="text-fg-soft mt-5 text-[16px] leading-relaxed">{T.intro}</p>
      {vue.brouillon ? (
        <p className="bg-sand mt-4 rounded-xl p-3 text-[16px]">{T.reprise(vue.brouillon.majAt)}</p>
      ) : null}
      {retiree ? (
        <p role="status" className="bg-sage-soft mt-4 rounded-xl p-3 text-[16px] font-semibold">
          {T.retiree}
        </p>
      ) : null}
      {brouillonOk ? (
        <p role="status" className="bg-sage-soft mt-4 rounded-xl p-3 text-[16px] font-semibold">
          {T.brouillonOk}
        </p>
      ) : null}
      {erreurs.length > 0 ? (
        <div role="alert" className="bg-terracotta-soft mt-4 rounded-xl p-3 text-[16px]">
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
      <FormulaireMaPageV2
        id={dossier.id}
        jeton={jeton}
        brouillon={vue.brouillon}
        lienExemple={lienExemple}
      />
      <a
        href={base}
        className="text-terracotta-deep mt-8 inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4"
      >
        {T1.retour}
      </a>
    </EspaceCadre>
  );
}
