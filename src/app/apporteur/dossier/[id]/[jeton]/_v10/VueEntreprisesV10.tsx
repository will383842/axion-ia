// « Mes entreprises » dans le nouveau design (écran E-04, en-tête) : onglets soulignés, bande de résumé,
// puis (DS-6) les cartes groupées par état et la feuille « Déclarer une entreprise », où le formulaire
// EXISTANT est réemployé tel quel. `ListeDeclarations` n'est plus utilisée ici (elle reste l'ancien rendu).
// Serveur, zéro JavaScript client nouveau. Une seule lecture des déclarations alimente les tuiles ET les
// cartes ; les commissions de « Terminées » sont lues telles qu'enregistrées, jamais recalculées.
// Vue administrateur : même rendu, sans feuille ni formulaire.

import { cookies } from "next/headers";

import { lireMesComplements } from "@/features/apporteurs-reseau/completer/complements";
import {
  lireDeclarationsDe,
  type DeclarationVue,
} from "@/features/apporteurs-reseau/declaration-entreprise";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { etatExamenPresentations } from "@/features/apporteurs-reseau/examen-commission";
import {
  lireCommissionsDesPresentations,
  type CommissionDeLaPresentation,
} from "@/features/apporteurs-reseau/prestation-presentation";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { gesteTransmissionOuvert } from "@/features/apporteurs-reseau/interrupteur-carnet";
import { verifierActif } from "@/features/apporteurs-reseau/interrupteur-verifier";
import { reservationSuffitActive } from "@/features/apporteurs-reseau/interrupteur-reservation-suffit";
import { RESERVATION_PROVISOIRE_JOURS } from "@/features/apporteurs-reseau/regle-attribution";
import { PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";
import { prisma } from "@/lib/prisma";

import { EspaceCadre } from "../EspaceCadre";
import { lignesComment } from "../textes-comment";
import { lienOnglet, type ContexteEspace } from "../_vues/contexte";
import type { DepuisCarnet, Prerempli } from "../DeclarationEntreprise";
import { Bloc } from "./blocs/Bloc";
import { Vitrine } from "./blocs/dessins";
import { lireDepuisCarnet } from "./carnet/depuis-carnet";
import { lirePreremplissage } from "./declarer/lire";
import { VueCarnet } from "./carnet/VueCarnet";
import { CommentCaMarche } from "./entreprises/CommentCaMarche";
import { CheminVente } from "./entreprises/CheminVente";
import { BandeResume, filtreDepuis, grouperDeclarations } from "./entreprises/BandeResume";
import { CompleterEntreprise } from "./entreprises/CompleterEntreprise";
import { FeuilleDeclaration } from "./entreprises/FeuilleDeclaration";
import { lireOnglets } from "./entreprises/lire-onglets";
import { ListeGroupee } from "./entreprises/ListeGroupee";
import { OngletsEntreprises } from "./entreprises/OngletsEntreprises";
import { VerifierEntreprise } from "./entreprises/VerifierEntreprise";
import { TEXTES_CARNET } from "./textes-v10/carnet";
import { TEXTES_ENTREPRISES as T } from "./textes-v10/entreprises";
import { COOKIE_COMPLEMENT, lireRetourComplement } from "./entreprises/textes-completer";

/**
 * Parmi les ventes à commission due, celles que l'équipe examine : même source que « Mes commissions ». Lecture
 * en panne : signalée, la carte s'affiche comme sans examen (même règle que « Mes commissions »).
 */
async function ventesEnExamen(
  commissions: ReadonlyMap<string, readonly CommissionDeLaPresentation[]>,
): Promise<ReadonlySet<string>> {
  const dues = [...commissions].filter(([, cs]) => cs.some((c) => c.statut === "due"));
  if (dues.length === 0) return new Set();
  try {
    return (
      await etatExamenPresentations(
        prisma,
        dues.map(([id]) => id),
      )
    ).enExamen;
  } catch (err) {
    signalerErreurReseau("espace entreprises : lecture de l'examen impossible", err);
    return new Set();
  }
}

export async function VueEntreprisesV10({
  dossier,
  contexte,
  declaration,
  etat,
  liensReservation,
  verification,
  vue,
  carnet,
  ligne,
  cherche,
  declarer,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  /** Le formulaire de déclaration (composant client existant), construit par la page. Ignoré en console. */
  declaration?: (
    lignes: ReturnType<typeof lignesComment>,
    depuisCarnet?: DepuisCarnet,
    prerempli?: Prerempli,
  ) => React.ReactNode;
  /** `?etat=` brut : « suivre », « protegees », « terminees » ; toute autre valeur ne filtre rien. */
  etat?: string | undefined;
  /** Lien personnel de réservation par déclaration, calculé par la page (interrupteur allumé seulement). */
  liensReservation?: (
    declarations: readonly DeclarationVue[],
  ) => Promise<ReadonlyMap<string, string>>;
  /** `?verification=` brut : la réponse de « Vérifier une entreprise » (bloc montré interrupteur allumé). */
  verification?: string | undefined;
  /** `?vue=carnet` ouvre « Mon carnet » (interrupteur allumé, apporteur lui-même). */
  vue?: string | undefined;
  /** `?carnet=` brut : la réponse d'un geste du carnet. */
  carnet?: string | undefined;
  /** `?ligne=` brut : l'entreprise du carnet sur laquelle le geste a porté. */
  ligne?: string | undefined;
  /** `?cherche=1` : la recherche en cours dans le carnet. */
  cherche?: string | undefined;
  /** `?declarer=` brut : la ligne du carnet qui pré-remplit la feuille de déclaration. */
  declarer?: string | undefined;
}): Promise<React.JSX.Element> {
  const onglets = await lireOnglets(dossier, contexte);
  const montrerCarnet = vue === "carnet" && onglets.avecCarnet;
  const declarations = await lireDeclarationsDe(dossier.id);
  const modeDEmploi =
    contexte.mode === "apporteur" ? (
      <CommentCaMarche
        trouver={onglets.avecTrouver}
        carnet={onglets.avecCarnet}
        transmettre={onglets.avecCarnet && gesteTransmissionOuvert()}
      />
    ) : null;
  if (montrerCarnet && contexte.mode === "apporteur")
    return (
      <EspaceCadre
        actif="entreprises"
        base={contexte.base}
        id={dossier.id}
        jeton={contexte.jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={TEXTES_CARNET.titre}
        titreDansLaVue
      >
        <div className="mt-4 space-y-6">
          {await VueCarnet({
            id: dossier.id,
            jeton: contexte.jeton,
            base: contexte.base,
            reponse: carnet,
            ligne,
            cherche,
            titreDansLaVue: true,
            onglets: (
              <>
                <OngletsEntreprises contexte={contexte} actif="carnet" {...onglets} />
                {modeDEmploi}
              </>
            ),
          })}
        </div>
      </EspaceCadre>
    );
  const liens = liensReservation ? await liensReservation(declarations) : undefined;
  const groupes = grouperDeclarations(declarations);
  const filtre = filtreDepuis(etat);
  const indisponibles = declarations.filter((d) => d.etat === "non_disponible");
  const affichees = filtre ? groupes[filtre] : declarations;
  // Même calcul que l'espace actuel (`VueEntreprises`) : contrat signé en 2.11 ET « la réservation suffit ».
  const reservation2_11 =
    dossier.contratSigne2_11 === true &&
    dossier.regleAttribution != null &&
    reservationSuffitActive();
  const lignes = lignesComment(
    dossier.regleAttribution ?? null,
    PROTECTION_MOIS,
    RESERVATION_PROVISOIRE_JOURS,
    reservation2_11,
  );
  // Depuis « Mon carnet », ou depuis « Déclarer cette entreprise » (Trouver, Vérifier, demandes).
  const choisi =
    contexte.mode === "apporteur" ? await lirePreremplissage(dossier.id, declarer) : null;
  const depuisCarnet =
    choisi?.depuisCarnet ??
    (contexte.mode === "apporteur"
      ? await lireDepuisCarnet(dossier.id, contexte.jeton, declarer)
      : null);
  // Les montants de « Terminées » : lus du figé, pour les seules déclarations de CET apporteur (celles
  // qu'on vient de lire), et seulement si le groupe est affiché.
  const idsTerminees = !filtre || filtre === "terminees" ? groupes.terminees.map((d) => d.id) : [];
  // « Réservées et confirmées » aussi : une vente payée y reste des mois, l'argent gagné doit s'y voir.
  const idsReservees = !filtre || filtre === "protegees" ? groupes.protegees.map((d) => d.id) : [];
  const idsAvecArgent = [...idsReservees, ...idsTerminees];
  const commissions: ReadonlyMap<string, CommissionDeLaPresentation[]> =
    idsAvecArgent.length > 0 ? await lireCommissionsDesPresentations(idsAvecArgent) : new Map();
  const enExamen = await ventesEnExamen(commissions);

  // « Compléter » : `null` interrupteur éteint (aucune lecture) ; jamais en console.
  const complements = contexte.mode === "apporteur" ? await lireMesComplements(dossier.id) : null;
  const retour = complements
    ? lireRetourComplement((await cookies()).get(COOKIE_COMPLEMENT)?.value)
    : null;
  const completer =
    complements && contexte.mode === "apporteur"
      ? (presentation: string) => {
          const propositions = complements.get(presentation);
          return propositions ? (
            <CompleterEntreprise
              id={dossier.id}
              jeton={contexte.jeton}
              presentation={presentation}
              propositions={propositions}
              retour={retour?.presentation === presentation ? retour : null}
            />
          ) : null;
        }
      : undefined;

  return (
    <EspaceCadre
      actif="entreprises"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      bandeau={{ decor: <Vitrine className="sb-decor sb-decor-bandeau" /> }}
    >
      <div className="mt-4 space-y-6" data-vue-b="">
        <div data-declarer-b="">
          <FeuilleDeclaration
            contexte={contexte}
            ouverte={Boolean(declarer)}
            formulaire={
              declaration && contexte.mode === "apporteur"
                ? declaration(lignes, depuisCarnet ?? undefined, choisi?.prerempli)
                : null
            }
          />
        </div>

        <OngletsEntreprises contexte={contexte} actif="declarations" {...onglets} />
        {modeDEmploi}

        {declarations.length === 0 ? (
          <Bloc fond="safran" className="items-center gap-3 text-center">
            <Vitrine className="static! w-40" />
            <p className="text-[22px] leading-tight font-extrabold">{T.videPhrase}</p>
          </Bloc>
        ) : (
          <>
            {filtre ? null : <CheminVente declarations={declarations} />}
            <BandeResume
              contexte={contexte}
              choisi={filtre}
              nombres={{
                suivre: groupes.suivre.length,
                protegees: groupes.protegees.length,
                terminees: groupes.terminees.length,
              }}
            />
            {filtre ? (
              <p className="text-[18px]">
                <a
                  href={lienOnglet(contexte, "/entreprises")}
                  className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
                >
                  {T.voirToutes}
                </a>
              </p>
            ) : null}
          </>
        )}

        {contexte.mode === "apporteur" && verifierActif() ? (
          <div data-verifier-b="">
            {await VerifierEntreprise({
              id: dossier.id,
              jeton: contexte.jeton,
              resultat: verification,
            })}
          </div>
        ) : null}

        {declarations.length === 0 ? null : affichees.length === 0 ? (
          <p className="text-fg-soft text-[18px]">{T.filtreVide}</p>
        ) : (
          <ListeGroupee
            groupes={groupes}
            indisponibles={indisponibles}
            filtre={filtre}
            commissions={commissions}
            enExamen={enExamen}
            contratDepuis2_8={dossier.contratDepuis2_8 ?? false}
            {...(liens ? { liens } : {})}
            prenomApporteur={dossier.prenom}
            {...(completer ? { completer } : {})}
            ouverte={retour?.presentation}
            {...(contexte.mode === "apporteur"
              ? { redeclarer: { id: dossier.id, jeton: contexte.jeton } }
              : {})}
          />
        )}
      </div>
    </EspaceCadre>
  );
}
