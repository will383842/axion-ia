// « MON COMPTE » V10 (écran E-15 de la maquette) : une page de cartes. Remplace « Mes documents »
// quand `espaceV10Pour` est vrai (aiguillage d'une ligne dans documents/page.tsx). SERVEUR, zéro
// JavaScript client nouveau : le compte bancaire (MonCompteBancaire) et le dépôt de pièce (DepotPiece)
// sont réemployés TELS QUELS. Vue administrateur (`ctx.mode === "console"`) : lecture seule, aucun
// formulaire, aucun lien à jeton.
import { avenantActif } from "@/features/apporteurs-reseau/avenant/depot";
import { lireLivret } from "@/features/apporteurs-reseau/documents-prives";
import { avenantAffiche, documentsRemis } from "@/features/apporteurs-reseau/documents-remis";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { depotAutorise } from "@/features/apporteurs-reseau/dossier-ferme";
import type { PieceVue } from "@/features/apporteurs-reseau/donnees";
import { AIDE_PIECE, LIBELLE_PIECE, PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles";
import { DUREE_COMPTABLE_ANS } from "@/features/apporteurs-reseau/purge-rgpd-regles";
import {
  dateFrancaise,
  libelleMotif,
  piecesRefuseesApresSignature,
} from "@/features/apporteurs-reseau/signature-regles";
import { accesDemandesContactAllume } from "@/server/equipe/demandes/acces-collaborateur";

import { lireVueEmail } from "../changement-email-lecture";
import { DepotPiece } from "../DepotPiece";
import { MonAdresseEmail } from "../MonAdresseEmail";
import { MonCompteBancaire } from "../MonCompteBancaire";
import { CompteEtat } from "../_vues/CompteEtat";
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { PieceEtat } from "../_vues/PieceEtat";
import { ACCUEIL } from "../_vues/textes-accueil";
import { Carte } from "./blocs/Carte";
import { CarteAffichage, CarteCompte, CarteSecurite, LIEN } from "./compte/CartesCompte";
import { lireAvenantsFacultatifs } from "./compte/lireAvenantsFacultatifs";
import { lireAvenantsV10 } from "./compte/lireAvenantsV10";
import { lireCompteV10 } from "./compte/lireCompteV10";
import { TEXTES_COMPTE_V10 as T } from "./textes-v10/compte";

export interface PropsVueMonCompteV10 {
  readonly ctx: ContexteEspace;
  readonly dossierId: string;
  readonly statut: string;
  readonly aContratSigne: boolean;
  readonly pieces: readonly PieceVue[];
  /** La valeur de `?email=` (non fiable : seul un code connu affiche un texte). */
  readonly codeEmail?: string;
}

export async function VueMonCompteV10({
  ctx,
  dossierId,
  statut,
  aContratSigne,
  pieces,
  codeEmail,
}: PropsVueMonCompteV10): Promise<React.JSX.Element> {
  const enConsole = estConsole(ctx);
  const espace = ctx.base;
  // Deux lectures : l'avenant à accepter (ligne en cours), et TOUS les avenants acceptés.
  const avenant = await avenantActif(dossierId);
  const propose =
    avenant?.statut === "propose" ? avenantAffiche(avenant, { espace, lienPdf: null }) : null;
  const avenants = await lireAvenantsV10(dossierId, {
    espace,
    enConsole,
    versionActive: avenant?.versionCible,
  });
  const facultatifs = await lireAvenantsFacultatifs(dossierId, espace);
  const lu = await lireCompteV10(dossierId);
  const comptePanne = lu === "panne";
  const compte = lu === "panne" ? null : lu;
  // AC-B10 : « Mes demandes de contact », seulement réglage allumé (éteint par défaut).
  const demandesContact = !enConsole && (await accesDemandesContactAllume().catch(() => false));
  const vueEmail = await lireVueEmail(dossierId);
  const documents = documentsRemis({
    espace,
    sousContrat: true,
    contratSigneDisponible: aContratSigne,
    livretDisponible: (await lireLivret()) !== null,
    versionSignee: avenants.versionSignee,
  }).filter((d) => d.cle !== "contrat");
  // Les attestations, plus l'identité ou la RC pro refusée après la signature.
  const piecesOffertes = [
    ...PIECES_VIGILANCE,
    ...(statut === "signe" ? piecesRefuseesApresSignature(pieces) : []),
  ].filter((t) => depotAutorise(statut, t));
  const ribRefuse = pieces.some((p) => p.type === "rib" && p.statut === "a_retransmettre");
  const lien = (href: string, texte: string, nouvelOnglet = false) =>
    enConsole ? (
      <LienInerte texte={texte} />
    ) : (
      <a
        href={href}
        className={LIEN}
        {...(nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
      >
        {texte}
      </a>
    );

  return (
    <div
      data-v10="mon-compte"
      className="mt-4 grid gap-4 md:gap-5 has-[input[data-couper-animations]:checked]:[&_*]:!animate-none has-[input[data-couper-animations]:checked]:[&_*]:!transition-none"
    >
      <p className="text-fg-soft text-[18px] leading-relaxed">{T.intro}</p>
      {enConsole ? <p className="text-fg-soft text-[18px]">{T.lectureSeule}</p> : null}

      <CarteCompte
        icone="fiche"
        titre={T.contrat.titre}
        phrase={
          aContratSigne
            ? [
                T.contrat.signe,
                avenants.versionSignee ? T.contrat.version(avenants.versionSignee) : null,
              ]
                .filter(Boolean)
                .join(" ")
            : T.contrat.absent
        }
      >
        {aContratSigne ? lien(`${espace}/contrat?dl=1`, T.contrat.telecharger, true) : null}
      </CarteCompte>

      <CarteCompte
        icone="coche"
        titre={T.avenants.titre}
        phrase={
          propose
            ? T.avenants.propose
            : avenants.items.length || facultatifs.length
              ? T.avenants.liste
              : T.avenants.aucun
        }
      >
        {propose?.href ? lien(propose.href, T.avenants.repondre) : null}
        {avenants.items.length ? (
          <ul className="grid gap-4">
            {avenants.items.map(({ id, version, vue, lienContrat, lienFiche }) => (
              <li
                key={id}
                data-avenant={version}
                className="border-border grid gap-1 border-t pt-3"
              >
                <h3 className="text-fg text-[18px] font-bold">{vue.titre}</h3>
                <p className="text-fg-soft text-[18px] leading-relaxed">{vue.description}</p>
                {vue.href ? (
                  lien(vue.href, T.avenants.ouvrir(version), true)
                ) : enConsole ? (
                  <LienInerte texte={T.avenants.ouvrir(version)} />
                ) : (
                  <p className="text-fg-soft text-[18px]">{T.avenants.indisponible}</p>
                )}
                {lienContrat ? lien(lienContrat, T.avenants.ouvrirContrat(version), true) : null}
                {lienFiche ? lien(lienFiche, T.avenants.ouvrirFiche, true) : null}
                {vue.preuve ? (
                  <p className="text-fg-soft text-[18px] leading-relaxed [overflow-wrap:anywhere]">
                    {T.documents.avenantSigne} : accepté le {dateFrancaise(vue.preuve.date)},
                    empreinte du texte accepté{" "}
                    <span className="font-mono">{vue.preuve.empreinteTexteRempli}</span>.
                  </p>
                ) : null}
                {vue.contratEnVigueur ? (
                  <p className="text-fg-soft text-[18px] leading-relaxed">
                    Votre contrat en vigueur est la version {vue.contratEnVigueur.version}, à partir
                    du {dateFrancaise(vue.contratEnVigueur.date)}.
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {facultatifs.length ? (
          <ul className="grid gap-4">
            {facultatifs.map((a) => (
              <li
                key={a.cle}
                data-avenant-facultatif={a.cle}
                className="border-border grid gap-1 border-t pt-3"
              >
                <h3 className="text-fg text-[18px] font-bold">{a.titre}</h3>
                <p className="text-fg-soft text-[18px]">{T.avenants.accepteLe(a.accepteLe)}</p>
                {a.href ? lien(a.href, T.avenants.relire) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </CarteCompte>

      <CarteCompte
        icone="fiche"
        titre={T.pieces.titre}
        phrase={piecesOffertes.length ? T.pieces.phrase : T.pieces.aucune}
      >
        {piecesOffertes.length ? (
          <ul className="grid gap-3">
            {piecesOffertes.map((t) => {
              const p = pieces.find((x) => x.type === t) ?? null;
              const piece = p
                ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier }
                : null;
              const motifLibelle = p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null;
              return enConsole ? (
                <PieceEtat
                  key={t}
                  libelle={LIBELLE_PIECE[t]}
                  piece={piece}
                  motifLibelle={motifLibelle}
                />
              ) : (
                <DepotPiece
                  corps18
                  key={t}
                  id={ctx.id}
                  jeton={ctx.jeton}
                  type={t}
                  libelle={LIBELLE_PIECE[t]}
                  aide={AIDE_PIECE[t]}
                  piece={piece}
                  motifLibelle={motifLibelle}
                  avecDate={t === "vigilance"}
                />
              );
            })}
          </ul>
        ) : null}
      </CarteCompte>

      {ribRefuse ? (
        <p className="text-[18px]">
          <a href="#compte" className={LIEN}>
            {ACCUEIL.ribRefuse}
          </a>
        </p>
      ) : null}

      <div id="compte" className="scroll-mt-20">
        {compte ? (
          <Carte className="[&>section]:mt-0">
            {enConsole ? (
              <CompteEtat vue={compte} aConfirmer={T.compteBancaire.aConfirmer} />
            ) : (
              <MonCompteBancaire
                corps18
                id={ctx.id}
                jeton={ctx.jeton}
                vue={compte}
                aConfirmer={T.compteBancaire.aConfirmer}
              />
            )}
          </Carte>
        ) : (
          <CarteCompte
            icone="compte"
            titre={T.compteBancaire.titre}
            phrase={comptePanne ? T.compteBancaire.panne : T.compteBancaire.absent}
          />
        )}
      </div>

      {vueEmail ? (
        <Carte className="[&>section]:mt-0">
          <MonAdresseEmail
            id={ctx.id}
            jeton={enConsole ? null : ctx.jeton}
            vue={vueEmail}
            {...(codeEmail !== undefined ? { code: codeEmail } : {})}
            console={enConsole}
          />
        </Carte>
      ) : null}

      <CarteCompte icone="photo" titre={T.photo.titre} phrase={T.photo.phrase}>
        {lien(`${espace}/photo`, T.photo.action)}
      </CarteCompte>
      <CarteCompte icone="moi" titre={T.page.titre} phrase={T.page.phrase}>
        {lien(`${espace}/ma-page`, T.page.action)}
      </CarteCompte>

      {enConsole ? null : <CarteAffichage />}
      {enConsole ? null : <CarteSecurite id={ctx.id} jeton={ctx.jeton} />}

      <CarteCompte icone="fiche" titre={T.donnees.titre} phrase={T.donnees.phrase}>
        <div data-rgpd="acces" className="grid gap-1">
          <h3 className="text-fg text-[18px] font-bold">{T.donnees.acces.titre}</h3>
          <p className="text-fg-soft text-[18px] leading-relaxed">{T.donnees.acces.texte}</p>
        </div>
        <div data-rgpd="suppression" className="grid gap-1">
          <h3 className="text-fg text-[18px] font-bold">{T.donnees.suppression.titre}</h3>
          <p className="text-fg-soft text-[18px] leading-relaxed">{T.donnees.suppression.texte}</p>
        </div>
        <div data-rgpd="durees" className="grid gap-1">
          <h3 className="text-fg text-[18px] font-bold">{T.donnees.durees.titre}</h3>
          <ul className="text-fg-soft grid gap-1 text-[18px] leading-relaxed">
            <li>{T.donnees.durees.comptable(DUREE_COMPTABLE_ANS)}</li>
            <li>{T.donnees.durees.autres}</li>
          </ul>
        </div>
        {lien(`${espace}/aide?sujet=donnees`, T.donnees.demander)}
        {demandesContact ? lien(`${espace}/ma-page/demandes-contact`, T.donnees.contacts) : null}
        {lien("/fr/politique-confidentialite", T.donnees.politique)}
      </CarteCompte>

      <CarteCompte icone="fiche" titre={T.documents.titre} phrase={T.documents.phrase}>
        <ul className="grid gap-1">
          {documents.map((d) => (
            <li key={d.cle} className="grid gap-1">
              {lien(d.href, d.titre, d.nouvelOnglet)}
              <p className="text-fg-soft text-[18px] leading-relaxed">{d.description}</p>
              {d.telechargement && !enConsole ? (
                <a href={d.telechargement} download className={LIEN}>
                  ↓ {d.actionTelechargement}
                </a>
              ) : null}
            </li>
          ))}
          {carteVisiteActive() ? (
            <li className="grid gap-1">
              {lien(`${espace}/supports`, "Ma carte de visite")}
              <p className="text-fg-soft text-[18px] leading-relaxed">{T.documents.carteVisite}</p>
            </li>
          ) : null}
        </ul>
      </CarteCompte>
    </div>
  );
}
