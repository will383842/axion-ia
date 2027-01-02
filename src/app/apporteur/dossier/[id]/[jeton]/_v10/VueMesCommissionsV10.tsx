// « Mes commissions » (E-05) du nouveau design, et « Pourquoi ce montant ? ». Composant SERVEUR, sans
// lecture ni écriture : la vue arrive DÉJÀ assemblée par `espace-commissions-assemblage` (non modifié),
// comme pour l'ancienne page. Aucun montant ni aucune règle n'est recalculé ici : chaque chiffre est
// recopié de la vue. Interrupteur éteint, cette vue n'est jamais appelée (une ligne dans la page).
//
// Mode console : lecture seule, aucun jeton, les PDF deviennent du texte non cliquable.

import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import type { PieceVue } from "@/features/apporteurs-reseau/donnees";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { Coquille } from "../Coquille";
import { estConsole, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { PiecesDuResilie, RetourAccueil } from "./commissions/PiecesDuResilie";
import { CadreV10 } from "./CadreV10";
import type { Fond } from "./blocs/Bloc";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { DateCalendrier } from "./blocs/DateCalendrier";
import { Montant } from "./blocs/Montant";
import { Cible, Pieces, Vitrine } from "./blocs/dessins";
import { EtatVide } from "./blocs/EtatVide";
import { ChiffreProchainVersement } from "./commissions/ChiffreProchainVersement";
import type { ChallengesDesCommissions } from "./commissions/lecture-challenges";
import {
  LigneCommission,
  sansVersement,
  texteDeLaLigne,
  texteDeLEntreprise,
} from "./commissions/LigneCommission";
import { piecesADeposer } from "./commissions/pieces-attendues";
import {
  argentEnAttente,
  commissionLue,
  feuilleDuVersement,
  prochainVersement,
  sansDatesSiGel,
  virementsParEcheance,
} from "./commissions/prochain-versement";
import { Repli, Signe } from "./commissions/Repli";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import { TEXTES_ACCUEIL_V10 as ACC } from "./textes-v10/accueil";
import {
  dateLongue,
  TEXTES_ANCIENS as A,
  commentSelonContrat,
  TEXTES_VERSEMENT_AU_DIX as D,
  TEXTES_COMMISSIONS_V10 as T,
  TEXTES_PART_PARRAINAGE_V10 as P,
  TEXTES_SANS_DATE as S,
  euros,
} from "./textes-v10/commissions";
import { TEXTES_VERSEMENTS_V10 as V } from "./textes-v10/versements";

// La page ne prend rien d'autre dans `_v10` que cette vue : la lecture du lot 5-E8 passe par elle.
export { lireChallengesDesCommissions } from "./commissions/lecture-challenges";

type Ligne = {
  c: EspaceCommissionsVue["horsEntreprise"][number];
  /** Unique dans toute la page : la clé d'une commission ne l'est que dans son entreprise. */
  cle: string;
  entreprise: EspaceCommissionsVue["entreprises"][number] | null;
};

const LIGNES_MONTREES = 20;

export function VueMesCommissionsV10({
  dossier,
  contexte,
  vue: vueLue,
  releves,
  sousContrat,
  challenges = null,
  accord,
  contrat2_13 = false,
}: {
  /** La personne relève du contrat 2.13 : sa phrase sur les primes. Absent : le texte actuel. */
  contrat2_13?: boolean;
  /** Carte « faites la facture de ma prime », en tête ; absente : la page d'avant. */
  accord?: React.ReactNode;
  /** `pieces` : absent, les deux pièces du versement sont demandées. */
  dossier: {
    id: string;
    prenom: string;
    signeParSocieteAt?: Date | null;
    pieces?: readonly Pick<PieceVue, "type" | "statut" | "expireAt">[];
  };
  contexte: ContexteEspace;
  vue: EspaceCommissionsVue;
  releves: readonly ReleveDeLEspace[];
  /** Branche signée hors mode restreint : le cadre complet. Un résilié garde la coquille simple. */
  sousContrat: boolean;
  /** Lot 5-E8. `null` (réglages éteints) : la page d'avant, au caractère près. */
  challenges?: ChallengesDesCommissions | null;
}): React.JSX.Element {
  const maintenant = new Date();
  // Virements gelés : aucune date ni virement annoncé, les commissions restent affichées.
  const gele = argentEnAttente(vueLue) ? vueLue.virementsGeles : undefined;
  const illisible = !!vueLue.gelIllisible && argentEnAttente(vueLue);
  const vue = sansDatesSiGel(vueLue);
  // Hors entreprise, tout ce qui n'est pas une prime est une part de parrainage. Seul le titre change.
  const nommerLaPart = challengesPaliersActifs();
  const horsEntreprise = vue.horsEntreprise.map((c) =>
    nommerLaPart && !c.prime ? { ...c, nature: P.nature } : c,
  );
  const partMontree = nommerLaPart && vue.horsEntreprise.some((c) => !c.prime);
  const lignes: Ligne[] = [
    ...vue.entreprises.flatMap((e) =>
      e.commissions.map((c) => ({ c, cle: `${e.cle}-${c.cle}`, entreprise: e })),
    ),
    // Une ligne de prime n'existe que validée : de l'argent réel, toujours montré.
    ...horsEntreprise.map((c) => ({ c, cle: c.cle, entreprise: null })),
  ].filter((l) => texteDeLaLigne(l.c) !== null);
  // Une ligne déjà déduite est réglée : elle rejoint « Versé », pas « À venir » avec « En cours ».
  const reglee = (l: Ligne) =>
    l.c.etat === "versee" || (l.c.etat === "reprise_deduite" && l.c.verseeLe !== null);
  const versees = lignes.filter(reglee);
  const closes = lignes.filter((l) => sansVersement(l.c));
  const aVenir = lignes.filter((l) => !reglee(l) && !sansVersement(l.c));
  const sansCommission = vue.entreprises.filter((e) => e.commissions.length === 0);
  // Même ordre que l'accueil : le « prochain versement » est le même sur les deux écrans.
  const virements = virementsParEcheance(vue);
  // Versement mensuel : un seul grand montant (le même que l'accueil), puis ce qu'il contient.
  const total = vue.versementMensuel?.prochain ? prochainVersement(vue, maintenant) : null;
  const dedans = total ? virements.filter((v) => v.duProchain) : [];
  const apres = total ? virements.filter((v) => !v.duProchain) : [];
  const attendPiece = [
    ...vue.entreprises.flatMap((e) => e.commissions),
    ...vue.horsEntreprise,
  ].some((c) => c.piecesAttendues || c.etat === "en_attente_pieces");
  const aDeposer = piecesADeposer(dossier.pieces);
  // « Mes documents » est fermée à un contrat terminé : son dépôt est sur l'accueil de l'espace fermé.
  const hrefDepot = `${lienOnglet(contexte, sousContrat || estConsole(contexte) ? "/documents" : "")}#depot`;
  const rien = vueLue.virements.length === 0 && lignes.length === 0;
  const cartes = (xs: Ligne[]) => (
    <ul className="mt-3 grid gap-3">
      {xs.map((l) => (
        <LigneCommission
          key={l.cle}
          c={l.c}
          entreprise={l.entreprise}
          contexte={contexte}
          hrefDepot={hrefDepot}
          facade={habille}
          auDix={!!vue.versementMensuel?.auDix}
          piecesRecues={aDeposer.length === 0}
          origine={challenges?.origines.get(commissionLue(l.c))}
          prime={challenges ? (challenges.primes.get(commissionLue(l.c)) ?? null) : undefined}
        />
      ))}
    </ul>
  );
  // Le style B habille la page entière ; un résilié garde la coquille simple, sans blocs colorés.
  const habille = sousContrat || estConsole(contexte);
  // La tête de page porte le seul grand montant : le total du mois, sinon le premier virement.
  const premier = virements[0];
  const tete = !habille
    ? null
    : gele
      ? { phrase: V.gel[gele] }
      : illisible
        ? { phrase: V.versementIndisponible }
        : total
          ? { htCents: total.htCents, quand: total.quand }
          : premier
            ? {
                htCents: premier.montants?.htCents ?? null,
                quand: prochainVersement(vue, maintenant)!.quand,
              }
            : null;
  const feuille = tete && "quand" in tete ? feuilleDuVersement(vue, maintenant) : null;
  const carteVirement = (v: (typeof virements)[number]) => (
    <ChiffreProchainVersement
      auDix={!!vue.versementMensuel?.auDix}
      key={v.numero}
      v={v}
      contexte={contexte}
      titre={null}
      detailReplie={habille}
    />
  );
  const section = (id: string, titre: string, fond: Fond, enfants: React.ReactNode) =>
    habille ? (
      <section className="mt-4" aria-labelledby={id}>
        <div className="sb-bloc" data-fond={fond}>
          {id === "verse" ? (
            <div data-fond="vert" className="sb-bloc flex-row! items-center gap-4!">
              <Cible />
              <h2 id={id} className="font-extrabold">
                {titre}
              </h2>
            </div>
          ) : (
            <h2 id={id} className="font-extrabold">
              {titre}
            </h2>
          )}
          {enfants}
        </div>
      </section>
    ) : (
      <section className="mt-8" aria-labelledby={id}>
        <h2 id={id} className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]">
          {titre}
        </h2>
        {enfants}
      </section>
    );
  // Les 20 plus récentes à l'écran, les plus anciennes repliées : sinon une page sans fin au téléphone.
  const liste = (xs: Ligne[], titre: string) => {
    if (xs.length <= LIGNES_MONTREES) return cartes(xs);
    const quand = (l: Ligne) =>
      (l.c.verseeLe ?? l.c.factureLe ?? l.entreprise?.presenteeLe)?.getTime() ?? 0;
    // Jamais repliées : une facture bientôt versée, un montant à déduire, une prime qui attend sa facture.
    const aVoir = (l: Ligne) =>
      l.c.etat === "facturee" ||
      l.c.etat === "reprise_a_deduire" ||
      l.c.etat === "facture_a_envoyer" ||
      l.c.etat === "facture_a_controler";
    const tri = [...xs].sort((a, b) => Number(aVoir(b)) - Number(aVoir(a)) || quand(b) - quand(a));
    const recentes = new Set(tri.filter((l, i) => i < LIGNES_MONTREES || aVoir(l)));
    if (recentes.size === xs.length) return cartes(xs);
    return (
      <>
        {cartes(xs.filter((l) => recentes.has(l)))}
        <details className="mt-3">
          <summary className="focus-visible:outline-terracotta text-terracotta-deep bg-paper flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
            <span>
              {titre} ({xs.length - recentes.size})
            </span>
            <Signe />
          </summary>
          {cartes(xs.filter((l) => !recentes.has(l)))}
        </details>
      </>
    );
  };

  // Résilié (coquille simple) : ni menu ni page « Factures » (fermée aux résiliés). Cet écran porte donc
  // ses pièces, ses relevés, la grille et le retour à l'accueil, comme l'espace actuel.
  const resilie = !sousContrat && !estConsole(contexte);

  // Le bloc d'argent porte le titre de la page et passe avant les onglets, comme sur la maquette.
  const titreEnTete = Boolean(habille && tete);
  const blocDeTete =
    habille && tete ? (
      <div className="sb-bloc sb-tete min-h-[9rem]" data-fond="encre">
        <Pieces />
        {titreEnTete ? (
          <h1 className="sb-titre-page">
            {T.titre.slice(0, T.titre.lastIndexOf(" ") + 1)}
            <em data-accent="">{T.titre.slice(T.titre.lastIndexOf(" ") + 1)}</em>
          </h1>
        ) : null}
        {"phrase" in tete ? (
          <p className="font-bold">{tete.phrase}</p>
        ) : (
          <div data-prochain-versement="" className="sb-tete-bas">
            <div className="min-w-0">
              <p className="font-bold">{T.prochainVersement}</p>
              {tete.htCents === null ? (
                <p className="text-[22px] font-extrabold">{A.montantEnVerification}</p>
              ) : (
                <p>
                  <Montant taille="geant" texte={euros(tete.htCents)} unite={T.hors} />
                </p>
              )}
            </div>
            {feuille ? (
              <DateCalendrier entete={ACC.auPlusTardLe} jour={feuille.jour} mois={feuille.mois} />
            ) : (
              <p className="max-w-[28ch]">{tete.quand}</p>
            )}
          </div>
        )}
      </div>
    ) : null;

  const contenu = (
    <>
      {titreEnTete ? (
        <section className="mt-4" aria-label={T.prochainVersement}>
          {blocDeTete}
        </section>
      ) : null}
      {resilie ? <RetourAccueil contexte={contexte} /> : null}
      {sousContrat || estConsole(contexte) ? <SousOngletsCommissions contexte={contexte} /> : null}
      <p className="text-fg-soft mt-3 text-[18px]">{T.sousTitre}</p>
      {vue.tronque ? <p className="mt-3 text-[18px] font-bold">{T.listeCoupee}</p> : null}
      {accord}

      {habille && (tete || vue.virements.length > 0) ? (
        <section
          className="mt-4 grid gap-4"
          aria-label={titreEnTete ? V.contenu : T.prochainVersement}
        >
          {titreEnTete ? null : blocDeTete}
          {vue.virements.length > 0 ? (
            <div className="sb-bloc" data-fond="safran">
              {vue.versementMensuel?.resume.map((l) => (
                <p key={l} className="font-bold">
                  {l}
                </p>
              ))}
              <h2 className="font-extrabold">{V.contenu}</h2>
              <div className="grid gap-3">
                {total ? (
                  dedans.map(carteVirement)
                ) : premier ? (
                  <ChiffreProchainVersement
                    auDix={!!vue.versementMensuel?.auDix}
                    v={premier}
                    contexte={contexte}
                    titre={null}
                    sansMontant
                    detailReplie
                  />
                ) : null}
              </div>
              {(total ? apres : virements.slice(1)).length > 0 ? (
                <>
                  <h2 className="font-extrabold">{V.suivants}</h2>
                  <div className="grid gap-3">
                    {total
                      ? apres.map(carteVirement)
                      : virements
                          .slice(1)
                          .map((v) => (
                            <ChiffreProchainVersement
                              auDix={!!vue.versementMensuel?.auDix}
                              key={v.numero}
                              v={v}
                              contexte={contexte}
                              detailReplie
                            />
                          ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {!habille && gele ? <p className="mt-6 text-[18px] font-bold">{V.gel[gele]}</p> : null}
      {!habille && illisible ? (
        <p className="mt-6 text-[18px] font-bold">{V.versementIndisponible}</p>
      ) : null}

      {attendPiece && contexte.mode === "apporteur" ? (
        <div className="bg-terracotta-soft mt-6 rounded-2xl p-4">
          <p className="text-[18px] font-bold">
            {aDeposer.length > 0 ? V.piecesAttendues(aDeposer) : V.piecesRecues}
          </p>
          {aDeposer.length > 0 && habille ? (
            <BoutonPrincipal href={hrefDepot} variante="safran" className="mt-3">
              {V.deposerPieces}
            </BoutonPrincipal>
          ) : aDeposer.length > 0 ? (
            <a
              href={hrefDepot}
              className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              {V.deposerPieces} →
            </a>
          ) : null}
        </div>
      ) : null}

      {vue.virements.length > 0 && !habille ? (
        <section className="mt-6 grid gap-3" aria-label={T.prochainVersement}>
          {vue.versementMensuel?.resume.map((l) => (
            <p key={l} className="text-[18px] font-bold">
              {l}
            </p>
          ))}
          {total ? (
            <>
              <div className="bg-terracotta-soft rounded-2xl p-4" data-prochain-versement="">
                <p className="text-fg-soft text-[18px] font-bold">{T.prochainVersement}</p>
                {total.htCents === null ? (
                  <p className="mt-1 text-[22px] font-extrabold">{A.montantEnVerification}</p>
                ) : (
                  <p className="text-fg mt-1 text-[clamp(2.25rem,1.6rem+2vw,3.5rem)] leading-none font-extrabold">
                    {euros(total.htCents)}{" "}
                    <span className="text-fg-soft text-[18px] font-bold">{T.hors}</span>
                  </p>
                )}
                <p className="mt-2 text-[18px]">{total.quand}</p>
              </div>
              <h2 className="text-fg mt-2 text-[20px] font-extrabold">{V.contenu}</h2>
              {dedans.map(carteVirement)}
              {apres.length > 0 ? (
                <h2 className="text-fg mt-2 text-[20px] font-extrabold">{V.suivants}</h2>
              ) : null}
              {apres.map(carteVirement)}
            </>
          ) : (
            virements.map((v, i) => (
              <ChiffreProchainVersement
                auDix={!!vue.versementMensuel?.auDix}
                key={v.numero}
                v={v}
                contexte={contexte}
                principal={i === 0}
              />
            ))
          )}
        </section>
      ) : null}

      {partMontree ? <p className="mt-3 text-[18px]">{P.explication}</p> : null}

      {rien && !vue.tronque && sansCommission.length === 0 ? (
        <section className="mt-6">
          <h2 className="sr-only">{T.videTitre}</h2>
          <EtatVide
            icone="commissions"
            dessin={<Vitrine className="static! z-0! w-40" />}
            phrase={T.videPhrase}
          />
        </section>
      ) : null}

      {aVenir.length > 0
        ? section("a-venir", T.avenirTitre, "sable", liste(aVenir, T.avenirTitre))
        : null}

      {versees.length > 0
        ? section("verse", T.verseTitre, "vertdoux", liste(versees, T.verseTitre))
        : null}

      {closes.length > 0
        ? section(
            "sans-versement",
            T.sansVersementTitre,
            "sable",
            liste(closes, T.sansVersementTitre),
          )
        : null}

      {sansCommission.length > 0
        ? section(
            "sans-commission",
            vue.tronque ? T.autresEntreprisesTitre : T.sansCommissionTitre,
            "peche",
            <ul className="mt-3 grid gap-3">
              {sansCommission.map((e) => (
                <li key={e.cle} data-fond="blanc" className="rounded-2xl p-4 text-[18px]">
                  <p className="text-fg text-[18px] font-bold">{e.denomination}</p>
                  <p className="text-fg-soft">{A.presentee(dateLongue(e.presenteeLe))}</p>
                  <p>{texteDeLEntreprise(e)}</p>
                  {/* Entreprise protégée sans commission : le client n'a encore rien payé. */}
                  {e.etat === "validee" && !vue.tronque ? (
                    <p data-sans-date="" className="mt-1 font-bold">
                      {S.client}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>,
          )
        : null}

      {resilie ? <PiecesDuResilie contexte={contexte} vue={vue} releves={releves} /> : null}

      <section className="mt-4" aria-labelledby="comment">
        <Repli
          titre={
            <h2 id="comment" className="text-[18px] font-extrabold">
              {T.commentTitre}
            </h2>
          }
        >
          <div className="sb-bloc" data-fond="blanc">
            {commentSelonContrat(
              vue.versementMensuel?.auDix ? D.comment : A.comment,
              contrat2_13,
            ).map((l) => (
              <p key={l} className="text-[18px]">
                {l}
              </p>
            ))}
            {releves.length > 0 ? <p className="text-[18px]">{A.relevesPhrase}</p> : null}
          </div>
        </Repli>
      </section>
    </>
  );

  // Console : toujours le cadre en lecture seule (la coquille simple porte un lien d'aide actif).
  return sousContrat || estConsole(contexte) ? (
    <CadreV10
      actif="commissions"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      contexte={contexte}
      sousOngletsParLaVue
      titreDansLaVue={titreEnTete}
      // Sans montant en tête (rien à venir), le titre prend le bandeau ; sinon le bloc d'argent suffit.
      {...(habille && tete
        ? {}
        : { bandeau: { decor: <Pieces className="sb-decor sb-decor-bandeau" /> } })}
    >
      {contenu}
    </CadreV10>
  ) : (
    <Coquille titre={T.titre}>{contenu}</Coquille>
  );
}
