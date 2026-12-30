// L'espace FERMÉ au style B : contrat terminé, ou fiche retirée du réseau avec de l'argent encore dû.
// SERVEUR (seul le dépôt de pièce est client). Mêmes droits que l'écran actuel (`VueAccueil`, non
// touchée) : contrat terminé = attestation de vigilance, contrat signé, avenants, commissions ; fiche
// retirée = attestations seulement. Affiché seulement quand `espaceV10Pour` est vrai.
import type { ReactNode } from "react";

import { avenantActif } from "@/features/apporteurs-reseau/avenant/depot";
import { depotAutorise } from "@/features/apporteurs-reseau/dossier-ferme";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { AIDE_PIECE, LIBELLE_PIECE, PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { dateFrancaise, libelleMotif } from "@/features/apporteurs-reseau/signature-regles";

import { LienDiscret } from "../_communs/LienDiscret";
import { LiensLegaux } from "../_communs/LiensLegaux";
import { seDeconnecterAction } from "../actions-deconnexion";
import { DepotPiece } from "../DepotPiece";
import type { ContexteEspace } from "../_vues/contexte";
import { TEXTES } from "../textes";
import { Bloc } from "./blocs/Bloc";
import { BlocTete } from "./blocs/BlocTete";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { Chevron } from "./blocs/Chevron";
import { DateCalendrier } from "./blocs/DateCalendrier";
import { Montant } from "./blocs/Montant";
import { Case, Mosaique } from "./blocs/Mosaique";
import { Pastille } from "./blocs/Pastille";
import { Pieces } from "./blocs/dessins";
import { lireAvenantsV10, type AvenantCompte } from "./compte/lireAvenantsV10";
import { Icone } from "./icones";
import { TEXTES_ACCUEIL_V10 } from "./textes-v10/accueil";
import { TEXTES_CADRE } from "./textes-v10/cadre";
import { TEXTES_COMPTE_V10 } from "./textes-v10/compte";
import { TEXTES_FIN_V10 as T } from "./textes-v10/fin";
import { lireFin, type FaitsFin } from "./fin/lireFin";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

const LIEN_SUR_ENCRE =
  "border-mocha-fg inline-flex min-h-[56px] items-center justify-center rounded-full border-2 px-6 text-[19px] font-bold";

const mois = (d: Date) =>
  d.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });

/** Les avenants acceptés (mêmes documents que « Mes documents ») ; une panne n'ajoute rien. */
async function lireAvenants(dossierId: string, espace: string): Promise<readonly AvenantCompte[]> {
  try {
    const actif = await avenantActif(dossierId);
    const lus = await lireAvenantsV10(dossierId, {
      espace,
      enConsole: false,
      versionActive: actif?.versionCible,
    });
    return lus.items;
  } catch (e) {
    signalerErreurReseau("contrat terminé : avenants illisibles", e);
    return [];
  }
}

function Cadre({
  dossier,
  aide,
  children,
}: {
  dossier: DossierVue;
  /** « Besoin d'aide ? » au pied de la page. */
  aide?: string;
  children: ReactNode;
}) {
  const depuis = dossier.signeParSocieteAt ? mois(dossier.signeParSocieteAt) : null;
  return (
    <div
      data-cadre-v10=""
      className="bg-bg text-fg min-h-dvh min-[900px]:grid min-[900px]:grid-cols-[304px_minmax(0,1fr)]"
    >
      <div className="p-3">
        <div className="bg-mocha text-mocha-fg flex flex-wrap items-center gap-x-4 gap-y-2 rounded-3xl p-4 min-[900px]:sticky min-[900px]:top-3 min-[900px]:flex-col min-[900px]:text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG officiel, taille fixe. */}
          <img
            src="/images/axion-ia-logo-vectoriel-couleur.svg"
            alt={TEXTES_CADRE.marque}
            width={1229}
            height={521}
            className="h-auto w-[108px]"
          />
          <p className="text-[18px] font-bold [overflow-wrap:anywhere]">
            {dossier.prenom}
            {depuis ? (
              <span className="text-mocha-fg-muted block font-semibold">depuis {depuis}</span>
            ) : null}
          </p>
        </div>
      </div>
      <main id="contenu" className="mx-auto grid w-full max-w-5xl min-w-0 content-start gap-3 p-3">
        {children}
        <div className="flex flex-wrap items-center gap-x-5 px-1">
          <p className="text-fg-soft text-[18px]">{T.pied}</p>
          {aide ? <LienDiscret href={aide}>{T.aide}</LienDiscret> : null}
        </div>
        <LiensLegaux className="border-border border-t px-1 pt-3" />
      </main>
    </div>
  );
}

function Deconnexion({ id, jeton }: { id: string; jeton: string }) {
  const t = TEXTES_COMPTE_V10.securite;
  return (
    <details data-deconnexion="">
      <summary className="text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        <Icone nom="deconnexion" taille={22} />
        {t.ouvrir}
      </summary>
      <div className="bg-sand mt-2 rounded-xl p-4">
        <p className="text-[18px] font-bold">{t.question}</p>
        <p className="text-fg-soft mt-1 text-[18px]">{t.explication}</p>
        <form action={seDeconnecterAction} className="mt-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <button
            type="submit"
            className="bg-paper border-border text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-xl border px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            {t.confirmer}
          </button>
        </form>
      </div>
    </details>
  );
}

function Depots({
  dossier,
  contexte,
}: {
  dossier: DossierVue;
  contexte: { id: string; jeton: string };
}) {
  // Contrat terminé : seule la vigilance reste admise, comme côté serveur (`depotAutorise`).
  const aDeposer = PIECES_VIGILANCE.filter((t) => depotAutorise(dossier.statut, t));
  return (
    <ul className="grid gap-3">
      {aDeposer.map((t) => {
        const p = dossier.pieces.find((x) => x.type === t) ?? null;
        return (
          <DepotPiece
            key={t}
            corps18
            attenteLisible
            id={contexte.id}
            jeton={contexte.jeton}
            type={t}
            libelle={LIBELLE_PIECE[t]}
            aide={AIDE_PIECE[t]}
            piece={p ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier } : null}
            motifLibelle={p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null}
            avecDate={t === "vigilance"}
          />
        );
      })}
    </ul>
  );
}

function Versement({ faits }: { faits: FaitsFin }) {
  const v = faits.versement;
  return (
    <>
      {faits.resilieLe ? (
        <p className="w-full">
          <Pastille mot={T.termine.depuis(dateFrancaise(faits.resilieLe))} ton="safran" />
        </p>
      ) : null}
      {v?.genre === "montant" ? (
        <>
          <div>
            <p className="text-[18px] font-bold">{T.termine.prochain}</p>
            {v.montant ? (
              <Montant texte={v.montant} unite="HT" taille="geant" />
            ) : (
              <Montant texte={TEXTES_ACCUEIL_V10.versementEnVerification} />
            )}
          </div>
          {v.date ? (
            <DateCalendrier
              entete={T.termine.auPlusTard}
              jour={v.date.toLocaleDateString("fr-FR", {
                day: "numeric",
                timeZone: "Europe/Paris",
              })}
              mois={mois(v.date)}
            />
          ) : (
            <p className="text-[18px] font-bold">{v.quand}</p>
          )}
        </>
      ) : (
        // Sans montant à annoncer, l'écran dit toujours que l'argent reste dû (il ne s'ouvre qu'à ce titre).
        <div className="grid w-full gap-1 text-[18px]">
          <p className="font-bold">{TEXTES.restreintTitre}.</p>
          {v ? <p>{v.phrase}</p> : null}
        </div>
      )}
      {faits.attestation === "recue" ? (
        <p className="w-full text-[18px] font-bold">{T.termine.attestationRecue}</p>
      ) : faits.attestation === "attendue" ? (
        <div className="flex w-full flex-wrap items-center gap-x-5 gap-y-3">
          <p className="text-[18px] font-bold">{T.termine.attestation}</p>
          <BoutonPrincipal href="#depot" variante="safran">
            {T.termine.deposer}
          </BoutonPrincipal>
        </div>
      ) : null}
    </>
  );
}

function Documents({
  dossier,
  base,
  avenants,
}: {
  dossier: DossierVue;
  base: string;
  avenants: readonly AvenantCompte[];
}) {
  return (
    <Bloc id="documents">
      <h2 className="font-extrabold">{T.documents.titre}</h2>
      <ul className="grid gap-3">
        <li className="grid gap-1">
          <p className="text-[18px] font-bold">{T.termine.contrat}</p>
          {dossier.aContratSigne ? (
            <>
              {dossier.signeParSocieteAt ? (
                <p className="text-fg-soft text-[18px]">
                  {T.documents.signe(dateFrancaise(dossier.signeParSocieteAt))}
                </p>
              ) : null}
              <a href={`${base}/contrat?dl=1`} className={LIEN}>
                {TEXTES.restreintContrat}
              </a>
            </>
          ) : (
            <p className="text-fg-soft text-[18px]">{T.documents.aucun}</p>
          )}
        </li>
        {avenants.map(({ id, version, vue, lienContrat }) => (
          <li key={id} data-avenant={version} className="border-border grid gap-1 border-t pt-3">
            <p className="text-[18px] font-bold">{vue.titre}</p>
            {vue.href ? (
              <a href={vue.href} target="_blank" rel="noopener" className={LIEN}>
                {TEXTES_COMPTE_V10.avenants.ouvrir(version)}
              </a>
            ) : (
              <p className="text-fg-soft text-[18px]">{TEXTES_COMPTE_V10.avenants.indisponible}</p>
            )}
            {lienContrat ? (
              <a href={lienContrat} target="_blank" rel="noopener" className={LIEN}>
                {TEXTES_COMPTE_V10.avenants.ouvrirContrat(version)}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </Bloc>
  );
}

/** Contrat terminé et tout versé : les factures, le contrat, l'aide. Aucun dépôt, aucun montant à venir. */
async function VueSoldee({
  dossier,
  contexte,
}: {
  dossier: DossierVue;
  contexte: Extract<ContexteEspace, { mode: "apporteur" }>;
}): Promise<React.JSX.Element> {
  const { base } = contexte;
  const aide = `${base}/aide?sujet=autre`;
  const [vue, avenants] = await Promise.all([
    lireEspaceCommissions({ id: dossier.id, regimeTva: dossier.regimeTva }),
    lireAvenants(dossier.id, base),
  ]);
  return (
    <Cadre dossier={dossier} aide={aide}>
      <div data-v10="contrat-solde" className="grid gap-3">
        <BlocTete fond="encre" titre={T.termine.titre} accent={T.termine.accent} decor={<Pieces />}>
          <p className="w-full text-[18px] leading-relaxed">{T.solde.phrase}</p>
        </BlocTete>
        <Bloc id="factures">
          <h2 className="font-extrabold">{T.solde.factures}</h2>
          <ul className="grid gap-3">
            {vue.pieces.map((p) => (
              <li key={p.numero} className="border-border grid gap-1 border-t pt-3">
                <p className="text-[18px] font-bold [overflow-wrap:anywhere]">
                  {p.genre === "avoir" ? T.solde.avoir(p.numero) : T.solde.facture(p.numero)}
                </p>
                {p.le ? (
                  <p className="text-fg-soft text-[18px]">{T.solde.le(dateFrancaise(p.le))}</p>
                ) : null}
                <a href={`${base}/factures/${encodeURIComponent(p.numero)}?dl=1`} className={LIEN}>
                  {T.solde.telecharger}
                </a>
              </li>
            ))}
          </ul>
        </Bloc>
        <Documents dossier={dossier} base={base} avenants={avenants} />
        <Deconnexion id={contexte.id} jeton={contexte.jeton} />
      </div>
    </Cadre>
  );
}

export async function VueEspaceFermeV10({
  dossier,
  contexte,
}: {
  dossier: DossierVue;
  contexte: Extract<ContexteEspace, { mode: "apporteur" }>;
}): Promise<React.JSX.Element> {
  const base = contexte.base;
  const aide = `${base}/aide?sujet=autre`;

  if (dossier.statut !== "resilie") {
    return (
      <Cadre dossier={dossier}>
        <div data-v10="fiche-retiree" className="grid gap-3">
          <BlocTete fond="encre" titre={T.retiree.titre} accent={T.retiree.accent}>
            <p className="w-full text-[18px] leading-relaxed">{T.retiree.phrase}</p>
            <BoutonPrincipal href="#depot" variante="safran">
              {T.retiree.deposer}
            </BoutonPrincipal>
            <a href={aide} className={LIEN_SUR_ENCRE}>
              {T.retiree.question}
            </a>
          </BlocTete>
          <Bloc id="depot">
            <h2 className="font-extrabold">{T.retiree.deposer}</h2>
            <Depots dossier={dossier} contexte={contexte} />
          </Bloc>
          <Deconnexion id={contexte.id} jeton={contexte.jeton} />
        </div>
      </Cadre>
    );
  }

  if (dossier.solde) return await VueSoldee({ dossier, contexte });

  const [faits, avenants] = await Promise.all([lireFin(dossier), lireAvenants(dossier.id, base)]);
  const aRenvoyer = dossier.pieces.some(
    (p) => p.type === "vigilance" && p.statut === "a_retransmettre",
  );
  return (
    <Cadre dossier={dossier} aide={aide}>
      <div data-v10="contrat-termine" className="grid gap-3">
        <BlocTete fond="encre" titre={T.termine.titre} accent={T.termine.accent} decor={<Pieces />}>
          <Versement faits={faits} />
        </BlocTete>

        <Mosaique>
          {mesCommissionsActive() ? (
            <Case largeur={4}>
              <Bloc fond="peche" href={`${base}/mes-commissions`}>
                <Icone nom="compte" taille={28} />
                <h2 className="font-extrabold">{TEXTES.restreintVoirCommissions}</h2>
              </Bloc>
            </Case>
          ) : null}
          <Case largeur={4}>
            <Bloc fond="pechevif" href="#documents">
              <Icone nom="fiche" taille={28} />
              <h2 className="font-extrabold">{T.termine.contrat}</h2>
            </Bloc>
          </Case>
          <Case largeur={4}>
            <div className="flex flex-col gap-1">
              <Bloc fond="sable" href={aide} className="flex-1">
                <Icone nom="bouee" taille={28} />
                <h2 className="font-extrabold">{T.termine.question}</h2>
              </Bloc>
              <Deconnexion id={contexte.id} jeton={contexte.jeton} />
            </div>
          </Case>
        </Mosaique>

        <Documents dossier={dossier} base={base} avenants={avenants} />

        <Bloc id="depot">
          <details open={faits.attestation === "attendue" || aRenvoyer} className="group">
            <summary className="focus-visible:outline-terracotta flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 py-2 text-[20px] font-extrabold [&::-webkit-details-marker]:hidden">
              {T.attestationBloc.titre}
              <Chevron />
            </summary>
            <p className="text-fg-soft mb-3 text-[18px]">{TEXTES.restreintLigne}</p>
            <Depots dossier={dossier} contexte={contexte} />
          </details>
        </Bloc>
      </div>
    </Cadre>
  );
}
