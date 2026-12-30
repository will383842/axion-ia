// Nouveau dessin (lot 6-H7) : l'écran « Entreprises présentées ». Mêmes données et mêmes gestes que
// l'écran actuel (la page les lit, cette vue les pose) ; seul l'habillage change.

import { CircleAlert, FilePen, Plus, Target, User } from "lucide-react";
import Link from "next/link";

import {
  ActionsProposition,
  SaisirRendezVous,
} from "@/components/admin/apporteurs/entreprises/ValidationRendezVous";
import {
  FournisseurConfirmation,
  ZoneConfirmation,
} from "@/components/admin/apporteurs/entreprises/ConfirmationReponse";
import { TiroirDeclencheur } from "@/components/admin/apporteurs/entreprises/dessin/TiroirDeclencheur";
import { NouvellePresentationForm } from "@/components/admin/apporteurs/entreprises/NouvellePresentationForm";
import { PrestationFiche } from "@/components/admin/apporteurs/entreprises/PrestationFiche";
import { ReponsePresentation } from "@/components/admin/apporteurs/entreprises/ReponsePresentation";
import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";
import { AdminBadge, AdminButton } from "@/components/admin/ui";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { SuiteDeLaListe } from "@/components/admin/ui/SuiteDeLaListe";
import { Anciennete } from "@/components/admin/ui/console/Anciennete";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { FeuilleDate } from "@/components/admin/ui/console/FeuilleDate";
import { Couples, ListeLignes } from "@/components/admin/ui/console/Listes";
import { Repli } from "@/components/admin/ui/console/Repli";
import type { EmailsDEntite } from "@/features/admin-emails/emails-des-entites";
import type {
  ComplementNonTransmis,
  ComplementsATraiter,
} from "@/features/apporteurs-reseau/completer/complements";
import { libelleGabaritApporteur } from "@/features/apporteurs-reseau/libelle-gabarit";
import { MOTS_RESEAU } from "@/features/apporteurs-reseau/mots-reseau";
import type { CommissionDeLaPresentation } from "@/features/apporteurs-reseau/prestation-presentation";
import {
  dateCourte,
  nomFamilleDe,
  type OngletPresentations,
  type PresentationVue,
} from "@/features/apporteurs-reseau/presentations";
import type { ConstatRegistre } from "@/features/apporteurs-reseau/registre-presentation";
import {
  LIBELLE_RESERVATION_ECHUE,
  LIMITE_PROPOSITIONS,
  type PropositionVue,
  type ReservationOuverteVue,
} from "@/features/apporteurs-reseau/requetes-console";
import { heureConsole } from "@/features/apporteurs-reseau/statut-rendez-vous";
import { dayKeyInParis, toParisLocalInput } from "@/lib/calendar-grid";

import { SectionComplements } from "../_completer/SectionComplements";
import {
  DetailsDeLaPresentation,
  GestesDeLaPresentation,
  statutDeLaPresentation,
} from "../_communs/presentation";
import { constatAffiche, REGISTRE_PAS_VERIFIE } from "../_communs/registre";
import { feuille, joursDepuis } from "./commun";
import { EnTete } from "./EnTete";

const ONGLETS: ReadonlyArray<{ cle: OngletPresentations; libelle: string }> = [
  { cle: "a-traiter", libelle: "À traiter" },
  { cle: "protegees", libelle: MOTS_RESEAU.reserveesEtConfirmees },
  { cle: "toutes", libelle: "Toutes" },
];

/** Au-delà, la présentation est en retard (liseré brique), comme dans la jauge d'ancienneté. */
const DELAI_JOURS = 3;

export interface VuePresentationsProps {
  base: string;
  baseAdmin: string;
  onglet: OngletPresentations;
  gardeFiltre: string;
  siren: string | null | undefined;
  curseur: string | undefined;
  curseurRefuse: boolean;
  rattrapage: boolean;
  maintenant: Date;
  voitPii: boolean;
  peutAgir: boolean;
  administrateur: boolean;
  validationActive: boolean;
  comptes: Record<OngletPresentations, number>;
  page: {
    lignes: PresentationVue[];
    suite: boolean;
    curseurSuivant: string | null;
  };
  apporteurs: Array<{ id: string; nom: string }>;
  propositions: ReadonlyArray<PropositionVue>;
  reservationsOuvertes: ReadonlyArray<ReservationOuverteVue>;
  complements: ComplementsATraiter | null;
  nonTransmis: ComplementNonTransmis[];
  opposees: ReadonlySet<string>;
  commissions: ReadonlyMap<string, ReadonlyArray<CommissionDeLaPresentation>>;
  retablissables: ReadonlySet<string>;
  reservations: ReadonlyMap<string, { reserveeJusquAt: Date | null }>;
  parRendezVous: ReadonlySet<string>;
  emails: ReadonlyMap<string, EmailsDEntite> | null;
  peutMarquer: boolean;
  retourPrestation: { ok: boolean; message: string } | null;
  signalements: ReadonlyMap<string, string[]>;
  registres: ReadonlyMap<string, ConstatRegistre>;
}

export function VuePresentationsDessin(v: VuePresentationsProps) {
  const lignes = v.page.lignes;
  const listeATraiter = v.onglet === "a-traiter";
  // À examiner, illisibles et validés non rangés dans le CRM : tous attendent un geste.
  const nbComplements = v.complements
    ? v.complements.lignes.length + v.complements.illisibles.length + v.nonTransmis.length
    : 0;
  return (
    <FournisseurConfirmation onglet={v.onglet} className="flex flex-col gap-5">
      <EnTete
        titre="Entreprises présentées"
        geste={
          v.peutAgir ? (
            v.rattrapage ? (
              <AdminButton variant="secondary" href={`${v.base}?onglet=${v.onglet}`}>
                Fermer le rattrapage
              </AdminButton>
            ) : (
              <AdminButton variant="secondary" href={`${v.base}?onglet=${v.onglet}&rattrapage=1`}>
                <Plus size={18} aria-hidden="true" /> Rattraper une déclaration
              </AdminButton>
            )
          ) : null
        }
      />

      {v.retourPrestation ? (
        <p
          role={v.retourPrestation.ok ? "status" : "alert"}
          className={
            v.retourPrestation.ok
              ? "admin-alert admin-alert-success"
              : "admin-alert admin-alert-error"
          }
        >
          {v.retourPrestation.message.slice(0, 300)}
        </p>
      ) : null}

      {v.peutAgir && v.rattrapage ? (
        <Carte aria-label="Rattraper une déclaration">
          <h2 className="mb-3">Rattraper une déclaration (formulaire non enregistré)</h2>
          <NouvellePresentationForm apporteurs={v.apporteurs} />
        </Carte>
      ) : null}

      <ZoneConfirmation />

      {/* Un rendez-vous à valider passe devant la liste, comme à l'écran actuel. */}
      {v.validationActive && v.propositions.length > 0 ? <RendezVousProposes v={v} /> : null}

      <AdminFilterTabs
        current={v.onglet}
        options={ONGLETS.map((o) => ({
          value: o.cle,
          label: o.libelle,
          href: `${v.base}?onglet=${o.cle}${v.gardeFiltre}`,
          count: v.comptes[o.cle],
        }))}
      />

      {v.curseurRefuse ? (
        <p role="status" className="doux">
          Le lien de page n&apos;est plus valable : la liste repart du début.
        </p>
      ) : null}

      {v.siren ? (
        <p className="flex flex-wrap items-center gap-3 text-[15px]">
          <span>Entreprise filtrée : SIREN {v.siren.replace(/(\d{3})(?=\d)/g, "$1 ")}</span>
          <Link href={`${v.base}?onglet=${v.onglet}`} className="underline">
            Voir toutes les entreprises
          </Link>
        </p>
      ) : null}

      {lignes.length === 0 ? (
        <p className="doux">
          {v.siren ? "Aucune présentation pour ce SIREN dans cet onglet." : "Rien ici."}
        </p>
      ) : listeATraiter ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {lignes.map((p, i) => (
            <li key={p.id} className="flex">
              <CarteATraiter v={v} p={p} premiere={i === 0} />
            </li>
          ))}
        </ul>
      ) : (
        <ListeLignes nom="Présentations">
          {lignes.map((p) => (
            <LigneDeListe key={p.id} v={v} p={p} />
          ))}
        </ListeLignes>
      )}

      {v.page.suite || v.curseur ? (
        <SuiteDeLaListe
          affichees={lignes.length}
          total={v.comptes[v.onglet]}
          suite={v.page.suite}
          hrefSuite={
            v.page.curseurSuivant
              ? `${v.base}?onglet=${v.onglet}${v.gardeFiltre}&curseur=${encodeURIComponent(v.page.curseurSuivant)}`
              : null
          }
          hrefDebut={v.curseur ? `${v.base}?onglet=${v.onglet}${v.gardeFiltre}` : undefined}
        />
      ) : null}

      {v.validationActive && v.propositions.length === 0 ? <RendezVousProposes v={v} /> : null}

      {v.complements ? (
        <Repli
          icone={FilePen}
          titre="Compléments proposés"
          bout={
            <AdminBadge tone={nbComplements > 0 ? "warning" : "neutral"}>
              {nbComplements}
            </AdminBadge>
          }
          ouvert={nbComplements > 0}
        >
          <SectionComplements aTraiter={v.complements} nonTransmis={v.nonTransmis} />
        </Repli>
      ) : null}
    </FournisseurConfirmation>
  );
}

/** Ce qu'on lit d'une présentation en détail : la fiche, les signalements, la prestation, le courrier. */
function Details({ v, p }: { v: VuePresentationsProps; p: PresentationVue }) {
  const emails = v.emails?.get(p.id) ?? null;
  return (
    <>
      <DetailsDeLaPresentation
        p={p}
        voitPii={v.voitPii}
        reserveeJusquAt={v.reservations.get(p.id)?.reserveeJusquAt ?? null}
      />
      <PrestationFiche
        commissions={v.commissions.get(p.id) ?? []}
        peutMarquer={v.peutMarquer}
        onglet={v.onglet}
        aujourdhui={dayKeyInParis(v.maintenant)}
      />
      {!v.peutAgir && p.note ? <p className="text-[15px]">Note : {p.note}</p> : null}
      {emails ? (
        <EmailsEnvoyesDeLaFiche
          titre="E-mails envoyés"
          emails={emails.emails}
          base={v.baseAdmin}
          adresses={emails.adresses}
          tronque={emails.tronque}
          panne={emails.panne}
          libelleGabarit={libelleGabaritApporteur}
        />
      ) : null}
    </>
  );
}

function Opposee() {
  return (
    <p className="flex flex-wrap items-center gap-2 text-[15px]">
      <AdminBadge tone="destructive">Personne opposée</AdminBadge>
      Aucun e-mail vers l&apos;entreprise. À l&apos;apporteur, dites seulement la catégorie du refus
      : le registre d&apos;opposition.
    </p>
  );
}

function Signalements({ v, p }: { v: VuePresentationsProps; p: PresentationVue }) {
  const liste = v.signalements.get(p.id) ?? [];
  const registre = constatAffiche(v.registres.get(p.id)?.etat);
  if (liste.length === 0 && !registre.alerte && !registre.pasVerifie)
    return <p className="doux">Rien de connu sur cet établissement</p>;
  return (
    <div className="flex flex-col items-start gap-2">
      {registre.alerte ? <AdminBadge tone="destructive">{registre.alerte}</AdminBadge> : null}
      {registre.pasVerifie ? <AdminBadge tone="neutral">{REGISTRE_PAS_VERIFIE}</AdminBadge> : null}
      {liste.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {liste.map((s) => (
            <li
              key={s}
              className="flex items-start gap-3 text-[16px] font-semibold text-[color:var(--cd-brique-fonce)]"
            >
              <CircleAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              {s}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Repondre({
  v,
  p,
  premiere,
}: {
  v: VuePresentationsProps;
  p: PresentationVue;
  premiere: boolean;
}) {
  if (!v.peutAgir || !p.aTraiter) return null;
  return (
    <TiroirDeclencheur
      declencheur={{
        type: "bouton",
        libelle: "Répondre",
        variante: premiere ? "principal" : "secondaire",
        plein: true,
        nom: `Répondre à ${p.denomination}`,
      }}
      titre={
        <>
          <Avatar nom={p.denomination} entreprise />
          {p.denomination}
        </>
      }
    >
      <ReponsePresentation
        id={p.id}
        nomFamilleSuggere={p.personneNomFamille ?? nomFamilleDe(p.personneNom)}
        entreprise={p.denomination}
        opposee={v.opposees.has(p.id)}
      />
    </TiroirDeclencheur>
  );
}

function CarteATraiter({
  v,
  p,
  premiere,
}: {
  v: VuePresentationsProps;
  p: PresentationVue;
  premiere: boolean;
}) {
  const jours = joursDepuis(p.recueAt, v.maintenant);
  return (
    <Carte
      comme="article"
      lisere={jours > DELAI_JOURS ? "brique" : "ambre"}
      className="flex w-full flex-col gap-3"
    >
      <div className="flex items-center gap-3">
        <Avatar nom={p.denomination} entreprise taille={52} />
        <div className="flex-1 [overflow-wrap:anywhere]">
          <h2>{p.denomination}</h2>
          <p className="doux">
            {p.siren} · reçu le {heureConsole(p.recueAt)}
          </p>
        </div>
        <Avatar nom={p.apporteur} />
      </div>
      <p className="doux">Présentée par {p.apporteur}</p>
      <Anciennete jours={jours} delai={DELAI_JOURS} />
      <p className="flex items-center gap-3">
        <User
          size={18}
          aria-hidden="true"
          className="shrink-0 text-[color:var(--cd-brique-fonce)]"
        />
        {p.personneNom}
        {p.personneFonction ? `, ${p.personneFonction}` : ""}
      </p>
      {p.besoin ? (
        <p className="flex items-center gap-3">
          <Target
            size={18}
            aria-hidden="true"
            className="shrink-0 text-[color:var(--cd-brique-fonce)]"
          />
          {p.besoin}
        </p>
      ) : null}
      {v.opposees.has(p.id) ? <Opposee /> : null}
      <Signalements v={v} p={p} />
      <div className="mt-auto flex flex-col gap-3">
        <Repondre v={v} p={p} premiere={premiere} />
        <Repli titre="Toute la fiche">
          <div className="flex flex-col gap-3">
            <Details v={v} p={p} />
          </div>
        </Repli>
      </div>
    </Carte>
  );
}

function LigneDeListe({ v, p }: { v: VuePresentationsProps; p: PresentationVue }) {
  const statut = statutDeLaPresentation(p);
  const reservee = v.reservations.get(p.id)?.reserveeJusquAt ?? null;
  const borne =
    p.statut === "confirmee" ? p.protegeeJusquAt : p.statut === "reservee" ? reservee : null;
  // La pastille dit déjà « Déjà connue » ou « Hors champ » : seule la date s'ajoute.
  const bout = borne ? dateCourte(borne) : null;
  return (
    <TiroirDeclencheur
      retour={v.retourPrestation}
      declencheur={{
        type: "ligne",
        debut: <Avatar nom={p.denomination} entreprise />,
        titre: p.denomination,
        sous: p.apporteur,
        bout: (
          <span className="flex items-center gap-3">
            <AdminBadge tone={statut.ton}>{statut.libelle}</AdminBadge>
            {bout ? <span className="font-bold">{bout}</span> : null}
          </span>
        ),
      }}
      titre={
        <>
          <Avatar nom={p.denomination} entreprise />
          {p.denomination}
        </>
      }
    >
      <Carte>
        <Couples
          couples={[
            ...(borne
              ? ([
                  [
                    p.statut === "confirmee" ? "Protégée jusqu'au" : "Réservée jusqu'au",
                    dateCourte(borne),
                  ],
                ] as const)
              : []),
            ["Par", p.apporteur],
            ["SIREN", p.siren.replace(/(\d{3})(?=\d)/g, "$1 ")],
            ["Reçu le", heureConsole(p.recueAt)],
          ]}
        />
      </Carte>
      {v.opposees.has(p.id) ? <Opposee /> : null}
      {p.aTraiter ? <Signalements v={v} p={p} /> : null}
      <Repondre v={v} p={p} premiere />
      <Repli titre="Toute la fiche">
        <div className="flex flex-col gap-3">
          <Details v={v} p={p} />
        </div>
      </Repli>
      {v.peutAgir && !p.aTraiter ? (
        <GestesDeLaPresentation
          p={p}
          parRendezVous={v.parRendezVous.has(p.id)}
          peutRendreDisponible={v.retablissables.has(p.id)}
          aujourdhui={dayKeyInParis(v.maintenant)}
          separes
        />
      ) : null}
    </TiroirDeclencheur>
  );
}

function RendezVousProposes({ v }: { v: VuePresentationsProps }) {
  const aujourdhuiLocal = toParisLocalInput(v.maintenant);
  return (
    <section aria-label="Rendez-vous proposés" className="flex flex-col gap-3">
      <h2>Rendez-vous proposés{v.propositions.length > 0 ? ` (${v.propositions.length})` : ""}</h2>
      <p className="doux">
        L&apos;outil propose, vous validez : rien n&apos;est validé tant que vous n&apos;avez pas
        cliqué « Il a eu lieu ».
      </p>
      {v.propositions.length >= LIMITE_PROPOSITIONS ? (
        <p role="status" className="text-[15px]">
          Liste tronquée à {LIMITE_PROPOSITIONS} propositions : traitez les plus anciennes pour voir
          les suivantes.
        </p>
      ) : null}
      {v.propositions.length === 0 ? (
        <p className="doux">Aucun rendez-vous à examiner.</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {v.propositions.map((r) => (
            <Carte comme="li" key={r.id} className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <FeuilleDate {...feuille(r.rendezVousAt ?? r.prisAt)} />
                <div className="flex-1 [overflow-wrap:anywhere]">
                  <h3 className="text-[18px] font-bold">{r.denomination}</h3>
                  <p className="doux">
                    {r.siren} · saisie par {r.apporteur} le {heureConsole(r.recueAt)}
                  </p>
                </div>
                <Avatar nom={r.apporteur} />
              </div>
              <p className="text-[15px]">
                Rendez-vous pris le {heureConsole(r.prisAt)}
                {r.rendezVousAt
                  ? `, prévu le ${heureConsole(r.rendezVousAt)}${r.tenuPasse ? "" : " (pas encore passé)"}`
                  : ", date non connue"}
                . {r.motifLibelle}.
                {r.apporteurCite ? " La personne a cité un apporteur d'affaires." : ""}
              </p>
              {v.administrateur ? (
                <ActionsProposition
                  id={r.id}
                  dateTenueConnue={!!r.rendezVousAt}
                  nonTenu={r.nonTenu}
                  rencontre={r.rendezVousCle.startsWith("rencontre:")}
                  prisLocal={toParisLocalInput(r.prisAt)}
                  aujourdhuiLocal={aujourdhuiLocal}
                />
              ) : null}
            </Carte>
          ))}
        </ul>
      )}
      {v.administrateur ? (
        <div>
          <TiroirDeclencheur
            declencheur={{ type: "bouton", libelle: "Saisir un rendez-vous…", variante: "discret" }}
            titre="Saisir un rendez-vous"
          >
            <p className="doux">
              Téléphone, sur place, ou annulé par Axion-IA.com. L&apos;entreprise n&apos;est pas
              dans la liste parce qu&apos;elle est déjà confirmée&nbsp;? Si le rendez-vous a eu lieu
              avant la confirmation, créez la rencontre sur la fiche du client (avec son
              SIREN)&nbsp;: l&apos;équipe est alertée si la date de fin est à corriger. S&apos;il a
              été pris avant mais se tient après, prévenez l&apos;équipe technique.
            </p>
            <SaisirRendezVous
              aujourdhuiLocal={aujourdhuiLocal}
              entreprises={v.reservationsOuvertes.map((e) => ({
                id: e.presentationId,
                libelle: `${e.denomination} (${e.apporteur}, saisie du ${dateCourte(e.recueAt)})${
                  e.echueAt ? ` — ${LIBELLE_RESERVATION_ECHUE(dateCourte(e.echueAt))}` : ""
                }`,
              }))}
            />
          </TiroirDeclencheur>
        </div>
      ) : null}
    </section>
  );
}
