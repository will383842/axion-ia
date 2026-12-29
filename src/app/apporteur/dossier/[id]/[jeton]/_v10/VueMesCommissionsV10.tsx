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
  prochainVersement,
  sansDatesSiGel,
  virementsParEcheance,
} from "./commissions/prochain-versement";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import {
  dateLongue,
  TEXTES_ANCIENS as A,
  TEXTES_VERSEMENT_AU_DIX as D,
  TEXTES_COMMISSIONS_V10 as T,
  TEXTES_PART_PARRAINAGE_V10 as P,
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
}: {
  /** `pieces` : absent, les deux pièces du versement sont demandées. */
  dossier: {
    id: string;
    prenom: string;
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
  const rien = vueLue.virements.length === 0 && lignes.length === 0;
  const cartes = (xs: Ligne[]) => (
    <ul className="mt-3 grid gap-3">
      {xs.map((l) => (
        <LigneCommission
          key={l.cle}
          c={l.c}
          entreprise={l.entreprise}
          contexte={contexte}
          auDix={!!vue.versementMensuel?.auDix}
          piecesRecues={aDeposer.length === 0}
          origine={challenges?.origines.get(commissionLue(l.c))}
          prime={challenges ? (challenges.primes.get(commissionLue(l.c)) ?? null) : undefined}
        />
      ))}
    </ul>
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
          <summary className="focus-visible:outline-terracotta text-terracotta-deep flex min-h-[48px] cursor-pointer items-center text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
            {titre} ({xs.length - recentes.size})
          </summary>
          {cartes(xs.filter((l) => !recentes.has(l)))}
        </details>
      </>
    );
  };

  // Résilié (coquille simple) : ni menu ni page « Factures » (fermée aux résiliés). Cet écran porte donc
  // ses pièces, ses relevés, la grille et le retour à l'accueil, comme l'espace actuel.
  const resilie = !sousContrat && !estConsole(contexte);

  const contenu = (
    <>
      {resilie ? <RetourAccueil contexte={contexte} /> : null}
      {sousContrat || estConsole(contexte) ? <SousOngletsCommissions contexte={contexte} /> : null}
      <p className="text-fg-soft mt-3 text-[18px]">{T.sousTitre}</p>
      {vue.tronque ? <p className="mt-3 text-[18px] font-bold">{T.listeCoupee}</p> : null}

      {gele ? <p className="mt-6 text-[18px] font-bold">{V.gel[gele]}</p> : null}
      {illisible ? <p className="mt-6 text-[18px] font-bold">{V.versementIndisponible}</p> : null}

      {attendPiece && contexte.mode === "apporteur" ? (
        <div className="bg-terracotta-soft mt-6 rounded-2xl p-4">
          <p className="text-[18px] font-bold">
            {aDeposer.length > 0 ? V.piecesAttendues(aDeposer) : V.piecesRecues}
          </p>
          {aDeposer.length > 0 ? (
            <a
              href={`${lienOnglet(contexte, "")}#depot`}
              className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              {V.deposerPieces} →
            </a>
          ) : null}
        </div>
      ) : null}

      {vue.virements.length > 0 ? (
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
              {dedans.map((v) => (
                <ChiffreProchainVersement key={v.numero} v={v} contexte={contexte} titre={null} />
              ))}
              {apres.length > 0 ? (
                <h2 className="text-fg mt-2 text-[20px] font-extrabold">{V.suivants}</h2>
              ) : null}
              {apres.map((v) => (
                <ChiffreProchainVersement key={v.numero} v={v} contexte={contexte} titre={null} />
              ))}
            </>
          ) : (
            virements.map((v, i) => (
              <ChiffreProchainVersement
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
          <EtatVide icone="commissions" phrase={T.videPhrase} />
        </section>
      ) : null}

      {aVenir.length > 0 ? (
        <section className="mt-8" aria-labelledby="a-venir">
          <h2
            id="a-venir"
            className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]"
          >
            {T.avenirTitre}
          </h2>
          {liste(aVenir, T.avenirTitre)}
        </section>
      ) : null}

      {versees.length > 0 ? (
        <section className="mt-8" aria-labelledby="verse">
          <h2
            id="verse"
            className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]"
          >
            {T.verseTitre}
          </h2>
          {liste(versees, T.verseTitre)}
        </section>
      ) : null}

      {closes.length > 0 ? (
        <section className="mt-8" aria-labelledby="sans-versement">
          <h2
            id="sans-versement"
            className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]"
          >
            {T.sansVersementTitre}
          </h2>
          {liste(closes, T.sansVersementTitre)}
        </section>
      ) : null}

      {sansCommission.length > 0 ? (
        <section className="mt-8" aria-labelledby="sans-commission">
          <h2
            id="sans-commission"
            className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]"
          >
            {vue.tronque ? T.autresEntreprisesTitre : T.sansCommissionTitre}
          </h2>
          <ul className="mt-3 grid gap-3">
            {sansCommission.map((e) => (
              <li key={e.cle} className="bg-paper border-border rounded-2xl border p-4 text-[18px]">
                <p className="text-fg text-[18px] font-bold">{e.denomination}</p>
                <p className="text-fg-soft">{A.presentee(dateLongue(e.presenteeLe))}</p>
                <p>{texteDeLEntreprise(e)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {resilie ? <PiecesDuResilie contexte={contexte} vue={vue} releves={releves} /> : null}

      <section className="mt-8" aria-labelledby="comment">
        <h2
          id="comment"
          className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]"
        >
          {T.commentTitre}
        </h2>
        {(vue.versementMensuel?.auDix ? D.comment : A.comment).map((l) => (
          <p key={l} className="mt-2 text-[18px]">
            {l}
          </p>
        ))}
        {releves.length > 0 ? <p className="mt-2 text-[18px]">{A.relevesPhrase}</p> : null}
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
      titre={T.titre}
      contexte={contexte}
      sousOngletsParLaVue
    >
      {contenu}
    </CadreV10>
  ) : (
    <Coquille titre={T.titre}>{contenu}</Coquille>
  );
}
