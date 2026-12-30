// Réseau d'apporteurs (démarrage manuel, 2026-10-05) — la FICHE d'un apporteur.
// Refonte lot 2 (2026-12-04) : un en-tête fixe (nom, statut, UNE action principale, toujours à
// droite) et six onglets pilotés par `?onglet=`, sur le modèle de `qualiopi/clients`. Seul
// l'onglet actif est lu. Aucune action serveur n'est modifiée : seul l'emplacement des boutons change.
// IMP-19 (2026-12-16) : avec l'interrupteur de la console V10 ALLUMÉ, huit onglets (maquette console v5)
// — Dossier et pièces · Contrat · Documents · Supports · Page web · Activité · Échanges · Fin de
// contrat — plus « Connexions » pour qui en a le droit. Les blocs changent d'onglet, aucun n'est
// modifié ni ajouté ; l'ancien onglet « Réseau » est réparti (parrainage → Dossier, vigilance et solde
// → Contrat) et son adresse redirigée. ÉTEINT (défaut), la fiche reste strictement celle de `main`.

import { EnTeteDessin } from "@/components/admin/apporteurs/v10/fiche/dessin/EnTeteDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { lireEcartes } from "@/server/crm-sync/reseau-apporteur";
import { libelleStatutApporteur } from "@/features/apporteurs-reseau/mots-reseau";
import { messageScelle } from "@/features/apporteurs-reseau/message-scelle";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { ConnexionsEspace } from "@/components/admin/apporteurs/fiche/ConnexionsEspace";
import { DerniereConnexion } from "@/components/admin/apporteurs/fiche/DerniereConnexion";
import {
  lireConnexions,
  resumeConnexions,
} from "@/features/apporteurs-reseau/journal-connexions-lecture";
import { LienVoirEspace } from "@/components/admin/apporteurs/espace/LienVoirEspace";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { peutVoirEmailsDesFiches } from "@/features/admin-emails/emails-de-la-personne";
import { PhotoApporteur } from "@/components/admin/apporteurs/fiche/PhotoApporteur";
import { lireSuiviReseau, type SuiviReseau } from "@/server/crm-sync/suivi-reseau";
import { lireEtapeRecue } from "@/server/crm-sync/bilan-etapes";
import { LIBELLE_ETAPE_CRM } from "@/lib/commercial-application/etapes-crm";
import { isCrmReseauEtapesConsoleEnabled } from "@/server/crm-sync/config";
import { lireLienCrm } from "@/server/crm-sync/lien-crm";
import { BlocCarnet } from "@/components/admin/apporteurs/fiche/BlocCarnet";
import { BlocDecision } from "@/components/admin/apporteurs/fiche/BlocDecision";
import { effacementConsoleActif } from "@/features/apporteurs-reseau/interrupteur-effacement-console";
import { retraitDe } from "@/features/apporteurs-reseau/retrait";
import { CarteSonEspace } from "@/components/admin/apporteurs/espace/CarteSonEspace";
import {
  LIBELLE_EN_PREAVIS,
  PHRASE_ESPACE_OUVERT,
  phraseFinDeContrat,
} from "@/features/apporteurs-reseau/preavis-textes";
import { lireResiliationEnCours } from "@/features/apporteurs-reseau/resiliation";
import { siretDe } from "@/features/apporteurs-reseau/siret-apporteur";
import { lireCompteursPresentation } from "./compteurs-presentation";
import { lirePresentePar } from "./presente-par";
import {
  LIBELLE_STATUT_APPORTEUR,
  lireFicheApporteur,
  lirePhotoCourante,
} from "@/features/apporteurs-reseau/requetes-console";
import { EnTeteFicheApporteur } from "@/components/admin/apporteurs/v10/fiche/EnTeteFicheApporteur";
import { OngletActiviteV10 } from "@/components/admin/apporteurs/v10/fiche/OngletActiviteV10";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { SectionEmailsManuels } from "@/components/admin/email-manuel/SectionEmailsManuels";
import { gardePage } from "@/server/auth/garde-page";
import {
  peutEngager,
  peutLireContratEtPiecesApporteur,
  peutOuvrirDossierApporteur,
  peutVoirConnexionsApporteur,
  peutVoirEspaceApporteur,
  peutVoirPhotoApporteur,
} from "@/server/auth/habilitations";
import { OngletDossier } from "./_onglets/dossier";
import { OngletContrat } from "./_onglets/contrat";
import { OngletActivite } from "./_onglets/activite";
import { OngletEchanges } from "./_onglets/echanges";
import { OngletReseau } from "./_onglets/reseau";
import { OngletDocuments } from "./_onglets/documents";
import { OngletSupports } from "./_onglets/supports";
import { OngletWeb } from "./_onglets/web";
import { OngletFin } from "./_onglets/fin";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<{
    onglet?: string;
    page?: string;
    auto?: string;
    retour?: string;
    erreur?: string;
    retrait?: string;
    retraitErreur?: string;
    sceau?: string;
  }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ONGLETS = [
  "dossier",
  "contrat",
  "activite",
  "echanges",
  "connexions",
  "reseau",
  "fin",
] as const;
/** IMP-19 : les onglets de la console V10 (interrupteur allumé), dans l'ordre de la maquette v5. */
const ONGLETS_V10 = [
  "dossier",
  "contrat",
  "documents",
  "supports",
  "web",
  "activite",
  "echanges",
  "connexions",
  "fin",
] as const;
type Onglet = (typeof ONGLETS)[number] | (typeof ONGLETS_V10)[number];

const LIBELLE_ONGLET: Readonly<Record<Onglet, string>> = {
  dossier: "Dossier et pièces",
  contrat: "Contrat",
  documents: "Documents",
  supports: "Supports",
  web: "Page web",
  activite: "Activité",
  echanges: "Échanges",
  connexions: "Connexions",
  reseau: "Réseau",
  fin: "Fin de contrat",
};

/**
 * Anciennes adresses : aucune ne casse. `#resiliation` ne part jamais au serveur (un fragment ne
 * quitte pas le navigateur) : les liens internes écrivent donc `?onglet=fin#resiliation`.
 */
const ANCIENS_ONGLETS: Readonly<Record<string, Onglet>> = {
  resiliation: "fin",
  commissions: "activite",
  pieces: "dossier",
  messages: "echanges",
};

/** Un dossier signé s'ouvre sur l'activité (l'argent), tous les autres sur le dossier. */
function ongletParDefaut(statut: string): Onglet {
  return statut === "signe" ? "activite" : "dossier";
}

function ongletDemande(demande: string | undefined, v10: boolean): Onglet | null {
  if (!demande) return null;
  // IMP-19 : sans l'ancien « Réseau », son adresse mène au dossier, où se trouve le parrainage.
  const d = (v10 && demande === "reseau" ? "dossier" : ANCIENS_ONGLETS[demande]) ?? demande;
  return (v10
    ? (ONGLETS_V10 as ReadonlyArray<string>)
    : (ONGLETS as ReadonlyArray<string>)
  ).includes(d)
    ? (d as Onglet)
    : null;
}

/** L'unique action principale de l'en-tête : elle dépend de l'état et mène à l'onglet du geste. */
function actionPrincipale(statut: string, base: string): { libelle: string; href: string } | null {
  if (statut === "a_verifier")
    return { libelle: "Vérifier le dossier", href: `${base}?onglet=dossier` };
  if (statut === "dossier_en_cours")
    return { libelle: "Envoyer le lien du dossier", href: `${base}?onglet=contrat` };
  if (statut === "a_completer")
    return { libelle: "Renvoyer le lien du dossier", href: `${base}?onglet=contrat` };
  if (statut === "signe")
    return { libelle: "Voir les commissions", href: `${base}?onglet=activite#commissions` };
  return null;
}

export default async function FicheApporteurPage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const sp = await searchParams;
  const { onglet: ongletBrut, page: pageBrute, auto, sceau } = sp;
  // Recette 99, N2 : seul un message scellé par une action est affiché, jamais un texte d'adresse.
  const retour = messageScelle("retour", sp.retour, sceau);
  const erreur = messageScelle("erreur", sp.erreur, sceau);
  const retrait = messageScelle("retrait", sp.retrait, sceau);
  const retraitErreur = messageScelle("retraitErreur", sp.retraitErreur, sceau);
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!UUID.test(id)) notFound();
  const fiche = await lireFicheApporteur(id.toLowerCase());
  if (!fiche) notFound();
  const { dossier: d } = fiche;
  const base = `/fr/${adminPrefix}/apporteurs`;
  const ficheHref = `${base}/${d.id}`;
  const baseEmails = `/fr/${adminPrefix}/emails-envoyes`;
  // Une ancienne adresse (`?onglet=resiliation`) est redirigée vers le nom d'aujourd'hui.
  // IMP-19 : l'interrupteur de la console V10 choisit entre les huit onglets et les sept d'aujourd'hui.
  const v10 = consoleV10Active();
  const dessin = consoleDessinActif();
  const demande = ongletDemande(ongletBrut, v10);
  if (ongletBrut && demande && ongletBrut !== demande) redirect(`${ficheHref}?onglet=${demande}`);
  // « Connexions » : données de connexion de la personne, réservées à `peutVoirConnexionsApporteur`.
  // Un rôle sans ce droit ne reçoit ni l'onglet ni sa lecture : `?onglet=connexions` retombe sur le défaut.
  const voitConnexions = peutVoirConnexionsApporteur(acces.role);
  const ongletOuvert = demande === "connexions" && !voitConnexions ? null : demande;
  const onglet: Onglet = ongletOuvert ?? ongletParDefaut(d.statut);

  // Un compte de consultation (`reader`) ne lit pas les données personnelles de l'apporteur.
  const voitPii = peutOuvrirDossierApporteur(acces.role);
  const voitEspace = peutVoirEspaceApporteur(acces.role);
  // Les gestes (juger, déposer, corriger, décider) : mêmes fonctions que les gardes serveur. Un
  // bouton qui échouerait au clic n'est pas affiché. LA LECTURE du contrat et des pièces, elle,
  // n'est jamais masquée ici (décision du 2026-12-04 : responsable qualité et secrétaire gardent
  // l'accès en lecture) : seul `voitPii` la gouverne.
  const peutAgir = peutEngager(acces.role, "contresigner");
  // Contrat signé et pièces : lecture seule ouverte à la qualité et au secrétariat (04/12/2026).
  const voitContratEtPieces = peutLireContratEtPiecesApporteur(acces.role);
  // Historique des e-mails : administrateurs seulement (les objets citent des montants, des noms).
  const voitEmails = peutVoirEmailsDesFiches(acces.role);
  // Photo (console seulement) : lue et affichée pour qui voit les données personnelles, sinon rien.
  const peutPhoto = peutVoirPhotoApporteur(acces.role);
  // Règle : une photo que cet écran ne peut pas afficher n'a aucun lien (null), jamais un lien qui
  // mène à un refus. Les autres pièces gardent leur lien.
  const lienDe = (type: string, pieceId: string): string | null =>
    !voitContratEtPieces || (type === "photo" && !peutPhoto)
      ? null
      : `${base}/${d.id}/pieces/${pieceId}`;

  // En-tête (toujours lu) : SIREN, retrait, photo. Avec eux, le suivi CRM (fiche CRM6) et le lien, pour un
  // contrat signé ou terminé et sur le seul onglet qui les montre. `null` si le canal ou le lien est éteint.
  const montreCrm =
    (d.statut === "signe" || d.statut === "resilie") && onglet === (v10 ? "dossier" : "reseau");
  const [retireAt, siret, photo, suiviLu, lienCrm] = await Promise.all([
    retraitDe(d.id),
    siretDe(d.id),
    peutPhoto ? lirePhotoCourante(d.id).catch(() => null) : Promise.resolve(null),
    montreCrm ? lireSuiviReseau(d.id) : Promise.resolve(null),
    montreCrm ? lireLienCrm(d.id) : Promise.resolve(null),
  ]);
  const etapeRecue =
    suiviLu?.etat === "synchronise" && isCrmReseauEtapesConsoleEnabled()
      ? await lireEtapeRecue(d.id, new Date())
      : null;
  const suiviCrm: SuiviReseau | null =
    suiviLu?.etat === "synchronise" && etapeRecue
      ? { ...suiviLu, etape: LIBELLE_ETAPE_CRM[etapeRecue] }
      : suiviLu;
  // Dernière connexion (en-tête) : lue seulement pour qui a le droit. Jamais d'exception.
  const resumeCnx = voitConnexions ? await resumeConnexions(d.id) : null;
  const principale = actionPrincipale(d.statut, ficheHref);
  const nomComplet = `${d.prenom} ${d.nom}`.trim();
  // IMP-24 : « En préavis » (11.1) dans l'en-tête et le bandeau « Fin du contrat ». Lecture seule.
  const finEnCours =
    d.statut === "signe" ? await lireResiliationEnCours(d.id).catch(() => null) : null;
  const enPreavis = finEnCours?.preavis === true;
  // Demande d'effacement sur un contrat en cours : le CRM le reçoit « suspendu ». Aucun droit ne change ici.
  const effacementDemande =
    d.statut === "signe" &&
    (await lireEcartes([d.id])
      .then((ecartes) => ecartes.has(d.id))
      .catch(() => false));
  // « Suspendu au CRM » ne se dit que si le CRM a déjà reçu la personne (canal allumé) : le « suspendu » part
  // alors au passage suivant. Jamais reçue ou canal éteint : le CRM n'en sait rien.
  const suiviEcarte = effacementDemande ? await lireSuiviReseau(d.id).catch(() => null) : null;
  const suspenduAuCrm =
    suiviEcarte?.etat === "synchronise" || suiviEcarte?.etat === "dernier_essai_echoue";
  const statutAffiche = enPreavis
    ? { libelle: LIBELLE_EN_PREAVIS, ton: "warning" as const }
    : {
        libelle: libelleStatutApporteur(LIBELLE_STATUT_APPORTEUR[d.statut], d.statut, v10),
        ton: TON_STATUT[d.statut],
      };
  // Console V10 (interrupteur éteint par défaut) : nouvel en-tête ; éteint, l'ancien, inchangé.
  const enTeteV10 = v10
    ? await (dessin ? EnTeteDessin : EnTeteFicheApporteur)({
        fiche,
        statut: statutAffiche,
        retire: Boolean(retireAt),
        voitPii,
        peutAgir,
        lienPhoto: photo ? `${base}/${d.id}/pieces/${photo.id}` : null,
        peutPhoto,
        voitEspace,
        onglet,
        adminPrefix,
        principale,
        derniereConnexion: resumeCnx ? <DerniereConnexion resume={resumeCnx} /> : null,
        baseEmailsEnvoyes: voitEmails ? baseEmails : null,
      })
    : null;

  let contenu: React.ReactNode = null;
  switch (onglet) {
    case "dossier":
      contenu = await OngletDossier({
        fiche,
        baseEmails,
        siret,
        voitPii,
        voitEmails,
        peutAgir,
        role: acces.role,
        lienDe,
        parrainage: v10 ? { base, adminPrefix } : null,
        suiviCrm,
        lienCrm,
        base,
        presentePar: await lirePresentePar(d.id, voitPii),
        compteurs: await lireCompteursPresentation(d.id, voitPii),
      });
      break;
    case "contrat":
      contenu = await OngletContrat({
        fiche,
        base,
        baseEmails,
        retireAt,
        voitPii,
        voitContratEtPieces,
        voitEmails,
        peutAgir,
        v10,
      });
      break;
    case "documents":
      contenu = await OngletDocuments({
        fiche,
        adminPrefix,
        voitPii,
        voitEmails,
        role: acces.role,
        peutAgir,
      });
      break;
    case "supports":
      contenu = <OngletSupports role={acces.role} adminPrefix={adminPrefix} apporteurId={d.id} />;
      break;
    case "web":
      contenu = await OngletWeb({ fiche, adminPrefix, voitEmails, role: acces.role });
      break;
    case "activite":
      contenu = await OngletActivite({
        fiche,
        base,
        adminPrefix,
        voitPii,
        voitEmails,
        role: acces.role,
        v10,
      });
      // Nouveau dessin (lot 6-H5) : l'onglet porte lui-même sa courbe et ses chiffres.
      if (v10 && !dessin) {
        contenu = <OngletActiviteV10 fiche={fiche}>{contenu}</OngletActiviteV10>;
      }
      break;
    case "echanges":
      contenu = await OngletEchanges({
        erreur,
        fiche,
        adminPrefix,
        voitPii,
        voitEmails,
        voitContratEtPieces,
        peutAgir,
        v10,
      });
      break;
    case "connexions": {
      const numero = Number.parseInt(pageBrute ?? "1", 10);
      const avecAutomatiques = auto === "1";
      const [lecture, resume] = await Promise.all([
        lireConnexions(d.id, {
          page: Number.isInteger(numero) && numero >= 1 ? numero : 1,
          avecAutomatiques,
        }),
        resumeCnx ?? resumeConnexions(d.id),
      ]);
      contenu = (
        <ConnexionsEspace
          lecture={lecture}
          resume={resume}
          ficheHref={ficheHref}
          avecAutomatiques={avecAutomatiques}
        />
      );
      break;
    }
    case "reseau":
      contenu = await OngletReseau({ fiche, base, adminPrefix, suiviCrm, lienCrm, peutAgir });
      break;
    case "fin":
      contenu = await OngletFin({
        fiche,
        retireAt,
        nomComplet,
        messages: { retour, erreur, retrait, retraitErreur },
        ficheHref,
        resiliationNotifiee: finEnCours,
        effacementHref:
          effacementConsoleActif() && peutEngager(acces.role, "effacer_apporteur")
            ? `${ficheHref}/effacement`
            : null,
      });
      break;
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={base} className="text-[length:var(--text-admin-sm)] underline">
        ← Apporteurs
      </Link>
      {enPreavis && finEnCours ? (
        <p role="status" data-bandeau-preavis className="admin-alert admin-alert-warning">
          <strong>{phraseFinDeContrat(finEnCours.dernierJourCourt, true)}</strong>{" "}
          {PHRASE_ESPACE_OUVERT}
        </p>
      ) : null}
      {effacementDemande ? (
        <p role="status" className="admin-alert admin-alert-error">
          {suspenduAuCrm ? "Suspendu au CRM : demande" : "Demande"} d&apos;effacement en cours. Ses
          droits sur ce site ne changent pas.
        </p>
      ) : null}

      {enTeteV10 ?? (
        <div className="flex flex-col gap-[var(--space-admin-4)] sm:flex-row sm:items-start">
          {voitPii ? (
            <PhotoApporteur
              apporteurId={d.id}
              prenom={d.prenom}
              nom={d.nom}
              lienPhoto={photo ? `${base}/${d.id}/pieces/${photo.id}` : null}
              peutDeposer={peutPhoto}
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <AdminPageHeader
              title={nomComplet || "Apporteur"}
              meta={
                <span className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                  <AdminBadge plein tone={statutAffiche.ton}>
                    {statutAffiche.libelle}
                  </AdminBadge>
                  {retireAt ? (
                    <AdminBadge plein tone="neutral">
                      Retiré du réseau
                    </AdminBadge>
                  ) : null}
                  {d.denomination ? <span>{d.denomination}</span> : null}
                  {d.siren ? <span>SIREN {d.siren}</span> : null}
                  {resumeCnx ? <DerniereConnexion resume={resumeCnx} /> : null}
                </span>
              }
              {...(principale || voitEspace
                ? {
                    actions: (
                      <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                        {/* Même garde que la route /espace : `peutVoirEspaceApporteur`, aucun rôle de plus. */}
                        <LienVoirEspace
                          role={acces.role}
                          adminPrefix={adminPrefix}
                          apporteurId={d.id}
                        />
                        {principale ? (
                          <Link href={principale.href} className="admin-button-cta">
                            {principale.libelle}
                          </Link>
                        ) : null}
                      </div>
                    ),
                  }
                : {})}
            />
          </div>
        </div>
      )}

      {v10 && voitEspace ? (
        <CarteSonEspace
          apporteurId={d.id}
          nomComplet={nomComplet}
          emprunt={await empruntPourLaFiche(d.id)}
        />
      ) : null}

      <AdminFilterTabs
        current={onglet}
        options={(v10 ? ONGLETS_V10 : ONGLETS)
          .filter((o) => o !== "connexions" || voitConnexions)
          .map((o) => ({
            value: o,
            label: LIBELLE_ONGLET[o],
            href: `${ficheHref}?onglet=${o}`,
          }))}
      />

      {/* Le porteur du message de réussite vit ICI, hors des onglets : après la contresignature le
          statut passe à « signe », l'onglet par défaut change et l'onglet dossier est démonté. La clé
          évite qu'un message d'une fiche reste affiché sur celle d'un autre apporteur. */}
      <BlocDecision key={d.id}>{contenu}</BlocDecision>

      {peutAgir ? await BlocCarnet({ apporteurId: d.id }) : null}

      {await SectionEmailsManuels({
        role: acces.role,
        entiteType: "ApporteurReseau",
        entiteId: d.id,
      })}
    </div>
  );
}

/**
 * IMP-25 : l'emprunt en cours ouvert par CET admin (cookie signé), pour la carte « Son espace ».
 * Chargement paresseux (session, cookies) : jamais bloquant, `null` au moindre doute.
 */
async function empruntPourLaFiche(
  apporteurId: string,
): Promise<{ mode: "consultation" | "action"; expireA: number } | null> {
  try {
    const { empruntEnCours } = await import("@/features/apporteurs-reseau/emprunt/session-admin");
    const s = await empruntEnCours(apporteurId);
    return s ? { mode: s.mode, expireA: s.expireA } : null;
  } catch {
    return null;
  }
}

const TON_STATUT = {
  dossier_en_cours: "neutral",
  a_verifier: "warning",
  a_completer: "warning",
  signe: "success",
  refuse: "destructive",
  resilie: "neutral",
} as const;
