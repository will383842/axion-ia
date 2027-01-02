// « Ma page » · demandes de contact avec droit d'accès : liste, export, demande d'effacement.
// `/apporteur/dossier/<id>/<jeton>/ma-page/demandes-contact`. Interrupteur `equipe.acces_demandes_contact`
// éteint, lien faux, dossier non signé ou restreint, lien d'exemple ⇒ 404 neutre.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import {
  accesDemandesContactAllume,
  lireAccesDemandesContact,
  type AccesDemandesContact,
} from "@/server/equipe/demandes/acces-collaborateur";

import { VueDemandesContactV10 } from "../../_v10/VueDemandesContactV10";
import { EspaceCadre } from "../../EspaceCadre";
import { demanderEffacementDemandesContactAction } from "./actions";
import { TEXTES_ACCES_DEMANDES as T, libelleDemandeMasquee } from "./textes";
import { reserveAvantSignature } from "../../_v10/dernieres/reserve-avant-signature";
import { pageFermee, pageFermeeParLien } from "../../_v10/dernieres/PageFermee";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Mes demandes de contact — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4";

export default async function DemandesContactPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  const { id, jeton } = await params;
  const { ok, e } = await searchParams;
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) notFound();
  if (!(await accesDemandesContactAllume())) return pageFermeeParLien(id, jeton, "mapage");
  const dossier = await lireDossierOuAccueil(id, jeton);
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return pageFermee(jeton, dossier, "mapage");

  const base = `/apporteur/dossier/${dossier.id}/${encodeURIComponent(jeton)}`;
  let acces: AccesDemandesContact | null = null;
  try {
    acces = await lireAccesDemandesContact(dossier.id);
  } catch {
    acces = null;
  }
  const jour = (iso: string) => jourEnLettres(jourParisDe(new Date(iso)), true);

  if (espaceV10Pour(dossier.id))
    return (
      <EspaceCadre
        actif="mapage"
        base={base}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={T.titre}
        titreDansLaVue
      >
        <VueDemandesContactV10
          id={dossier.id}
          jeton={jeton}
          base={base}
          demandes={acces?.demandes ?? null}
          ok={ok}
          erreur={e}
        />
      </EspaceCadre>
    );

  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
    >
      <p className="mt-4 text-[17px] leading-relaxed">{T.intro}</p>
      {ok === "effacement" ? (
        <p role="status" className="bg-paper border-border mt-4 rounded-2xl border p-4 text-[17px]">
          {T.effacementOk}
        </p>
      ) : null}
      {e === "erreur" || e === "emprunt" || e === "partiel" || e === "confirmer" ? (
        <p role="alert" className="bg-paper border-border mt-4 rounded-2xl border p-4 text-[17px]">
          {e === "emprunt"
            ? T.emprunt
            : e === "partiel"
              ? T.effacementPartiel
              : e === "confirmer"
                ? T.confirmerManque
                : T.erreur}
        </p>
      ) : null}

      {acces === null ? (
        <p className="bg-paper border-border mt-4 rounded-2xl border p-4 text-[17px]">{T.erreur}</p>
      ) : acces.demandes.length === 0 ? (
        <p className="mt-4 text-[17px]">{T.vide}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {acces.demandes.map((d, i) => (
            <li
              key={`${i}-${d.recueLe}`}
              className="bg-paper border-border rounded-2xl border p-4 text-[17px]"
            >
              {d.masquee ? (
                // Avant la prise : un titre, la date et l'heure de Paris, rien d'autre (ni numéro ni ville).
                <p className="font-bold">{libelleDemandeMasquee(new Date(d.recueLe))}</p>
              ) : (
                <p className="font-bold">
                  {T.recueLe} {jour(d.recueLe)}
                </p>
              )}
              {d.avecCoordonnees ? (
                d.masquee ? null : (
                  <ul className="mt-1 space-y-1 [overflow-wrap:anywhere]">
                    {d.entreprise ? <li>{d.entreprise}</li> : null}
                    {d.contact ? <li>{d.contact}</li> : null}
                    {d.telephone ? <li>{d.telephone}</li> : null}
                    {d.email ? <li>{d.email}</li> : null}
                    {d.ville ? <li>{d.ville}</li> : null}
                    {d.message ? <li>{d.message}</li> : null}
                  </ul>
                )
              ) : (
                <p className="mt-1">{T.sansCoordonnees}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-[20px] font-bold">{T.exportTitre}</h2>
      <p className="mt-2 text-[17px] leading-relaxed">{T.exportTexte}</p>
      <a href={`${base}/ma-page/demandes-contact/export`} className={LIEN}>
        {T.exportBouton}
      </a>

      <h2 className="mt-8 text-[20px] font-bold">{T.effacementTitre}</h2>
      <p className="mt-2 text-[17px] leading-relaxed">{T.effacementTexte}</p>
      <form action={demanderEffacementDemandesContactAction} className="mt-4">
        <input type="hidden" name="id" value={dossier.id} />
        <input type="hidden" name="jeton" value={jeton} />
        <label className="flex items-start gap-3 text-[17px]">
          <input type="checkbox" name="confirme" value="oui" required className="mt-1 h-6 w-6" />
          <span>{T.effacementConfirmation}</span>
        </label>
        <button
          type="submit"
          className="bg-terracotta mt-4 min-h-[48px] rounded-xl px-5 text-[17px] font-bold text-white"
        >
          {T.effacementBouton}
        </button>
      </form>
      <a href={`${base}/ma-page`} className={`${LIEN} mt-6`}>
        {T.retour}
      </a>
    </EspaceCadre>
  );
}
