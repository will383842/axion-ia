// « MON COMPTE » V10 (écran E-15 de la maquette) : une page de cartes. Remplace « Mes documents »
// quand `espaceV10Pour` est vrai (aiguillage d'une ligne dans documents/page.tsx). SERVEUR, zéro
// JavaScript client nouveau : le compte bancaire a son bloc au style B
// (MonCompteBancaireB, mêmes actions que MonCompteBancaire) ; le dépôt de pièce (DepotPiece) est réemployé TEL QUEL. Vue administrateur (`ctx.mode === "console"`) : lecture seule, aucun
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
  libelleMotif,
  piecesRefuseesApresSignature,
} from "@/features/apporteurs-reseau/signature-regles";
import { accesDemandesContactAllume } from "@/server/equipe/demandes/acces-collaborateur";

import { lireVueEmail } from "../changement-email-lecture";
import { DepotPiece } from "../DepotPiece";
import { TEXTE_INFORMATION_CRM } from "../_communs/InformationCrm";
import { MonCompteBancaireB } from "../MonCompteBancaireB";
import { MonAdresseEmail } from "../MonAdresseEmail";
import { CompteEtat } from "../_vues/CompteEtat";
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { PieceEtat } from "../_vues/PieceEtat";
import { ACCUEIL } from "../_vues/textes-accueil";
import { Carte } from "./blocs/Carte";
import { Bloc } from "./blocs/Bloc";
import { Contrat } from "./blocs/dessins";
import { Chevron } from "./blocs/Chevron";
import { EtiquetteEtat } from "./blocs/EtiquetteEtat";
import { TEXTES_VUES_CONSOLE as ETATS } from "../_vues/textes-vues-console";
import {
  BOUTON_CLAIR,
  BOUTON_SAFRAN,
  CarteAffichage,
  CarteCompte,
  CarteSecurite,
  LIEN,
} from "./compte/CartesCompte";
import { Icone } from "./icones";
import { lireAvenantsFacultatifs } from "./compte/lireAvenantsFacultatifs";
import { AttestationB } from "./compte/AttestationB";
import { lireAttestationB } from "./compte/lireAttestationB";
import { lireAvenantsV10 } from "./compte/lireAvenantsV10";
import { lireCompteV10 } from "./compte/lireCompteV10";
import { lireNouveauCompte } from "./compte/lireNouveauCompte";
import { TEXTES_COMPTE_V10 as T } from "./textes-v10/compte";
import { TEXTES_BANQUE_V10 } from "./textes-v10/fin";
import { dateEspace } from "./textes-v10/challenge";

export interface PropsVueMonCompteV10 {
  /** Les sous-onglets de la rubrique, posés sous le bloc de tête. */
  sousOnglets?: React.ReactNode;
  /** La carte du contrat porte le titre de la page (le cadre ne l'écrit pas). */
  titreDansLaVue?: boolean;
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
  titreDansLaVue = false,
  sousOnglets,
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
  // Demande en cours : on redit le nouveau numéro (jamais en console, qui a sa propre lecture).
  const nouveauCompte =
    !enConsole &&
    (compte?.etat === "a-confirmer" || compte?.etat === "confirmee") &&
    compte.demandeId
      ? await lireNouveauCompte(dossierId, compte.demandeId)
      : null;
  // AC-B10 : « Mes demandes de contact », seulement réglage allumé (éteint par défaut).
  const demandesContact = !enConsole && (await accesDemandesContactAllume().catch(() => false));
  const vueEmail = await lireVueEmail(dossierId);
  // Un appel à déposer : jamais dans la vue de l'équipe, qui ne peut rien déposer.
  const attestation = enConsole ? null : await lireAttestationB(dossierId, pieces);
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
  const lien = (href: string, texte: string, nouvelOnglet = false, classe: string = LIEN) =>
    enConsole ? (
      <LienInerte texte={texte} />
    ) : (
      <a
        href={href}
        className={classe}
        {...(nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
      >
        {texte}
      </a>
    );

  const carteAvenants = (
    <CarteCompte
      icone={propose ? "fiche" : "coche"}
      fond={propose ? "terracotta" : "blanc"}
      repli={!propose}
      className={propose ? "" : "min-[900px]:!col-span-3"}
      titre={T.avenants.titre}
      phrase={
        propose
          ? T.avenants.propose
          : avenants.items.length || facultatifs.length
            ? T.avenants.liste
            : T.avenants.aucun
      }
    >
      {propose?.href ? lien(propose.href, T.avenants.repondre, false, BOUTON_CLAIR) : null}
      {avenants.items.length ? (
        <ul className={`grid gap-4 ${propose ? "bg-paper text-fg rounded-xl p-3" : ""}`}>
          {avenants.items.map(({ id, version, vue, lienContrat, lienFiche }) => (
            <li key={id} data-avenant={version} className="border-border grid gap-1 border-t pt-3">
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
                  {T.documents.avenantSigne} : accepté le {dateEspace(vue.preuve.date)}, empreinte
                  du texte accepté{" "}
                  <span className="font-mono">{vue.preuve.empreinteTexteRempli}</span>.
                </p>
              ) : null}
              {vue.contratEnVigueur ? (
                <p className="text-fg-soft text-[18px] leading-relaxed">
                  Votre contrat en vigueur est la version {vue.contratEnVigueur.version}, à partir
                  du {dateEspace(vue.contratEnVigueur.date)}.
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {facultatifs.length ? (
        <ul className={`grid gap-4 ${propose ? "bg-paper text-fg rounded-xl p-3" : ""}`}>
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
  );

  return (
    <div
      data-v10="mon-compte"
      className="mt-4 grid gap-4 min-[900px]:grid-cols-6 min-[900px]:items-start has-[input[data-couper-animations]:checked]:[&_*]:!animate-none has-[input[data-couper-animations]:checked]:[&_*]:!transition-none min-[900px]:[&>*]:col-span-6"
    >
      {enConsole ? <p className="text-fg-soft text-[18px]">{T.lectureSeule}</p> : null}

      <CarteCompte
        id="contrat"
        icone="fiche"
        fond="encre"
        {...(titreDansLaVue
          ? {
              grandTitre: (
                <h1 className="sb-titre-page">
                  {T.titre.slice(0, T.titre.lastIndexOf(" ") + 1)}
                  <em data-accent="">{T.titre.slice(T.titre.lastIndexOf(" ") + 1)}</em>
                </h1>
              ),
            }
          : {})}
        dessin={<Contrat className="w-20 shrink-0 min-[900px]:w-28" />}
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
        {aContratSigne
          ? lien(`${espace}/contrat?dl=1`, T.contrat.telecharger, true, BOUTON_SAFRAN)
          : lien(`${espace}/aide?sujet=contrat`, T.demanderContrat, false, BOUTON_SAFRAN)}
        <p className="text-[18px] leading-relaxed">{T.intro}</p>
      </CarteCompte>

      {sousOnglets ? <div>{sousOnglets}</div> : null}

      {enConsole ? null : (
        <nav aria-label={T.reperes.titre} data-reperes="">
          <ul className="flex flex-wrap gap-2">
            {[
              { href: "#contrat", texte: T.reperes.contrat },
              { href: "#compte", texte: T.reperes.banque },
              { href: "#photo", texte: T.reperes.photo },
              ...(vueEmail ? [{ href: "#mon-email", texte: T.reperes.email }] : []),
            ].map((r) => (
              <li key={r.href}>
                <a
                  href={r.href}
                  className="bg-paper border-border text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] items-center rounded-full border px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-solid"
                >
                  {r.texte}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {propose ? carteAvenants : null}

      <CarteCompte
        icone="fiche"
        titre={T.pieces.titre}
        id="depot"
        // L'attestation demandée a deux colonnes à elle : elle garde toute la largeur.
        className={attestation ? "" : "min-[900px]:!col-span-3"}
        phrase={piecesOffertes.length ? T.pieces.phrase : T.pieces.aucune}
      >
        {attestation && piecesOffertes.includes("vigilance") ? (
          <AttestationB etat={attestation} />
        ) : null}
        {piecesOffertes.length ? (
          <ul className="grid gap-3">
            {piecesOffertes.map((t) => {
              const p = pieces.find((x) => x.type === t) ?? null;
              const piece = p
                ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier }
                : null;
              const motifLibelle = p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null;
              if (enConsole)
                return (
                  <PieceEtat
                    key={t}
                    libelle={LIBELLE_PIECE[t]}
                    piece={piece}
                    motifLibelle={motifLibelle}
                  />
                );
              const demandee =
                piece?.statut === "a_retransmettre" ||
                (piece === null && attestation !== null) ||
                (t === "vigilance" && attestation !== null && attestation.genre !== "recue");
              return (
                <li key={t} className="bg-sand rounded-2xl">
                  <details className="group" open={demandee || undefined}>
                    <summary className="focus-visible:outline-terracotta flex min-h-[56px] cursor-pointer list-none items-center gap-3 rounded-2xl px-3 py-2 focus-visible:outline-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                        <span className="text-[18px] font-bold [overflow-wrap:anywhere]">
                          {LIBELLE_PIECE[t]}
                        </span>
                        <EtiquetteEtat
                          ton={
                            piece === null
                              ? "neutre"
                              : piece.statut === "conforme"
                                ? "fait"
                                : piece.statut === "deposee"
                                  ? "attente"
                                  : "action"
                          }
                          mot={
                            piece === null
                              ? ETATS.pieceAbsente
                              : piece.statut === "conforme"
                                ? ETATS.pieceVerifiee
                                : piece.statut === "deposee"
                                  ? ETATS.pieceDeposee
                                  : T.pieces.aRenvoyer
                          }
                        />
                      </span>
                      <Chevron />
                    </summary>
                    <ul className="p-2">
                      <DepotPiece
                        corps18
                        id={ctx.id}
                        jeton={ctx.jeton}
                        type={t}
                        libelle={LIBELLE_PIECE[t]}
                        aide={AIDE_PIECE[t]}
                        piece={piece}
                        motifLibelle={motifLibelle}
                        avecDate={t === "vigilance"}
                      />
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : null}
      </CarteCompte>

      <div id="compte" className={`scroll-mt-20 ${attestation ? "" : "min-[900px]:!col-span-3"}`}>
        {compte ? (
          enConsole ? (
            <Carte className="[&>section]:mt-0">
              <CompteEtat vue={compte} aConfirmer={T.compteBancaire.aConfirmer} />
            </Carte>
          ) : (
            <MonCompteBancaireB
              textes={TEXTES_BANQUE_V10}
              id={ctx.id}
              jeton={ctx.jeton}
              vue={compte}
              aConfirmer={T.compteBancaire.aConfirmer}
              {...(nouveauCompte ? { nouveau: nouveauCompte } : {})}
            />
          )
        ) : (
          <CarteCompte
            icone="compte"
            titre={T.compteBancaire.titre}
            phrase={comptePanne ? T.compteBancaire.panne : T.compteBancaire.absent}
          />
        )}
      </div>

      {ribRefuse ? (
        <p className="text-[18px]">
          <a href="#compte" className={LIEN}>
            {ACCUEIL.ribRefuse}
          </a>
        </p>
      ) : null}

      <Bloc
        fond="jaune"
        href={enConsole ? undefined : `${espace}/factures`}
        className="text-[19px] font-bold min-[900px]:!col-span-2 min-[900px]:self-stretch"
      >
        <Icone nom="fiche" taille={32} />
        {enConsole ? <LienInerte texte={T.factures} /> : T.factures}
      </Bloc>

      <CarteCompte
        icone="cadenas"
        titre={T.donnees.titre}
        phrase={T.donnees.phrase}
        fond="peche"
        repli
        className="min-[900px]:!col-span-2 min-[900px]:self-stretch"
      >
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
        <div data-rgpd="crm" className="grid gap-1">
          <h3 className="text-fg text-[18px] font-bold">{T.donnees.crm}</h3>
          <p className="text-fg-soft text-[18px] leading-relaxed">{TEXTE_INFORMATION_CRM}</p>
        </div>
        {lien(`${espace}/aide?sujet=donnees`, T.donnees.demander)}
        {demandesContact ? lien(`${espace}/ma-page/demandes-contact`, T.donnees.contacts) : null}
        {enConsole ? (
          <LienInerte texte={T.donnees.politique} />
        ) : (
          // Page publique : aucun `Referer`, sinon l'adresse de l'espace (jeton compris) la suivrait.
          <a
            href="/fr/politique-confidentialite"
            className={LIEN}
            target="_blank"
            rel="noreferrer noopener"
            referrerPolicy="no-referrer"
          >
            {T.donnees.politique}
          </a>
        )}
      </CarteCompte>

      <CarteCompte
        id="photo"
        icone="photo"
        titre={T.photo.titre}
        phrase={T.photo.phrase}
        fond="pechevif"
        className="min-[900px]:!col-span-2 min-[900px]:self-stretch"
      >
        {lien(`${espace}/photo`, T.photo.action, false, `${LIEN} !text-ink`)}
      </CarteCompte>

      {propose ? null : carteAvenants}

      <CarteCompte
        icone="fiche"
        titre={T.documents.titre}
        phrase={T.documents.phrase}
        repli
        className="min-[900px]:!col-span-3"
      >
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

      {vueEmail ? (
        <details
          id="mon-email"
          className="group bg-paper scroll-mt-20 rounded-3xl p-4 min-[900px]:!col-span-3"
          open={vueEmail.enAttente !== null || codeEmail !== undefined || undefined}
        >
          <summary className="focus-visible:outline-terracotta flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 text-[20px] font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
            {T.email}
            <Chevron />
          </summary>
          <div className="[&_#email-titre]:sr-only [&>section]:mt-0">
            <MonAdresseEmail
              id={ctx.id}
              jeton={enConsole ? null : ctx.jeton}
              vue={vueEmail}
              {...(codeEmail !== undefined ? { code: codeEmail } : {})}
              console={enConsole}
            />
          </div>
        </details>
      ) : null}

      <CarteCompte
        icone="moi"
        titre={T.page.titre}
        phrase={T.page.phrase}
        repli
        className="min-[900px]:!col-span-3"
      >
        {lien(`${espace}/ma-page`, T.page.action)}
      </CarteCompte>

      {enConsole ? null : <CarteAffichage />}
      {enConsole ? null : <CarteSecurite id={ctx.id} jeton={ctx.jeton} />}
    </div>
  );
}
