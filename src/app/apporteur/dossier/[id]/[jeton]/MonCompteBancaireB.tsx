"use client";
// use-client: formulaire de demande de changement de compte (fichier RIB, état d'envoi).
// « Mon compte bancaire » au style B, nouvel espace seulement : MÊMES actions, MÊMES textes
// (`textes-compte.ts`) et MÊMES états que `MonCompteBancaire` (espace actuel, non touché). Le dessin
// change : tête avec la carte, formulaire en deux colonnes, les étapes à droite sur ordinateur.
import { useId, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { appelSur } from "@/features/apporteurs-reseau/appel-sur";

import { annulerChangementCompteAction, demanderChangementCompteAction } from "./actions-compte";
import type { VueCompte } from "./MonCompteBancaire";
import { TEXTES_COMPTE as T } from "./textes-compte";

export interface TextesBanqueB {
  readonly examen: string;
  readonly nousEcrire: string;
  readonly etapes: readonly string[];
}

/** Les mêmes classes que le bloc commun du style B (feuille `espace-apporteur.css`). */
function Bloc({ fond, children }: { fond: string; children: ReactNode }) {
  return (
    <section className="sb-bloc" data-fond={fond}>
      {children}
    </section>
  );
}

const champ =
  "border-border-strong bg-paper focus:border-terracotta mt-1 block min-h-[52px] w-full rounded-xl border px-3.5 text-[18px]";
const BOUTON =
  "bg-terracotta hover:bg-terracotta-deep disabled:bg-sand-deep disabled:text-fg-soft inline-flex min-h-[56px] w-full items-center justify-center rounded-full px-6 text-[18px] font-bold text-white md:w-auto md:self-start";

export function MonCompteBancaireB({
  id,
  jeton,
  vue,
  aConfirmer,
  textes: B,
  nouveau,
}: {
  id: string;
  jeton: string;
  vue: VueCompte;
  /** Titre et phrase qui disent quoi confirmer. */
  aConfirmer?: { titre: string; ligne: string };
  /** Les mots propres au style B (`textes-v10`), passés par la vue serveur. */
  textes: TextesBanqueB;
  /** Demande en cours : le nouveau numéro (4 derniers) et l'adresse masquée du message. */
  nouveau?: { readonly ligne: string; readonly message: string | null };
}) {
  const uid = useId();
  const routeur = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, demarrer] = useTransition();
  const modifiable = vue.etat === "refusee" || vue.etat === "normal";
  const enAttente = vue.etat === "a-confirmer" || vue.etat === "confirmee";
  const titre =
    vue.etat === "a-confirmer"
      ? (aConfirmer?.titre ?? T.regardezTitre)
      : vue.etat === "confirmee"
        ? T.enCoursTitre
        : vue.etat === "refusee"
          ? T.refuseTitre
          : vue.etat === "sans-telephone"
            ? T.sansTelTitre
            : modifiable && ouvert
              ? T.formTitre
              : T.titre;
  const annuler = (demandeId: string | null) => (
    <form
      action={(fd) =>
        demarrer(async () => {
          setErreur(null);
          const r = await appelSur(() => annulerChangementCompteAction(fd));
          if (r.ok) routeur.refresh();
          else setErreur(r.message);
        })
      }
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <input type="hidden" name="demandeId" value={demandeId ?? ""} />
      <button type="submit" className={BOUTON} disabled={occupe}>
        {T.annuler}
      </button>
    </form>
  );
  const nousEcrire = (
    <a
      href={`/apporteur/dossier/${id}/${jeton}/aide?sujet=autre`}
      className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
    >
      {B.nousEcrire}
    </a>
  );

  return (
    <section aria-labelledby={`${uid}-t`} className="grid gap-3" data-compte-b={vue.etat}>
      <Bloc fond="vert">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 basis-44">
            <h2 id={`${uid}-t`} className="text-[22px] leading-tight font-extrabold">
              {titre}
            </h2>
            {enAttente || (modifiable && ouvert) ? (
              <p className="mt-2 text-[18px]">{B.examen}</p>
            ) : null}
            {enAttente && nouveau ? (
              <div className="mt-2 text-[18px]" data-nouveau-compte="">
                <p className="font-bold">{nouveau.ligne}</p>
                {nouveau.message ? (
                  <p className="[overflow-wrap:anywhere]">{nouveau.message}</p>
                ) : null}
              </div>
            ) : null}
            {/* Le formulaire ouvert ne montre le compte actuel que par le dessin : dit aussi à l'oreille. */}
            {modifiable && ouvert && vue.fin4 ? (
              <p className="sr-only">{T.compteActuel(vue.fin4)}</p>
            ) : null}
          </div>
          {vue.fin4 ? (
            <div
              aria-hidden="true"
              data-carte-bancaire=""
              className="border-paper text-paper grid h-20 w-32 shrink-0 content-between rounded-2xl border-2 bg-[linear-gradient(135deg,var(--color-terracotta-deep),var(--color-terracotta))] p-3 md:h-28 md:w-48"
            >
              <span className="block h-5 w-7 rounded-md bg-[var(--color-pep-safran)] md:h-7 md:w-10" />
              <span className="text-right text-[18px] font-extrabold tracking-wide whitespace-nowrap md:text-[24px]">
                •••• {vue.fin4}
              </span>
            </div>
          ) : null}
        </div>
        {modifiable && !ouvert ? (
          <>
            {vue.etat === "refusee" ? (
              <p className="text-[18px]">
                {T.refuseRaison} {vue.motif} {T.refuseLigne}
              </p>
            ) : null}
            {vue.fin4 ? <p className="text-[18px]">{T.compteActuel(vue.fin4)}</p> : null}
            <button
              type="button"
              className="text-ink inline-flex min-h-[56px] items-center justify-center self-start rounded-full bg-[var(--color-pep-safran)] px-6 text-[18px] font-bold max-[479px]:self-stretch"
              onClick={() => setOuvert(true)}
            >
              {T.changer}
            </button>
          </>
        ) : null}
      </Bloc>

      {modifiable && ouvert ? (
        <div className="grid items-start gap-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Bloc fond="blanc">
            {vue.etat === "refusee" ? (
              <p className="text-[18px]">
                {T.refuseRaison} {vue.motif} {T.refuseLigne}
              </p>
            ) : null}
            <form
              className="space-y-4"
              // `onSubmit` et non `action` : React viderait l'IBAN et le RIB à chaque issue.
              onSubmit={(ev) => {
                ev.preventDefault();
                const form = ev.currentTarget;
                const fd = new FormData(form);
                demarrer(async () => {
                  setErreur(null);
                  const r = await appelSur(() => demanderChangementCompteAction(fd));
                  if (r.ok) {
                    form.reset();
                    routeur.refresh();
                  } else setErreur(r.message);
                });
              }}
            >
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="jeton" value={jeton} />
              <label className="block text-[18px] font-semibold" htmlFor={`${uid}-iban`}>
                {T.formIban}
                <input
                  id={`${uid}-iban`}
                  name="iban"
                  className={champ}
                  autoComplete="off"
                  inputMode="text"
                  maxLength={60}
                  required
                />
              </label>
              <label className="block text-[18px] font-semibold" htmlFor={`${uid}-rib`}>
                {T.formRib}
                <input
                  id={`${uid}-rib`}
                  name="rib"
                  type="file"
                  accept="application/pdf,image/*,.heic,.heif,.webp"
                  className={`${champ} border-dashed py-3`}
                  required
                />
                <span className="text-fg-soft block text-[18px] font-normal">{T.formRibAide}</span>
              </label>
              <button type="submit" className={BOUTON} disabled={occupe}>
                {T.envoyer}
              </button>
            </form>
          </Bloc>
          <Bloc fond="peche">
            <h2 className="font-extrabold">{T.ceQuiVaSePasser}</h2>
            <ul className="list-disc space-y-2 pl-6 text-[18px]">
              <li>{T.etape1}</li>
              <li>{T.etape2}</li>
              <li>{T.etape3}</li>
            </ul>
          </Bloc>
        </div>
      ) : modifiable ? null : (
        <Bloc fond="blanc">
          {vue.etat === "ferme" ? (
            <>
              {vue.fin4 ? <p className="text-[18px]">{T.compteActuel(vue.fin4)}</p> : null}
              <p className="text-[18px]">{T.ferme}</p>
              {nousEcrire}
            </>
          ) : null}
          {vue.etat === "sans-telephone" ? (
            <>
              <p className="text-[18px]">{T.sansTelLigne}</p>
              {nousEcrire}
            </>
          ) : null}
          {vue.etat === "a-confirmer" ? (
            <>
              <p className="text-[18px]">{aConfirmer?.ligne ?? T.regardezLigne}</p>
              <Etapes etapes={B.etapes} faites={0} />
              {annuler(vue.demandeId)}
            </>
          ) : null}
          {vue.etat === "confirmee" ? (
            <>
              <p className="text-[18px]">
                {T.enCoursLigne(vue.demandee, vue.reponse, vue.fin4 ?? "")}
              </p>
              <Etapes etapes={B.etapes} faites={1} />
              {annuler(vue.demandeId)}
            </>
          ) : null}
        </Bloc>
      )}
      {erreur ? (
        <p role="alert" className="text-danger text-[18px] font-semibold">
          {erreur}
        </p>
      ) : null}
    </section>
  );
}

/** Les trois temps d'une demande ; `faites` : combien sont passés. */
function Etapes({ etapes, faites }: { etapes: readonly string[]; faites: number }) {
  return (
    <ol className="grid gap-2 text-[18px]">
      {etapes.map((etape, i) => (
        <li
          key={etape}
          aria-current={i === faites ? "step" : undefined}
          className={`flex items-center gap-3 ${i === faites ? "font-extrabold" : "text-fg-soft"}`}
        >
          <span
            aria-hidden="true"
            className={`grid size-8 shrink-0 place-items-center rounded-full ${i <= faites ? "bg-terracotta text-white" : "bg-sand"}`}
          >
            {i + 1}
          </span>
          {etape}
        </li>
      ))}
    </ol>
  );
}
