/**
 * Formateurs freelance › Missions (lot L11d, écran W-6 de la maquette 6).
 *
 * Les missions des formateurs indépendants, groupées par « qui doit agir » :
 * Vous · Le formateur · Le client · Rien à faire. Filtre « Vous » par défaut,
 * sur 30 jours. Une ligne = la formation, la date, le formateur, l'étape, UN
 * bouton. Même calcul que le moteur des missions (`etapeMission`).
 *
 * 🔑 Interrupteur `formateurs.missions_console` coupé : l'écran « pas encore ouvert » le nomme.
 * Rôles du dossier candidat seulement (la page nomme des formateurs).
 */

import Link from "next/link";

import { EcranPasEncoreOuvert } from "@/components/admin/qualiopi/EcranPasEncoreOuvert";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { INTERRUPTEURS_SIGNATURE } from "@/server/qualiopi/formateurs-independants/interrupteurs";
import { gardePage } from "@/server/auth/garde-page";
import { peutOuvrirDossierCandidat } from "@/server/auth/habilitations";
import { interrupteurAllume } from "@/server/qualiopi/formateurs-independants/interrupteur-allume";
import {
  lireMissionsConsole,
  type LigneMission,
} from "@/server/qualiopi/formateurs-independants/missions-console";
import type { QuiAgit } from "@/server/qualiopi/formateurs-independants/etape-mission";
import { peutEngager } from "@/server/auth/habilitations";
import {
  aucuneIndemniteDueFormAction,
  ecrireIndemniteAnnulationFormAction,
  indemniteALaMainFormAction,
  remettreEmailIndemniteFormAction,
} from "@/server/actions/qualiopi/indemnite-annulation";
import { instantParis } from "@/server/qualiopi/formateurs-independants/argent/dates";
import { ContresignerLotButton } from "@/components/admin/qualiopi/ContresignerLotButton";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { mentionContresignatureLot } from "@/server/qualiopi/documents/signature/mention-contresignature";
import { estContresignable } from "@/server/qualiopi/documents/signature/contresignables";
import { peutSignerPourOrganisme } from "@/server/qualiopi/documents/signature/garde-engagement";
import { listerPiecesEnAttente } from "@/server/qualiopi/documents/signature/pieces-en-attente";
import {
  apercuDecisionIndemnite,
  lireMissionsAIndemniser,
  type MissionAIndemniser,
} from "@/server/qualiopi/formateurs-independants/paiement/indemnite-annulation-base";
import {
  lireEmailsARemettre,
  type EmailARemettre,
} from "@/server/qualiopi/formateurs-independants/paiement/emails-indemnite";
import { saisieParis } from "@/server/qualiopi/formateurs-independants/paiement/instant-annulation";
import type { ApercuIndemnite } from "@/server/qualiopi/formateurs-independants/paiement/indemnite-annulation-decision";
import { montantEnTexte } from "@/server/qualiopi/formateurs-independants/paiement/virement-fait-envoi";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{
    qui?: string;
    tout?: string;
    ok?: string;
    erreur?: string;
    /** Aperçu de l'indemnité demandé pour CETTE mission, à l'instant saisi. */
    apercu?: string;
    annuleeA?: string;
    parAxion?: string;
  }>;
}

const ONGLETS: ReadonlyArray<{ cle: QuiAgit; libelle: string }> = [
  { cle: "vous", libelle: "Vous" },
  { cle: "formateur", libelle: "Le formateur" },
  { cle: "client", libelle: "Le client" },
  { cle: "rien", libelle: "Rien à faire" },
];

const BOUTON: Readonly<Record<QuiAgit, string>> = {
  vous: "Ouvrir",
  formateur: "Voir",
  client: "Voir",
  rien: "Voir",
};

const JOUR = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

const TRENTE_JOURS_MS = 30 * 24 * 60 * 60 * 1000;

export default async function MissionsFormateursPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  if (!peutOuvrirDossierCandidat(acces.role)) {
    return (
      <AccesRefuse
        motif="Cette page nomme des formateurs : elle est réservée aux rôles qui ouvrent leur dossier."
        retourHref={`/${locale}/${adminPrefix}`}
      />
    );
  }
  if (!(await interrupteurAllume("missions_console"))) {
    return (
      <EcranPasEncoreOuvert
        titre="Missions"
        interrupteurs={[INTERRUPTEURS_SIGNATURE.missions_console.libelle]}
        base={`/${locale}/${adminPrefix}`}
      />
    );
  }

  const sp = await searchParams;
  const qui: QuiAgit = ONGLETS.some((o) => o.cle === sp.qui) ? (sp.qui as QuiAgit) : "vous";
  const tout = sp.tout === "1";
  const maintenant = new Date();
  const lignes = await lireMissionsConsole(maintenant);
  const horizon = maintenant.getTime() + TRENTE_JOURS_MS;
  const visibles = lignes.filter(
    (l) => l.quiAgit === qui && (tout || qui !== "vous" || l.dateDebut.getTime() <= horizon),
  );
  const base = `/${locale}/${adminPrefix}`;
  const compte = (c: QuiAgit) => lignes.filter((l) => l.quiAgit === c).length;
  // Lot D (M11), L8-5 — missions fermées : la décision d'indemnité.
  const paie = peutEngager(acces.role, "remunerer_formateur");
  // `null` : lecture en échec, dit à l'écran (jamais une liste vide à sa place).
  const lus = paie ? await lireMissionsAIndemniser().catch(() => null) : [];
  const aRemettre = paie ? await lireEmailsARemettre(maintenant).catch(() => null) : [];
  const aIndemniser = lus ?? [];
  // L'aperçu se calcule à l'instant SAISI quand l'administrateur l'a demandé
  // (défaut 3 de la relecture lot D), sinon à l'instant proposé.
  const saisies = aIndemniser.map((m) => saisieDemandee(sp, m));
  const apercus = await Promise.all(
    saisies.map((v, i) =>
      v === null
        ? null
        : apercuDecisionIndemnite({
            missionId: aIndemniser[i]!.missionId,
            annuleeA: v.annuleeA,
            parAxion: v.parAxion,
          }).catch(() => null),
    ),
  );

  // Lot D2 (M8, S-UX-14) — lettres de mission et contrats-cadres que seul
  // l'organisme doit encore signer : contresignature groupée, une preuve par pièce
  // (`contresignerParLotAction`, mêmes gardes que la page « À traiter »).
  const aContresigner = peutSignerPourOrganisme(acces.role)
    ? (await listerPiecesEnAttente().catch(() => [])).filter(
        (x) =>
          (x.type === "lettre_mission" || x.type === "contrat_sous_traitance") &&
          x.statutSignature === "partielle" &&
          estContresignable(
            x.type,
            x.signatures.map((sig) => sig.partie),
          ),
      )
    : [];
  const mentionLot =
    aContresigner.length === 0
      ? null
      : mentionContresignatureLot(aContresigner, (await getOrganismeIdentite()).raisonSociale);

  return (
    <div className="mx-auto max-w-5xl space-y-[var(--space-admin-5)] p-[var(--space-admin-6)]">
      <h1 className="text-[length:var(--text-admin-xl)] font-semibold text-[color:var(--color-admin-fg)]">
        Missions
      </h1>
      {sp.ok !== undefined && (
        <div className="admin-alert admin-alert-success" role="status">
          {sp.ok}
        </div>
      )}
      {sp.erreur !== undefined && (
        <div className="admin-alert admin-alert-error" role="alert">
          {sp.erreur}
        </div>
      )}
      {aContresigner.length > 0 && (
        <section className="space-y-[var(--space-admin-2)]" aria-labelledby="contresigner">
          <h2 id="contresigner" className="text-[length:var(--text-admin-lg)] font-semibold">
            Lettres et contrats à contresigner ({aContresigner.length})
          </h2>
          <ContresignerLotButton ids={aContresigner.map((x) => x.id)} mention={mentionLot} />
        </section>
      )}
      {(lus === null || aRemettre === null) && (
        <div className="admin-alert admin-alert-error" role="alert">
          Les indemnités d&apos;annulation n&apos;ont pas pu être lues : rechargez la page. Des
          décisions peuvent attendre.
        </div>
      )}
      {aRemettre !== null && aRemettre.length > 0 && (
        <section className="space-y-[var(--space-admin-2)]" aria-labelledby="emails-indemnite">
          <h2 id="emails-indemnite" className="text-[length:var(--text-admin-lg)] font-semibold">
            E-mails d&apos;indemnité non partis
          </h2>
          {aRemettre.map((e) => (
            <EmailNonParti
              key={e.missionId}
              email={e}
              retour={`${base}/qualiopi/formateurs/missions`}
            />
          ))}
        </section>
      )}
      {aIndemniser.length > 0 && (
        <section className="space-y-[var(--space-admin-3)]" aria-labelledby="indemnites">
          <h2 id="indemnites" className="text-[length:var(--text-admin-lg)] font-semibold">
            Missions fermées : indemnité d&apos;annulation à décider
          </h2>
          {aIndemniser.map((m, i) => (
            <div key={m.missionId} className="space-y-[var(--space-admin-2)]">
              <DecisionIndemnite
                mission={m}
                saisie={saisies[i] ?? null}
                apercu={apercus[i] ?? null}
                retour={`${base}/qualiopi/formateurs/missions`}
              />
              <IndemniteALaMain mission={m} retour={`${base}/qualiopi/formateurs/missions`} />
              <AucuneIndemnite mission={m} retour={`${base}/qualiopi/formateurs/missions`} />
            </div>
          ))}
        </section>
      )}
      <nav className="flex flex-wrap gap-[var(--space-admin-2)]" aria-label="Qui doit agir">
        {ONGLETS.map((o) => (
          <Link
            key={o.cle}
            href={`${base}/qualiopi/formateurs/missions?qui=${o.cle}`}
            aria-current={o.cle === qui ? "page" : undefined}
            className={
              o.cle === qui
                ? "admin-button min-h-[40px]"
                : "min-h-[40px] rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]"
            }
          >
            {o.libelle} ({compte(o.cle)})
          </Link>
        ))}
      </nav>
      {qui === "vous" && !tout ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Les 30 prochains jours.{" "}
          <Link href={`${base}/qualiopi/formateurs/missions?qui=vous&tout=1`} className="underline">
            Tout afficher
          </Link>
        </p>
      ) : null}
      {visibles.length === 0 ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Rien ici.
        </p>
      ) : (
        <ul className="divide-y divide-[color:var(--color-admin-border)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
          {visibles.map((l) => (
            <Ligne key={l.missionId} ligne={l} base={base} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Ligne({ ligne: l, base }: { ligne: LigneMission; base: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-[var(--space-admin-3)] p-[var(--space-admin-4)]">
      <div>
        <p className="text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg)]">
          {l.intitule} · {JOUR.format(l.dateDebut)} · {l.formateur}
        </p>
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          {l.libelle} · {l.numero}
        </p>
      </div>
      <Link
        href={`${base}/qualiopi/sessions/${l.sessionId}#formateur`}
        className="admin-button min-h-[40px]"
      >
        {BOUTON[l.quiAgit]}
      </Link>
    </li>
  );
}

interface SaisieIndemnite {
  readonly brut: string;
  readonly annuleeA: Date;
  readonly parAxion: boolean;
}

/** Les valeurs dont l'aperçu est affiché : celles demandées, sinon la proposition. */
function saisieDemandee(
  sp: { apercu?: string; annuleeA?: string; parAxion?: string },
  m: MissionAIndemniser,
): SaisieIndemnite | null {
  if (sp.apercu === m.missionId) {
    const lu = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(sp.annuleeA ?? "");
    if (lu !== null) {
      try {
        // Saisie inchangée : l'instant exact proposé, comme à l'écriture.
        const propose = m.annuleeAProposee;
        return {
          brut: lu[0],
          annuleeA:
            propose !== null && saisieParis(propose) === lu[0]
              ? propose
              : instantParis(lu[1]!, lu[2]!),
          parAxion: sp.parAxion === "oui",
        };
      } catch {
        return null;
      }
    }
    return null;
  }
  if (m.annuleeAProposee === null) return null;
  return {
    brut: saisieParis(m.annuleeAProposee),
    annuleeA: m.annuleeAProposee,
    parAxion: true,
  };
}

function DecisionIndemnite({
  mission: m,
  saisie,
  apercu,
  retour,
}: {
  mission: MissionAIndemniser;
  saisie: SaisieIndemnite | null;
  apercu: ApercuIndemnite | null;
  retour: string;
}) {
  if (m.aTraiterALaMain) {
    return (
      <p
        id={`indemnite-${m.missionId}`}
        className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] text-[length:var(--text-admin-sm)]"
      >
        <strong>
          {m.intitule} · {m.numero} · {m.formateur}
        </strong>
        <br />
        Honoraires ou régime de TVA non figés sur cette mission : l&apos;indemnité est à traiter à
        la main (ci-dessous).
      </p>
    );
  }
  const champ = `annulee-${m.missionId}`;
  const htVu = apercu === null ? null : apercu.indemnite.due ? apercu.totaux.totalHtCents : 0;
  return (
    <form
      id={`indemnite-${m.missionId}`}
      action={ecrireIndemniteAnnulationFormAction}
      className="space-y-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)]"
    >
      <input type="hidden" name="retour" value={retour} />
      <input type="hidden" name="missionId" value={m.missionId} />
      {m.annuleeAProposee !== null && (
        <input type="hidden" name="instantPropose" value={m.annuleeAProposee.toISOString()} />
      )}
      {saisie !== null && htVu !== null && (
        <>
          {/* Ce que l'administrateur voit : l'écriture refuse s'il a changé depuis. */}
          <input type="hidden" name="vuAnnuleeA" value={saisie.brut} />
          <input type="hidden" name="vuParAxion" value={saisie.parAxion ? "oui" : "non"} />
          <input type="hidden" name="montantVuHtCents" value={htVu} />
        </>
      )}
      <p className="text-[length:var(--text-admin-sm)] font-semibold">
        {m.intitule} · {m.numero} · {m.formateur}
      </p>
      {apercu !== null && saisie !== null && (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          {`Aperçu pour une annulation le ${saisie.brut.replace("T", " à ")}${saisie.parAxion ? "" : ", hors du fait d'Axion"} : `}
          {apercu.refus !== null
            ? `refusé : cet instant précède une demi-journée contresignée par le formateur (début le ${apercu.debutDerniereSignee?.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }) ?? "—"}). Elle a eu lieu et se paie par son relevé : saisissez l'instant réel de l'annulation.`
            : apercu.indemnite.due
              ? `${apercu.demiJourneesAnnulees} demi-journée(s) annulée(s), ${montantEnTexte(apercu.totaux.totalHtCents)} € HT + ${montantEnTexte(apercu.totaux.tvaCents)} € de TVA = ${montantEnTexte(apercu.totaux.totalTtcCents)} € TTC, à régler avant le ${new Date(`${apercu.indemnite.echeance}T12:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}.`
              : "aucune indemnité due (annulation à plus de 72 heures, pas du fait d'Axion, ou aucune demi-journée annulée)."}
        </p>
      )}
      <label htmlFor={champ} className="admin-label">
        Annulée par Axion le (heure de Paris)
      </label>
      <input
        id={champ}
        type="datetime-local"
        name="annuleeA"
        required
        defaultValue={saisie?.brut}
        className="admin-input"
      />
      <label className="flex items-center gap-[var(--space-admin-2)]">
        <input
          type="checkbox"
          name="parAxion"
          value="oui"
          defaultChecked={saisie?.parAxion ?? true}
        />
        L&apos;annulation vient d&apos;Axion (un désistement du formateur n&apos;ouvre aucun droit)
      </label>
      <button
        type="submit"
        name="etape"
        value="apercu"
        formNoValidate
        className="admin-button-secondary min-h-[40px]"
      >
        Voir l&apos;aperçu à cet instant
      </button>
      <label className="flex items-center gap-[var(--space-admin-2)]">
        <input type="checkbox" name="confirmer" value="oui" required />
        Je décide d&apos;écrire l&apos;indemnité de l&apos;aperçu ci-dessus (50 % des demi-journées
        annulées, hors forfait)
      </label>
      <button type="submit" className="admin-button min-h-[40px]">
        Écrire l&apos;indemnité d&apos;annulation
      </button>
    </form>
  );
}

/** L8-5 — écarter l'indemnité (force majeure, par exemple) : motif obligatoire. */
function AucuneIndemnite({ mission: m, retour }: { mission: MissionAIndemniser; retour: string }) {
  const champ = `motif-${m.missionId}`;
  return (
    <form
      action={aucuneIndemniteDueFormAction}
      className="flex flex-wrap items-end gap-[var(--space-admin-2)] px-[var(--space-admin-4)]"
    >
      <input type="hidden" name="retour" value={retour} />
      <input type="hidden" name="missionId" value={m.missionId} />
      <label htmlFor={champ} className="admin-label">
        Motif, si aucune indemnité n&apos;est due
      </label>
      <input
        id={champ}
        name="motif"
        required
        minLength={3}
        maxLength={500}
        className="admin-input"
      />
      <button type="submit" className="admin-button-secondary min-h-[40px]">
        Aucune indemnité due
      </button>
    </form>
  );
}

/** L8-5 — l'outil ne peut pas écrire l'indemnité : montant et référence au journal. */
function IndemniteALaMain({ mission: m, retour }: { mission: MissionAIndemniser; retour: string }) {
  const montant = `montant-${m.missionId}`;
  const reference = `reference-${m.missionId}`;
  return (
    <form
      action={indemniteALaMainFormAction}
      className="flex flex-wrap items-end gap-[var(--space-admin-2)] px-[var(--space-admin-4)]"
    >
      <input type="hidden" name="retour" value={retour} />
      <input type="hidden" name="missionId" value={m.missionId} />
      <p className="w-full text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Si l&apos;indemnité se règle hors de l&apos;outil (honoraires ou TVA non figés, relevé du
        mois déjà validé, journées introuvables) : cette sortie ne crée AUCUNE ligne à payer.
      </p>
      <label htmlFor={montant} className="admin-label">
        Montant réglé TTC (€)
      </label>
      <input id={montant} name="montant" required inputMode="decimal" className="admin-input" />
      <label htmlFor={reference} className="admin-label">
        Référence ou motif
      </label>
      <input
        id={reference}
        name="reference"
        required
        minLength={3}
        maxLength={500}
        className="admin-input"
      />
      <button type="submit" className="admin-button-secondary min-h-[40px]">
        Indemnité traitée à la main
      </button>
    </form>
  );
}

/** L8-5 — un e-mail d'indemnité qui n'est pas parti : le remettre en file. */
function EmailNonParti({ email: e, retour }: { email: EmailARemettre; retour: string }) {
  return (
    <form
      action={remettreEmailIndemniteFormAction}
      className="flex flex-wrap items-center gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] text-[length:var(--text-admin-sm)]"
    >
      <input type="hidden" name="retour" value={retour} />
      <input type="hidden" name="missionId" value={e.missionId} />
      <span>
        <strong>
          {e.intitule} · {e.numero} · {e.formateur}
        </strong>
        <br />
        {e.sorte === "promesse"
          ? "L'e-mail annonçant l'indemnité n'est pas dans la file à valider. Une fois son texte validé, remettez-le."
          : "L'e-mail sans indemnité n'est pas parti."}
      </span>
      <button type="submit" className="admin-button-secondary min-h-[40px]">
        {e.sorte === "promesse" ? "Remettre dans la file à valider" : "Renvoyer"}
      </button>
    </form>
  );
}
