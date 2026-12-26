// « MON COMPTE » V10 (écran E-15 de la maquette) : une page de cartes. Remplace « Mes documents »
// quand `espaceV10Pour` est vrai (aiguillage d'une ligne dans documents/page.tsx). SERVEUR, zéro
// JavaScript client nouveau : le compte bancaire (MonCompteBancaire) et le dépôt de pièce (DepotPiece)
// sont réemployés TELS QUELS. Vue administrateur (`ctx.mode === "console"`) : lecture seule, aucun
// formulaire, aucun lien à jeton.
import { CONSULTATION } from "@/lib/content-disposition";
import { getSignedUrlR2, isR2Configured } from "@/lib/r2-storage";

import { avenantActif } from "@/features/apporteurs-reseau/avenant/depot";
import { cleFicheDeLaPreuve } from "@/features/apporteurs-reseau/avenant/fiche-acceptee";
import {
  NOM_FICHE_4_JOINTE,
  cleContratDeLaLigne,
  nomsDesPieces,
} from "@/features/apporteurs-reseau/avenant/noms-pieces";
import { lireLivret } from "@/features/apporteurs-reseau/documents-prives";
import {
  avenant28Affiche,
  avenantAffiche,
  documentsRemis,
} from "@/features/apporteurs-reseau/documents-remis";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { depotAutorise } from "@/features/apporteurs-reseau/dossier-ferme";
import type { PieceVue } from "@/features/apporteurs-reseau/donnees";
import { AIDE_PIECE, LIBELLE_PIECE, PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles";
import { DUREE_COMPTABLE_ANS } from "@/features/apporteurs-reseau/purge-rgpd-regles";
import { dateFrancaise, libelleMotif } from "@/features/apporteurs-reseau/signature-regles";

import { lireVueEmail } from "../changement-email-lecture";
import { DepotPiece } from "../DepotPiece";
import { MonAdresseEmail } from "../MonAdresseEmail";
import { MonCompteBancaire } from "../MonCompteBancaire";
import { CompteEtat } from "../_vues/CompteEtat";
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { PieceEtat } from "../_vues/PieceEtat";
import { Carte } from "./blocs/Carte";
import { CarteAffichage, CarteCompte, CarteSecurite, LIEN } from "./compte/CartesCompte";
import { lireCompteV10 } from "./compte/lireCompteV10";
import { TEXTES_COMPTE_V10 as T } from "./textes-v10/compte";

const VALIDITE_LIEN_AVENANT_S = 15 * 60;

/** Lien signé (15 min) vers le PDF de l'avenant accepté, émis après la vérification du lien du dossier. */
async function lienPdfAvenant(
  pdfCle: string | null,
  nom = "Avenant-2.8-Axion-IA.com.pdf",
): Promise<string | null> {
  if (!pdfCle || !isR2Configured()) return null;
  try {
    return await getSignedUrlR2(pdfCle, VALIDITE_LIEN_AVENANT_S, {
      fichier: { nom, disposition: CONSULTATION },
    });
  } catch {
    return null;
  }
}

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
  // `avenantActif` : contrat 2.11 allumé, la ligne EN COURS d'abord, sinon le dernier avenant enregistré (jamais
  // la première ligne trouvée). Apparence inchangée : seuls la ligne lue et, pour l'avenant n° 2, son libellé.
  const avenant = await avenantActif(dossierId);
  const accepte = avenant?.statut === "accepte" || avenant?.statut === "enregistre";
  // Avenant n° 2, n° 3 ou n° 4 : titres et nom de fichier propres à la version.
  const quatre = avenant?.versionCible === "2.13";
  const deux = avenant?.versionCible === "2.11" || avenant?.versionCible === "2.12" || quatre;
  const vueAvenant = avenant
    ? (deux ? avenantAffiche : avenant28Affiche)(
        {
          statut: avenant.statut,
          accepteAt: avenant.accepteAt,
          enregistreAt: avenant.enregistreAt,
          versionDepart: avenant.versionDepart,
          versionCible: avenant.versionCible,
          preuve: avenant.preuve,
        },
        {
          espace,
          lienPdf:
            accepte && !enConsole
              ? deux
                ? await lienPdfAvenant(
                    avenant.pdfCle,
                    quatre
                      ? nomsDesPieces("2.13").avenant
                      : `Avenant-${avenant.versionCible}-Axion-IA.com.pdf`,
                  )
                : await lienPdfAvenant(avenant.pdfCle)
              : null,
        },
      )
    : null;
  // Avenant n° 4 accepté : le contrat rempli et la fiche figée dans la preuve (jamais la version courante).
  const jointes = avenant && quatre && accepte && !enConsole ? avenant : null;
  const lienContrat = jointes
    ? await lienPdfAvenant(
        cleContratDeLaLigne(dossierId, jointes),
        nomsDesPieces(jointes.versionCible).contrat,
      )
    : null;
  const lienFiche = jointes
    ? await lienPdfAvenant(cleFicheDeLaPreuve(jointes.preuve), NOM_FICHE_4_JOINTE)
    : null;
  const compte = await lireCompteV10(dossierId);
  const vueEmail = await lireVueEmail(dossierId);
  const documents = documentsRemis({
    espace,
    sousContrat: true,
    contratSigneDisponible: aContratSigne,
    livretDisponible: (await lireLivret()) !== null,
    versionSignee: avenant && accepte ? avenant.versionDepart : null,
  }).filter((d) => d.cle !== "contrat");
  const piecesOffertes = PIECES_VIGILANCE.filter((t) => depotAutorise(statut, t));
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
        phrase={aContratSigne ? T.contrat.signe : T.contrat.absent}
      >
        {aContratSigne ? lien(`${espace}/contrat?dl=1`, T.contrat.telecharger, true) : null}
      </CarteCompte>

      <CarteCompte
        icone="coche"
        titre={T.avenants.titre}
        phrase={
          vueAvenant?.statut === "propose"
            ? T.avenants.propose
            : (vueAvenant?.description ?? T.avenants.aucun)
        }
      >
        {vueAvenant?.statut === "propose" && vueAvenant.href
          ? lien(vueAvenant.href, T.avenants.repondre)
          : null}
        {vueAvenant && vueAvenant.statut !== "propose" && vueAvenant.href && vueAvenant.action
          ? lien(vueAvenant.href, vueAvenant.action, true)
          : null}
        {vueAvenant && vueAvenant.statut !== "propose" ? (
          <>
            <p className="text-fg text-[18px] font-semibold">{vueAvenant.titre}</p>
            {lienContrat ? lien(lienContrat, T.avenants.ouvrirContrat("2.13"), true) : null}
            {lienFiche ? lien(lienFiche, T.avenants.ouvrirFiche, true) : null}
            {vueAvenant.preuve ? (
              <p className="text-fg-soft text-[18px] leading-relaxed">
                {T.documents.avenantSigne} : accepté le {dateFrancaise(vueAvenant.preuve.date)},
                empreinte du texte accepté{" "}
                <span className="font-mono">{vueAvenant.preuve.empreinteTexteRempli}</span>.
              </p>
            ) : null}
            {vueAvenant.contratEnVigueur ? (
              <p className="text-fg-soft text-[18px] leading-relaxed">
                Votre contrat en vigueur est la version {vueAvenant.contratEnVigueur.version}, à
                partir du {dateFrancaise(vueAvenant.contratEnVigueur.date)}.
              </p>
            ) : null}
          </>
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

      <div id="compte" className="scroll-mt-20">
        {compte ? (
          <Carte className="[&>section]:mt-0">
            {enConsole ? (
              <CompteEtat vue={compte} />
            ) : (
              <MonCompteBancaire id={ctx.id} jeton={ctx.jeton} vue={compte} />
            )}
          </Carte>
        ) : (
          <CarteCompte
            icone="compte"
            titre={T.compteBancaire.titre}
            phrase={T.compteBancaire.absent}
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
        {lien(`${espace}/ma-page`, T.photo.action)}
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
        {lien(`${espace}/aide?sujet=autre`, T.donnees.demander)}
        {lien("/fr/politique-confidentialite", T.donnees.politique)}
      </CarteCompte>

      <CarteCompte icone="fiche" titre={T.documents.titre} phrase={T.documents.phrase}>
        <ul className="grid gap-1">
          {documents.map((d) => (
            <li key={d.cle} className="grid gap-1">
              {lien(d.href, d.titre, d.nouvelOnglet)}
              {d.telechargement && !enConsole ? (
                <a href={d.telechargement} download className={LIEN}>
                  ↓ {d.actionTelechargement}
                </a>
              ) : null}
            </li>
          ))}
          {carteVisiteActive() ? <li>{lien(`${espace}/supports`, "Ma carte de visite")}</li> : null}
        </ul>
      </CarteCompte>
    </div>
  );
}
