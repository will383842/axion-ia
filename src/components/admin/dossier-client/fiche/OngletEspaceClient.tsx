/**
 * Onglet « Espace client » de la fiche (ADR 0086, lot L5) : qui a accès, les gestes, et ce que
 * l'entreprise n'y verra pas. Composants serveur, sans JavaScript : formulaires et `<details>` natifs.
 *
 * Le droit est jugé AVANT toute lecture ; chaque action le revérifie de son côté.
 */

import Link from "next/link";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { formatDateFrShort, formatTimeFr } from "@/lib/format-date-fr";
import {
  changerAdresseEspaceClientFormAction,
  changerRoleEspaceClientFormAction,
  couperAccesEspaceClientFormAction,
  inviterEspaceClientFormAction,
  renvoyerLienEspaceClientFormAction,
  retirerAccesEspaceClientFormAction,
} from "@/features/dossier-client/fiche/actions-espace-client";
import { peutEngager } from "@/server/auth/habilitations";
import {
  CHOIX_DE_ROLE,
  lireEspaceDeLaFiche,
  lireJournalDeLaFiche,
  type AccesARouvrir,
  type AccesRetire,
  type EspaceDeLaFiche,
  type LigneDuJournal,
  type MembreDeLaListe,
} from "@/server/espace-client/acces/console";
import {
  PARAMETRE_CONFIRMATION,
  personneAConfirmer,
} from "@/server/espace-client/acces/confirmation-adresse";
import {
  lireRapportsEspaceClient,
  type PieceNonRattachee,
  type Rapport,
  type RapportsEspaceClient,
} from "@/server/qualiopi/crm/rapports-espace-client";

import type { ContexteFiche } from "./contexte";

const carteCls = "admin-carte";
const titreCls = "admin-carte-titre";
const texteCls = "text-[length:var(--text-admin-sm)]";
const mutedCls = "text-[color:var(--color-admin-fg-muted)]";
const champCls = "admin-input min-w-0";
const etiquetteCls = `flex min-w-0 flex-col gap-1 ${texteCls}`;
const resumeCls = `cursor-pointer rounded-[var(--radius-admin-sm)] py-[var(--space-admin-2)] ${texteCls} font-medium text-[color:var(--color-admin-accent)] focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none`;
const caseCls = `flex items-start gap-[var(--space-admin-2)] ${texteCls}`;

const AVERTISSEMENT = {
  boite_partagee: "adresse partagée",
  messagerie_personnelle: "adresse personnelle",
} as const;

const ETAT = {
  invitee: { libelle: "Invitée", ton: "warning" },
  active: { libelle: "Active", ton: "success" },
  fermee: { libelle: "Fermée : a quitté l'entreprise", ton: "neutral" },
  sans_adresse: { libelle: "Fermée : adresse à remplacer", ton: "neutral" },
} as const;

/** L'onglet n'existe que pour les rôles qui gèrent les accès. */
export const voitOngletEspaceClient = (role: string): boolean =>
  peutEngager(role, "gerer_espace_client");

export async function ongletEspaceClient(ctx: ContexteFiche): Promise<React.ReactElement | null> {
  if (!voitOngletEspaceClient(ctx.role)) return null;
  const [espace, rapports, journal] = await Promise.all([
    lireEspaceDeLaFiche(ctx.clientId),
    // Une panne des rapports ne cache pas la liste des accès, et ne se lit pas comme « rien ».
    lireRapportsEspaceClient(ctx.clientId).catch(() => null),
    lireJournalDeLaFiche(ctx.clientId).catch(() => null),
  ]);
  return <VueEspaceClient ctx={ctx} espace={espace} rapports={rapports} journal={journal} />;
}

type Contexte = Pick<ContexteFiche, "clientId" | "qBase" | "message" | "erreur" | "sp">;

/** Le rendu, séparé des lectures. */
export function VueEspaceClient({
  ctx,
  espace,
  rapports,
  journal,
}: {
  ctx: Contexte;
  espace: EspaceDeLaFiche;
  rapports: RapportsEspaceClient | null;
  journal: readonly LigneDuJournal[] | null;
}): React.ReactElement {
  const peutInviter = espace.etat === "ouvert" && espace.ficheOuvrable;
  // Rendu tel quel au serveur, qui seul le juge ; une forme inconnue n'affiche rien.
  const sceau = ctx.sp[PARAMETRE_CONFIRMATION];
  return (
    <div>
      {ctx.message !== null ? (
        <p role="status" className={`mb-[var(--space-admin-4)] font-medium ${texteCls}`}>
          {ctx.message}
        </p>
      ) : null}
      {ctx.erreur !== null ? (
        <p
          role="alert"
          className={`mb-[var(--space-admin-4)] font-medium text-[color:var(--color-admin-error)] ${texteCls}`}
        >
          {ctx.erreur}
        </p>
      ) : null}
      <EtatDeLEspace espace={espace} />
      <PersonnesAyantAcces
        clientId={ctx.clientId}
        espace={espace}
        peutInviter={peutInviter}
        sceauPour={(id) => (personneAConfirmer(sceau) === id ? (sceau ?? null) : null)}
      />
      {peutInviter ? <Inviter clientId={ctx.clientId} espace={espace} /> : null}
      {espace.membres.length > 0 ? (
        <CouperTout clientId={ctx.clientId} n={espace.membres.length} />
      ) : null}
      {espace.ficheOuvrable ? <Rapports rapports={rapports} qBase={ctx.qBase} /> : null}
      <Journal lignes={journal} />
    </div>
  );
}

function EtatDeLEspace({ espace }: { espace: EspaceDeLaFiche }): React.ReactElement | null {
  if (!espace.ficheOuvrable) {
    return (
      <Bandeau titre="Pas d'espace client pour cette fiche">
        L&apos;espace est réservé aux entreprises, sur une fiche ni archivée, ni fusionnée dans une
        autre.
      </Bandeau>
    );
  }
  if (espace.etat === "ouvert") return null;
  return (
    <Bandeau titre="L'espace client est fermé">
      {espace.etat === "essai"
        ? "Il est à l'essai sur quelques fiches, pas sur celle-ci : personne ne peut entrer et aucun e-mail ne part."
        : "Personne ne peut entrer et aucun e-mail ne part. Vous pouvez consulter et retirer les accès."}
    </Bandeau>
  );
}

function Bandeau({
  titre,
  children,
}: {
  titre: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="mb-[var(--space-admin-6)]">
      <AdminBloc teinte="gris" titre={titre}>
        <p className={texteCls}>{children}</p>
      </AdminBloc>
    </div>
  );
}

// ── Les personnes ────────────────────────────────────────────────────────────

const derniereVisite = (d: Date | null): string =>
  d === null ? "Jamais connectée" : `Dernière connexion le ${formatDateFrShort(d)}`;

type SceauPour = (membreId: string) => string | null;

function PersonnesAyantAcces({
  clientId,
  espace,
  peutInviter,
  sceauPour,
}: {
  clientId: string;
  espace: EspaceDeLaFiche;
  peutInviter: boolean;
  sceauPour: SceauPour;
}): React.ReactElement {
  return (
    <section className={carteCls} aria-labelledby="espace-client-personnes">
      <h2 id="espace-client-personnes" className={titreCls}>
        Personnes qui ont un accès
      </h2>
      {espace.membres.length === 0 ? (
        <p className={`${texteCls} ${mutedCls}`}>Personne n&apos;a accès pour le moment.</p>
      ) : (
        <ul className="divide-y divide-[color:var(--color-admin-border)]">
          {espace.membres.map((m) => (
            <li key={m.id} className="py-[var(--space-admin-4)] first:pt-0" data-membre={m.id}>
              <Membre clientId={clientId} m={m} peutInviter={peutInviter} sceau={sceauPour(m.id)} />
            </li>
          ))}
        </ul>
      )}
      {espace.aRouvrir.length > 0 ? (
        <ARouvrir
          clientId={clientId}
          personnes={espace.aRouvrir}
          peutInviter={peutInviter}
          sceauPour={sceauPour}
        />
      ) : null}
      {espace.retires.length > 0 ? <AccesRetires retires={espace.retires} /> : null}
    </section>
  );
}

function Membre({
  clientId,
  m,
  peutInviter,
  sceau,
}: {
  clientId: string;
  m: MembreDeLaListe;
  peutInviter: boolean;
  sceau: string | null;
}): React.ReactElement {
  const etat = ETAT[m.etat];
  const cachees = (
    <>
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="membreId" value={m.id} />
    </>
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
        <h3 className={`font-semibold ${texteCls}`}>{m.nom}</h3>
        <AdminBadge tone="outline">{m.roleLibelle}</AdminBadge>
        <AdminBadge tone={etat.ton} dot>
          {etat.libelle}
        </AdminBadge>
        {m.avertissement !== null ? (
          <AdminBadge tone="warning">{AVERTISSEMENT[m.avertissement]}</AdminBadge>
        ) : null}
      </div>
      <p className={`mt-[var(--space-admin-1)] break-words ${texteCls} ${mutedCls}`}>
        {m.email ?? "Adresse retirée de la fiche"} · {derniereVisite(m.derniereConnexionLe)} ·
        Invitée le {formatDateFrShort(m.inviteLe)}
      </p>
      <details className="mt-[var(--space-admin-2)]" open={sceau !== null}>
        <summary className={resumeCls}>
          Modifier l&apos;accès<span className="sr-only"> de {m.nom}</span>
        </summary>
        <div className="mt-[var(--space-admin-3)] grid gap-[var(--space-admin-5)] md:grid-cols-2">
          {m.etat === "fermee" ? null : (
            <>
              <form
                action={changerRoleEspaceClientFormAction}
                className="flex min-w-0 flex-col items-start gap-[var(--space-admin-3)]"
              >
                {cachees}
                <ChampRole defaut={m.role} />
                <AdminButton type="submit" variant="secondary">
                  Changer le rôle
                </AdminButton>
              </form>
              <FormulaireAdresse
                cachees={cachees}
                sceau={sceau}
                invitation={peutInviter ? "au_choix" : "aucune"}
              />
            </>
          )}
          <div className="flex flex-wrap items-start gap-[var(--space-admin-3)] md:col-span-2">
            {peutInviter && (m.etat === "invitee" || m.etat === "active") ? (
              <form action={renvoyerLienEspaceClientFormAction}>
                {cachees}
                <AdminButton type="submit" variant="secondary">
                  Renvoyer un lien
                </AdminButton>
              </form>
            ) : null}
            <form action={retirerAccesEspaceClientFormAction}>
              {cachees}
              <AdminButton type="submit" variant="ghost-danger">
                Retirer l&apos;accès
              </AdminButton>
            </form>
          </div>
        </div>
      </details>
    </>
  );
}

/**
 * Deux saisies, comparées au serveur. La case « j'ai vérifié » n'apparaît qu'après un avertissement, avec le
 * sceau rendu pour cette personne : elle ne se coche donc jamais d'avance.
 */
function FormulaireAdresse({
  cachees,
  sceau,
  invitation,
}: {
  cachees: React.ReactNode;
  sceau: string | null;
  invitation: "au_choix" | "aucune" | "toujours";
}): React.ReactElement {
  return (
    <form
      action={changerAdresseEspaceClientFormAction}
      className="flex min-w-0 flex-col items-start gap-[var(--space-admin-3)]"
    >
      {cachees}
      {(
        [
          ["email", "Nouvelle adresse e-mail"],
          ["emailRepete", "La même adresse, une seconde fois"],
        ] as const
      ).map(([name, libelle]) => (
        <label key={name} className={`${etiquetteCls} w-full`}>
          {libelle}
          <input
            type="email"
            name={name}
            required
            maxLength={254}
            autoComplete="off"
            className={champCls}
          />
        </label>
      ))}
      {sceau === null ? null : (
        <label className={caseCls}>
          <input type="hidden" name="confirmation" value={sceau} />
          <input type="checkbox" name="verifiee" value="oui" required className="mt-1" />
          J&apos;ai vérifié : cette adresse est bien celle de cette personne
        </label>
      )}
      {invitation === "au_choix" ? (
        <label className={caseCls}>
          <input type="checkbox" name="inviter" value="oui" className="mt-1" />
          Envoyer une invitation à cette adresse
        </label>
      ) : null}
      <p className={`text-[length:var(--text-admin-xs)] ${mutedCls}`}>
        {invitation === "toujours"
          ? "Un e-mail part tout de suite, avec un lien personnel."
          : "Son accès actuel est fermé et remplacé. L'adresse de facturation ne change pas."}
      </p>
      <AdminButton type="submit" variant="secondary">
        {invitation === "toujours" ? "Rouvrir l'accès" : "Changer l'adresse"}
      </AdminButton>
    </form>
  );
}

function ChampRole({ defaut }: { defaut: string }): React.ReactElement {
  return (
    <label className={`${etiquetteCls} w-full`}>
      Rôle
      <select name="role" required defaultValue={defaut} className={champCls}>
        {CHOIX_DE_ROLE.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Accès fermé, personne toujours là, plus d'adresse libre sur la fiche : la liste « Inviter » ne la montre pas. */
function ARouvrir({
  clientId,
  personnes,
  peutInviter,
  sceauPour,
}: {
  clientId: string;
  personnes: readonly AccesARouvrir[];
  peutInviter: boolean;
  sceauPour: SceauPour;
}): React.ReactElement {
  return (
    <div className="mt-[var(--space-admin-4)]">
      <h3 className={`font-semibold ${texteCls}`}>Accès fermés, sans adresse sur la fiche</h3>
      <ul className="divide-y divide-[color:var(--color-admin-border)]">
        {personnes.map((p) => (
          <li key={p.id} className="py-[var(--space-admin-3)]">
            <p className={`break-words ${texteCls}`}>
              <span className="font-medium">{p.nom}</span> ({p.roleLibelle})
            </p>
            {peutInviter ? (
              <details open={sceauPour(p.id) !== null}>
                <summary className={resumeCls}>
                  Rouvrir avec une autre adresse<span className="sr-only"> pour {p.nom}</span>
                </summary>
                <div className="mt-[var(--space-admin-3)] md:max-w-md">
                  <FormulaireAdresse
                    cachees={
                      <>
                        <input type="hidden" name="clientId" value={clientId} />
                        <input type="hidden" name="membreId" value={p.id} />
                        <input type="hidden" name="rouvrir" value="oui" />
                      </>
                    }
                    sceau={sceauPour(p.id)}
                    invitation="toujours"
                  />
                </div>
              </details>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AccesRetires({ retires }: { retires: readonly AccesRetire[] }): React.ReactElement {
  return (
    <details className="mt-[var(--space-admin-3)]">
      <summary className={resumeCls}>Accès retirés ({retires.length})</summary>
      <ul className={`mt-[var(--space-admin-2)] space-y-[var(--space-admin-2)] ${texteCls}`}>
        {retires.map((m) => (
          <li key={m.id} className="break-words">
            <span className="font-medium">{m.nom}</span> ({m.roleLibelle}) : {m.motif}, le{" "}
            {formatDateFrShort(m.retireLe)}.{" "}
            <span className={mutedCls}>{derniereVisite(m.derniereConnexionLe)}.</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// ── Inviter ──────────────────────────────────────────────────────────────────

function Inviter({
  clientId,
  espace,
}: {
  clientId: string;
  espace: EspaceDeLaFiche;
}): React.ReactElement {
  const premier = !espace.aUnResponsable;
  return (
    <section className={carteCls} aria-labelledby="espace-client-inviter">
      <h2 id="espace-client-inviter" className={titreCls}>
        {premier ? "Désigner le Responsable" : "Inviter une personne"}
      </h2>
      {espace.invitables.length === 0 ? (
        <p className={`${texteCls} ${mutedCls}`}>
          Aucune autre personne de cette fiche n&apos;a d&apos;adresse e-mail. Ajoutez-la dans
          l&apos;onglet « Personnes ».
        </p>
      ) : (
        <form
          action={inviterEspaceClientFormAction}
          className="grid gap-[var(--space-admin-3)] md:grid-cols-2"
        >
          <input type="hidden" name="clientId" value={clientId} />
          <label className={etiquetteCls}>
            Personne
            <select
              name="adresseId"
              required
              defaultValue={(premier ? espace.propose : null) ?? ""}
              className={champCls}
            >
              <option value="" disabled>
                Choisir…
              </option>
              {espace.invitables.map((p) => (
                <option key={p.adresseId} value={p.adresseId}>
                  {p.nom} · {p.email}
                  {p.avertissement === null ? "" : ` (${AVERTISSEMENT[p.avertissement]})`}
                </option>
              ))}
            </select>
          </label>
          {premier ? (
            <input type="hidden" name="role" value="responsable" />
          ) : (
            <ChampRole defaut="lecteur" />
          )}
          <p className={`text-[length:var(--text-admin-xs)] md:col-span-2 ${mutedCls}`}>
            {premier
              ? "Le Responsable voit tout l'espace de son entreprise. Il lui faut une adresse à son nom."
              : "Un e-mail part tout de suite, avec un lien personnel."}
          </p>
          <div className="md:col-span-2">
            <AdminButton type="submit">
              {premier ? "Désigner et envoyer l'invitation" : "Envoyer l'invitation"}
            </AdminButton>
          </div>
        </form>
      )}
    </section>
  );
}

// ── Couper ───────────────────────────────────────────────────────────────────

function CouperTout({ clientId, n }: { clientId: string; n: number }): React.ReactElement {
  return (
    <section className={carteCls} aria-labelledby="espace-client-couper">
      <h2 id="espace-client-couper" className={titreCls}>
        Couper tous les accès
      </h2>
      <details>
        <summary className={resumeCls}>Couper tous les accès de cette entreprise</summary>
        <form
          action={couperAccesEspaceClientFormAction}
          className="mt-[var(--space-admin-3)] flex flex-col items-start gap-[var(--space-admin-3)]"
        >
          <input type="hidden" name="clientId" value={clientId} />
          <label className={caseCls}>
            <input type="checkbox" name="confirme" value="oui" required className="mt-1" />
            {n > 1
              ? `Je confirme : ces ${n} personnes ne pourront plus entrer, Responsable compris.`
              : "Je confirme : cette personne ne pourra plus entrer."}
          </label>
          <AdminButton type="submit" variant="danger">
            Couper tous les accès
          </AdminButton>
        </form>
      </details>
    </section>
  );
}

// ── Le journal ───────────────────────────────────────────────────────────────

/** Pour l'équipe seulement. `null` : lecture en panne, à ne pas confondre avec un journal vide. */
function Journal({ lignes }: { lignes: readonly LigneDuJournal[] | null }): React.ReactElement {
  return (
    <section className={carteCls} aria-labelledby="espace-client-journal">
      <h2 id="espace-client-journal" className={titreCls}>
        Journal des accès
      </h2>
      {(lignes ?? [])
        .filter((l) => l.aSignaler)
        .map((l) => (
          <p key={l.id} className={`${texteCls} break-words`}>
            <span className="font-medium">Responsable retiré par un autre membre</span> :{" "}
            {l.personne}, par {l.auteur}, le {formatDateFrShort(l.le)}.
          </p>
        ))}
      {lignes === null ? (
        <p role="status" className={texteCls}>
          Lecture impossible pour le moment. Rechargez la page.
        </p>
      ) : lignes.length === 0 ? (
        <p className={`${texteCls} ${mutedCls}`}>Aucun geste enregistré.</p>
      ) : (
        <details>
          <summary className={resumeCls}>
            {lignes.length > 1
              ? `Voir les ${lignes.length} derniers gestes`
              : "Voir le dernier geste"}
          </summary>
          <ul className={`mt-[var(--space-admin-2)] space-y-[var(--space-admin-2)] ${texteCls}`}>
            {lignes.map((l) => (
              <li key={l.id} className="break-words">
                {formatDateFrShort(l.le)} à {formatTimeFr(l.le)} :{" "}
                <span className="font-medium">{l.action}</span>
                {l.precision === null ? "" : ` (${l.precision})`}
                {l.personne === null ? "" : `, ${l.personne}`}
                <span className={mutedCls}> · {l.auteur}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// ── Les rapports ─────────────────────────────────────────────────────────────

const GENRE = { devis: "Devis", facture: "Facture", convention: "Convention" } as const;
const lienCls =
  "text-[color:var(--color-admin-accent)] underline underline-offset-2 hover:no-underline";

function Rapports({
  rapports,
  qBase,
}: {
  rapports: RapportsEspaceClient | null;
  qBase: string;
}): React.ReactElement {
  if (rapports === null) {
    return (
      <section className={carteCls}>
        <h2 className={titreCls}>À vérifier</h2>
        <p role="status" className={texteCls}>
          Lecture impossible pour le moment. Rechargez la page.
        </p>
      </section>
    );
  }
  return (
    <>
      <BlocRapport
        id="espace-client-inscriptions"
        titre="Inscriptions sans entreprise"
        aide="Sessions ouvertes à plusieurs entreprises : ces inscriptions semblent concerner celle-ci et n'apparaissent pas dans son espace."
        vide="Aucune inscription à vérifier."
        rapport={rapports.inscriptions}
        ligne={(i) => (
          <>
            <span className="font-medium">{i.personne}</span>, session{" "}
            <Link href={`${qBase}/sessions/${i.sessionId}`} className={lienCls}>
              {i.sessionNumero}
            </Link>{" "}
            du {formatDateFrShort(i.dateDebut)}
            <span className={mutedCls}> ({i.raison})</span>
          </>
        )}
      />
      <BlocRapport
        id="espace-client-pieces"
        titre="Pièces non rattachées"
        aide="Ces pièces semblent concerner cette entreprise et n'apparaissent pas dans son espace. Rien n'est rattaché tout seul."
        vide="Aucune pièce à vérifier."
        rapport={rapports.pieces}
        ligne={(p) => (
          <>
            {GENRE[p.genre]} <NumeroDePiece piece={p} qBase={qBase} /> du{" "}
            {formatDateFrShort(p.date)}
            <span className={mutedCls}> ({p.raison})</span>
          </>
        )}
      />
    </>
  );
}

function NumeroDePiece({
  piece,
  qBase,
}: {
  piece: PieceNonRattachee;
  qBase: string;
}): React.ReactElement {
  // Une convention n'a pas de page à elle.
  if (piece.genre === "convention") return <span className="font-medium">{piece.numero}</span>;
  const dossier = piece.genre === "devis" ? "devis" : "facturation";
  return (
    <Link href={`${qBase}/${dossier}/${piece.id}`} className={lienCls}>
      {piece.numero}
    </Link>
  );
}

function BlocRapport<L extends { readonly id: string }>({
  id,
  titre,
  aide,
  vide,
  rapport,
  ligne,
}: {
  id: string;
  titre: string;
  aide: string;
  vide: string;
  rapport: Rapport<L>;
  ligne: (l: L) => React.ReactNode;
}): React.ReactElement {
  const reste = rapport.total - rapport.lignes.length;
  return (
    <section className={carteCls} aria-labelledby={id}>
      <h2 id={id} className={titreCls}>
        {titre}
        {rapport.total > 0 ? ` (${rapport.total})` : ""}
      </h2>
      {rapport.total === 0 ? (
        <p className={`${texteCls} ${mutedCls}`}>{vide}</p>
      ) : (
        <>
          <p className={`mb-[var(--space-admin-3)] ${texteCls} ${mutedCls}`}>{aide}</p>
          <ul className={`space-y-[var(--space-admin-2)] ${texteCls}`}>
            {rapport.lignes.map((l) => (
              <li key={l.id} className="break-words">
                {ligne(l)}
              </li>
            ))}
          </ul>
          {reste > 0 ? (
            <p className={`mt-[var(--space-admin-2)] ${texteCls} ${mutedCls}`}>
              Et {reste} autre{reste > 1 ? "s" : ""}.
            </p>
          ) : null}
        </>
      )}
      {rapport.borne ? (
        <p className={`mt-[var(--space-admin-2)] ${texteCls} ${mutedCls}`}>
          Recherche arrêtée aux {rapport.plafond.toLocaleString("fr-FR")} lignes les plus récentes :
          il peut en manquer.
        </p>
      ) : null}
    </section>
  );
}
