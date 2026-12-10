import {
  VERIFIE_LE,
  type Accord,
  type ChoixEtape,
  type LigneParcours,
} from "@/features/apporteurs-reseau/demarrage/etapes";

import { BoutonCopier } from "../../ma-page/BoutonCopier";
import { Icone } from "../icones";
import { TEXTES_DEMARRAGE as T } from "../textes-v10/demarrage";
import { QuestionGoogleBusiness } from "./QuestionGoogleBusiness";

type ActionForm = (formData: FormData) => Promise<void>;

/** Les Server Actions liées à (apporteurId, jeton) : `null` en vue administrateur (lecture seule, aucun formulaire). */
export interface ActionsDemarrage {
  cocher: ActionForm;
  repondreGoogle: ActionForm;
}

const BOUTON =
  "focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl border-2 px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

function Case({ valeur, libelle, actif }: { valeur: string; libelle: string; actif: boolean }) {
  return (
    <button
      type="submit"
      name="choix"
      value={valeur}
      aria-pressed={actif}
      className={`${BOUTON} ${actif ? "bg-mocha text-mocha-fg border-mocha" : "border-border bg-paper text-fg"}`}
    >
      {actif ? <Icone nom="coche" taille={20} /> : null}
      <span className={actif ? "ml-1" : ""}>{libelle}</span>
    </button>
  );
}

/** Une étape repliable (`<details>`) : pourquoi, pas à pas, images, texte à copier, lien officiel, cases. Serveur. */
export function EtapeDemarrage({
  ligne,
  numero,
  base,
  accord,
  kitAllume,
  ouvert,
  googleOui,
  actions,
}: {
  ligne: LigneParcours;
  numero: number;
  base: string;
  accord: Accord;
  kitAllume: boolean;
  ouvert: boolean;
  googleOui: boolean;
  actions: ActionsDemarrage | null;
}) {
  const { def, etat } = ligne;
  const fait = ligne.faite;
  const aQuestion = def.cle === "google_business" && etat === "pas_encore" && !googleOui;
  const texteACopier = def.texteACopier?.texte(accord);

  return (
    <li
      id={`et-${def.cle}`}
      data-etape={def.cle}
      data-etat={etat}
      className={`bg-paper border-border rounded-2xl border ${etat === "pas_pour_moi" ? "opacity-80" : ""}`}
    >
      <details open={ouvert}>
        <summary className="flex min-h-[72px] cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[20px] font-bold ${fait ? "bg-terracotta text-white" : "bg-sand text-mocha"}`}
          >
            {fait ? <Icone nom="coche" taille={22} /> : numero}
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[18px] leading-snug">{def.titre}</b>
            <span className="text-fg-soft block text-[18px] leading-snug">{def.pourquoi}</span>
          </span>
          <span className="text-fg shrink-0 text-[18px] font-bold">{T.etatLigne[etat]}</span>
        </summary>

        <div className="border-border border-t p-4">
          {def.automatique ? (
            <>
              <p className="text-fg-soft text-[18px]">{fait ? T.autoFait : T.autoAFaire}</p>
              {actions ? (
                <a
                  href={`${base}${def.ouvre.chemin}`}
                  className={`${BOUTON} border-terracotta text-terracotta-deep mt-3`}
                >
                  {def.ouvre.libelle}
                </a>
              ) : null}
            </>
          ) : aQuestion ? (
            <QuestionGoogleBusiness
              action={actions?.repondreGoogle ?? null}
              note={def.note ?? ""}
            />
          ) : (
            <>
              <ol className="list-decimal space-y-2 pl-6 text-[18px] leading-relaxed">
                {def.pas.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
              {def.note && def.cle !== "google_business" ? (
                <p className="text-fg-soft mt-3 text-[18px]">{def.note}</p>
              ) : null}
              {def.reseau ? (
                <div className="mt-4">
                  <h3 className="text-[20px] font-bold">{T.imagesTitre}</h3>
                  {kitAllume ? (
                    <>
                      <p className="text-fg-soft mt-1 text-[18px]">{T.imagesPretes}</p>
                      {actions ? (
                        <a
                          href={`${base}${def.ouvre.chemin}`}
                          className={`${BOUTON} border-terracotta text-terracotta-deep mt-2`}
                        >
                          {def.ouvre.libelle}
                        </a>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-fg-soft mt-1 text-[18px]" data-images-eteintes="">
                      {T.imagesEteintes}
                    </p>
                  )}
                </div>
              ) : def.ouvre && actions ? (
                <a
                  href={`${base}${def.ouvre.chemin}`}
                  className={`${BOUTON} border-terracotta text-terracotta-deep mt-3`}
                >
                  {def.ouvre.libelle}
                </a>
              ) : null}
              {texteACopier ? (
                <div className="bg-sand mt-4 rounded-2xl p-4">
                  <span className="text-fg-soft block text-[18px] font-bold">
                    {def.texteACopier?.etiquette}
                  </span>
                  {/* Sans JavaScript, le texte reste sélectionnable à la main. */}
                  <input
                    readOnly
                    aria-label={T.texteSelectionnable}
                    value={texteACopier}
                    className="text-fg border-border mt-2 min-h-[48px] w-full rounded-xl border bg-white px-3 text-[18px]"
                  />
                  <div className="mt-2">
                    <BoutonCopier texte={texteACopier} libelle={T.copier} copie={T.copie} />
                  </div>
                </div>
              ) : null}
              {def.lienOfficiel ? (
                <p className="mt-4">
                  <a
                    href={def.lienOfficiel.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
                  >
                    {def.lienOfficiel.libelle}
                  </a>
                  <span className="text-fg-soft block text-[18px]">{T.verifie(VERIFIE_LE)}</span>
                </p>
              ) : null}
              {actions ? (
                <form action={actions.cocher} className="mt-4">
                  <input type="hidden" name="etape" value={def.cle} />
                  <fieldset>
                    <legend className="text-fg-soft mb-2 text-[18px] font-bold">
                      {T.ouOnEstes}
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {def.choix.includes("fait" satisfies ChoixEtape) ? (
                        <Case valeur="fait" libelle={T.fait} actif={etat === "fait"} />
                      ) : null}
                      <Case valeur="annuler" libelle={T.pasEncore} actif={etat === "pas_encore"} />
                      {def.choix.includes("deja") ? (
                        <Case valeur="deja" libelle={def.libelleDeja} actif={etat === "deja"} />
                      ) : null}
                      {def.choix.includes("pas_pour_moi") ? (
                        <Case
                          valeur="pas_pour_moi"
                          libelle={T.pasPourMoi}
                          actif={etat === "pas_pour_moi"}
                        />
                      ) : null}
                    </div>
                  </fieldset>
                </form>
              ) : null}
            </>
          )}
        </div>
      </details>
    </li>
  );
}
