// Challenges d'apporteurs — « Gagnants et récompenses » (lot 5-G2, CH-15).
// Lecture : les rôles de la rubrique apporteurs (ni le rédacteur ni le lecteur). Gestes et adresse
// de livraison : super administrateur seul. Réglage des récompenses en nature éteint : la page
// n'existe pas. Liste triée par NOM, sans rang.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminBadge, AdminCard, AdminPageHeader, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { jourParisDe, montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesNatureActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-nature";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";

import {
  annulerRemiseAction,
  commanderLotAction,
  refuserRecompenseAction,
  remettreLotAction,
} from "./actions";
import {
  LIBELLE_STATUT,
  LIBELLE_TYPE,
  lireFiltres,
  lireRecompenses,
  type LigneRecompense,
} from "./donnees";
import { VueGagnants } from "./VueGagnants";

export const metadata: Metadata = { title: "Gagnants et récompenses | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const dateFr = (iso: string) => iso.split("-").reverse().join("/");

// Tables fermées : un lien forgé n'affiche jamais un texte libre.
const RETOURS: Readonly<Record<string, string>> = {
  commande: "Commande enregistrée.",
  remis: "Remise enregistrée.",
  remise_annulee: "Remise annulée : le lot est de nouveau « commandé ».",
  refuse: "Lot refusé : la prime se règle en argent.",
};
const ERREURS: Readonly<Record<string, string>> = {
  role: "Seul un super administrateur peut agir sur un lot.",
  eteint: "Les récompenses en nature sont éteintes.",
  inconnu: "Lot introuvable.",
  prime_non_validee:
    "La prime de ce lot n'est pas validée, ou une demande d'effacement est passée.",
  complement: "Cette prime a un complément : elle ne peut pas être réglée par un lot.",
  commission: "L'état du paiement de la prime ne permet pas ce geste.",
  lot_inconnu: "Ce lot n'est pas proposé par ce niveau.",
  valeur: "Le montant doit être égal à la prime HT, au centime.",
  deja_choisi: "Un lot est déjà en cours pour cette prime.",
  statut: "Ce lot a changé d'état entre-temps. Relisez la liste.",
  commande_a_annuler:
    "Ce lot est commandé : annulez la commande, faites-vous rembourser, puis cochez la case.",
  saisie: "Saisie refusée : vérifiez les dates, les champs obligatoires et leur longueur.",
  technique: "Geste impossible. Réessayez.",
};
const HISTORIQUE: Readonly<Record<string, string>> = {
  "challenge_lot.commande": "Commandé",
  "challenge_lot.remis": "Remis",
  "challenge_lot.remise_annulee": "Remise annulée",
  "challenge_lot.refuse": "Refusé",
};

const lire = (code: string | undefined, table: Readonly<Record<string, string>>): string | null =>
  code !== undefined && Object.hasOwn(table, code) ? (table[code] ?? null) : null;

function ChampMotif({ id, libelle }: { id: string; libelle: string }) {
  return (
    <>
      <label className="sr-only" htmlFor={id}>
        {libelle} (n&apos;écrivez aucun nom)
      </label>
      <input
        id={id}
        type="text"
        name="motif"
        required
        minLength={3}
        maxLength={300}
        placeholder={`${libelle} : aucun nom`}
        className="admin-input"
      />
    </>
  );
}

function Gestes({ l, filtres }: { l: LigneRecompense; filtres: string }) {
  if (!l.lotId) return null;
  const champ = "flex flex-col gap-1 text-left text-[length:var(--text-admin-sm)]";
  const formulaire = "relative flex flex-col items-start gap-[var(--space-admin-2)]";
  const refus = (
    <form action={refuserRecompenseAction} className={formulaire}>
      <input type="hidden" name="lotId" value={l.lotId} />
      <input type="hidden" name="filtres" value={filtres} />
      {l.statut === "commande" ? (
        <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          <input type="checkbox" name="commandeRemboursee" />
          Commande annulée et remboursée par le fournisseur
        </label>
      ) : null}
      <ChampMotif id={`refus-${l.lotId}`} libelle="Motif du refus" />
      <button type="submit" className="admin-button-danger">
        Refuser le lot
      </button>
    </form>
  );
  if (l.statut === "lot_a_commander")
    return (
      <div className="flex flex-col gap-[var(--space-admin-3)]">
        <form action={commanderLotAction} className={formulaire}>
          <input type="hidden" name="lotId" value={l.lotId} />
          <input type="hidden" name="filtres" value={filtres} />
          <label className={champ}>
            Fournisseur
            <input
              type="text"
              name="fournisseur"
              required
              maxLength={160}
              className="admin-input"
            />
          </label>
          <label className={champ}>
            Commandé le
            <input type="date" name="commandeLe" required className="admin-input" />
          </label>
          <label className={champ}>
            Montant demandé au fournisseur, port et TVA compris (euros)
            <input
              type="text"
              name="montant"
              required
              inputMode="decimal"
              className="admin-input"
            />
          </label>
          <button type="submit" className="admin-button">
            Noter la commande
          </button>
        </form>
        {refus}
      </div>
    );
  if (l.statut === "commande")
    return (
      <div className="flex flex-col gap-[var(--space-admin-3)]">
        <form action={remettreLotAction} className={formulaire}>
          <input type="hidden" name="lotId" value={l.lotId} />
          <input type="hidden" name="filtres" value={filtres} />
          <label className={champ}>
            Remis le
            <input type="date" name="remisLe" required className="admin-input" />
          </label>
          <label className={champ}>
            Preuve de remise (n&apos;écrivez aucun nom)
            <input type="text" name="preuve" required maxLength={200} className="admin-input" />
          </label>
          <label className={champ}>
            Numéro de la facture du fournisseur
            <input
              type="text"
              name="factureNumero"
              required
              maxLength={80}
              className="admin-input"
            />
          </label>
          <label className={champ}>
            Coût réel, port et TVA compris (euros)
            <input type="text" name="cout" required inputMode="decimal" className="admin-input" />
          </label>
          <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            <input type="checkbox" name="factureAuNom" required />
            La facture est au nom de l&apos;apporteur
          </label>
          <button type="submit" className="admin-button">
            Noter la remise
          </button>
        </form>
        {refus}
      </div>
    );
  if (l.statut === "remis")
    return (
      <form action={annulerRemiseAction} className={formulaire}>
        <input type="hidden" name="lotId" value={l.lotId} />
        <input type="hidden" name="filtres" value={filtres} />
        <ChampMotif id={`annule-${l.lotId}`} libelle="Motif de l'annulation" />
        <button type="submit" className="admin-button-danger">
          Annuler la remise
        </button>
      </form>
    );
  return null;
}

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function GagnantsPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesNatureActifs() || !challengesConsoleActifs()) notFound();

  const peutDecider = challengesPrimesActifs() && peutEngager(acces.role, "valider_prime");
  const sp = await searchParams;
  const filtres = lireFiltres(sp);
  const { lignes, challenges } = await lireRecompenses(filtres, { adresses: peutDecider });
  const lotIds = lignes.map((l) => l.lotId).filter((x): x is string => x !== null);
  const journal =
    lotIds.length === 0
      ? []
      : await prisma.activityLog.findMany({
          where: { targetType: "challenge_lot", targetId: { in: lotIds } },
          select: { targetId: true, action: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        });

  const colonnes: ReadonlyArray<AdminTableColumn<LigneRecompense>> = [
    { key: "apporteur", header: "Apporteur", cell: (l) => l.nom },
    {
      key: "challenge",
      header: "Challenge",
      cell: (l) => (
        <>
          <Link
            href={adminPath("fr", `apporteurs/challenges/${l.challengeId}/primes`)}
            className="underline"
          >
            {l.challenge}
          </Link>
          <br />
          {l.niveau === null ? "" : `Niveau ${l.niveau}, `}
          {l.nbJournees} Journée(s), seuil atteint le {dateFr(l.atteintLe)}
        </>
      ),
    },
    {
      key: "recompense",
      header: "Récompense",
      cell: (l) => (
        <>
          {LIBELLE_TYPE[l.type] ?? l.type} : {l.libelle}
          <br />
          {montantEnLettres(l.montantHtCents)} HT
          {l.choisiLe ? <span className="block">Choisi le {dateFr(l.choisiLe)}</span> : null}
          {l.commandeLe ? (
            <span className="block">
              Commandé le {dateFr(l.commandeLe)}
              {l.fournisseur ? ` chez ${l.fournisseur}` : ""}
            </span>
          ) : null}
          {l.remisLe ? <span className="block">Remis le {dateFr(l.remisLe)}</span> : null}
          {l.factureNumero ? <span className="block">Facture {l.factureNumero}</span> : null}
          {l.coutReelCents !== null ? (
            <span className="block">Coût réel {montantEnLettres(l.coutReelCents)}</span>
          ) : null}
          {l.adresse ? (
            <span className="block whitespace-pre-line">Livraison : {l.adresse}</span>
          ) : null}
        </>
      ),
    },
    {
      key: "statut",
      header: "Statut",
      cell: (l) => (
        <>
          <AdminBadge tone={l.alertes.length > 0 ? "warning" : "neutral"}>
            {LIBELLE_STATUT[l.statut] ?? l.statut}
          </AdminBadge>
          {l.alertes.map((a) => (
            <span key={a} className="block">
              {a}
            </span>
          ))}
          {journal
            .filter((j) => j.targetId === l.lotId && Object.hasOwn(HISTORIQUE, j.action))
            .map((j) => (
              <span
                key={`${j.action}-${j.createdAt.toISOString()}`}
                className="block text-[color:var(--color-admin-fg-muted)]"
              >
                {HISTORIQUE[j.action]} : saisi le {dateFr(jourParisDe(j.createdAt))}
              </span>
            ))}
        </>
      ),
    },
  ];

  const nbAlertes = lignes.filter((l) => l.alertes.length > 0).length;
  const requete = new URLSearchParams(
    Object.entries(filtres).filter(([, v]) => v !== ""),
  ).toString();

  const filtre = (
    <form method="get" className="flex flex-wrap items-end gap-[var(--space-admin-3)]">
      {[
        { nom: "statut", libelle: "Statut", options: Object.entries(LIBELLE_STATUT) },
        { nom: "type", libelle: "Type", options: Object.entries(LIBELLE_TYPE) },
        {
          nom: "challenge",
          libelle: "Challenge",
          options: challenges.map((c) => [c.id, c.titre] as [string, string]),
        },
      ].map((f) => (
        <label
          key={f.nom}
          className="flex max-w-full flex-col gap-1 text-[length:var(--text-admin-sm)]"
        >
          {f.libelle}
          <select
            name={f.nom}
            defaultValue={filtres[f.nom as keyof typeof filtres]}
            className="admin-input max-w-full"
          >
            <option value="">Tous</option>
            {f.options.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button type="submit" className="admin-button">
        Filtrer
      </button>
      {peutEngager(acces.role, "facturer") ? (
        <a
          href={`${adminPath("fr", "apporteurs/challenges/gagnants/export")}${requete ? `?${requete}` : ""}`}
          className="underline"
          download
        >
          Exporter en tableur (CSV)
        </a>
      ) : null}
    </form>
  );

  if (consoleDessinActif()) {
    return (
      <VueGagnants
        lignes={lignes}
        historiqueDe={(l) =>
          journal
            .filter((j) => j.targetId === l.lotId && Object.hasOwn(HISTORIQUE, j.action))
            .map((j) => ({
              cle: `${j.action}-${j.createdAt.toISOString()}`,
              texte: `${HISTORIQUE[j.action]} : saisi le ${dateFr(jourParisDe(j.createdAt))}`,
            }))
        }
        gestesDe={(l) =>
          peutDecider && l.lotId && ["lot_a_commander", "commande", "remis"].includes(l.statut) ? (
            <Gestes l={l} filtres={requete} />
          ) : null
        }
        filtre={filtre}
        retour={lire(sp.retour, RETOURS)}
        erreur={lire(sp.erreur, ERREURS)}
        nbAlertes={nbAlertes}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={adminPath("fr", "apporteurs/challenges")}
        className="text-[length:var(--text-admin-sm)] underline"
      >
        ← Challenges
      </Link>
      <AdminPageHeader
        title="Gagnants et récompenses"
        description="Les primes et les lots choisis, triés par nom d'apporteur."
      />
      {lire(sp.retour, RETOURS) ? (
        <p role="status" className="admin-alert admin-alert-success">
          {lire(sp.retour, RETOURS)}
        </p>
      ) : null}
      {lire(sp.erreur, ERREURS) ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {lire(sp.erreur, ERREURS)}
        </p>
      ) : null}
      {nbAlertes > 0 ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {nbAlertes} ligne(s) à examiner.
        </p>
      ) : null}
      {filtre}
      <AdminCard as="section">
        {/* L'en-tête « Actions », lu au lecteur d'écran, élargissait la page sur mobile. */}
        <div className="relative overflow-hidden">
          <AdminTable
            columns={colonnes}
            rows={lignes}
            getRowId={(l) => l.id}
            caption="Primes et lots"
            emptyState={<p>Aucune récompense pour ces critères.</p>}
            {...(peutDecider
              ? { rowAction: (l: LigneRecompense) => <Gestes l={l} filtres={requete} /> }
              : {})}
          />
        </div>
      </AdminCard>
    </div>
  );
}
