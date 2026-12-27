// Challenges d'apporteurs — les primes d'un challenge, à valider ou refuser par le dirigeant.
// Liste triée par NOM d'apporteur, jamais par nombre de journées. Aucun rang, aucune médaille,
// aucun « top » : chaque apporteur au seuil gagne la même prime.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { CaseDuLot } from "@/components/admin/apporteurs/challenges/CaseDuLot";
import {
  FormulaireDuLot,
  RapportDuLot,
} from "@/components/admin/apporteurs/challenges/ValidationEnLot";
import { AdminBadge, AdminCard, AdminPageHeader, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { accordsManquants } from "@/features/apporteurs-reseau/acceptation-reglement";
import {
  confirmerReprisePrimeAction,
  garderPrimeAction,
  refuserPrimeAction,
  relancerConstatAction,
  reprendrePrimePourFraudeAction,
  validerPrimeAction,
} from "@/features/apporteurs-reseau/actions-primes-console";
import { lireChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import {
  MESSAGE_CHALLENGE_FERME,
  MESSAGE_CONTRAT_ILLISIBLE,
} from "@/features/apporteurs-reseau/contrat-primes-reglement";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import {
  commissionsDeLaPrime,
  STATUTS_COMMISSION_ETEINTE,
} from "@/features/apporteurs-reseau/prime-challenge";
import { versionContratSignee } from "@/features/apporteurs-reseau/regles";
import { voiesDesPrimes } from "@/features/apporteurs-reseau/primes-contrat-en-vigueur";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

export const metadata: Metadata = { title: "Primes du challenge | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const dateFr = (iso: string) => iso.split("-").reverse().join("/");

const LIBELLE_STATUT: Readonly<Record<string, string>> = {
  a_valider: "À valider",
  validee: "Validée",
  refusee: "Refusée",
  a_reprendre: "À reprendre",
  reprise: "Reprise",
};

const TON_STATUT: Readonly<Record<string, "neutral" | "warning" | "success" | "destructive">> = {
  a_valider: "warning",
  validee: "success",
  refusee: "destructive",
  a_reprendre: "warning",
  reprise: "neutral",
};

const MESSAGES_RETOUR: Readonly<Record<string, string>> = {
  validee:
    "Prime validée : elle part au prochain passage horaire. Sans mandat accepté, ou si l'entreprise a fermé, aucune autofacture ne part : demandez sa facture à la personne.",
  refusee: "Prime refusée.",
  reprise: "Reprise confirmée : la commission de la prime est reprise, l'apporteur est prévenu.",
  gardee: "Prime gardée : la commission reprend son cours.",
  constat: "Constat relancé.",
  lot: "Lot mis à jour.",
  fraude:
    "Prime reprise pour fraude : elle sera déduite. L'apporteur n'est PAS prévenu par l'outil : écrivez-lui.",
};

const CONTRAT_SANS_PRIMES =
  "Mandat non accepté : le contrat en vigueur ne prévoit pas encore cette prime. Elle se valide dès que l'avenant qui la prévoit est accepté et enregistré.";

const CONTRATS_ILLISIBLES =
  "Les avenants n'ont pas pu être lus. Rechargez la page dans un instant.";

const MESSAGES_ERREUR: Readonly<Record<string, string>> = {
  eteint: "La validation des primes est éteinte.",
  session: "Session expirée : reconnectez-vous.",
  role: "Seul un super administrateur peut valider ou refuser une prime.",
  inconnu: "Prime introuvable.",
  deja_decidee: "Cette prime a déjà été décidée.",
  commission_non_gardable:
    "La commission de cette prime n'est plus gardable (annulée, retenue ou déjà reprise) : confirmez la reprise pour terminer la prime.",
  contrat:
    "Pas assez de Journées pendant le contrat (jour de la commande ou du seuil, selon le règlement).",
  contrat_primes: CONTRAT_SANS_PRIMES,
  contrat_illisible: MESSAGE_CONTRAT_ILLISIBLE,
  avenant_refuse: MESSAGE_CHALLENGE_FERME,
  registre: "L'entreprise n'est pas active au registre public.",
  sous_seuil: "Le recompte est repassé sous le seuil : la prime n'est plus due.",
  litige: "Une commission retenue est en litige.",
  challenge_annule: "Ce challenge a été archivé avant de commencer : aucune prime n'est due.",
  source: "Le recompte est indisponible.",
  constat_source:
    "Le constat n'a pas pu être relancé : une source de données est indisponible. Aucune prime n'a été modifiée. Réessayez plus tard.",
  constat_technique: "Le constat n'a pas pu être relancé. Réessayez plus tard.",
  constat_prix_minimum:
    "Le prix minimum demandé par le règlement n'est pas réglé sur le serveur, ou diffère du montant écrit. Aucune prime n'a été créée ni recalculée. Une prime dont les commandes ont été remboursées peut être passée à reprendre.",
  constat_paliers:
    "Les niveaux de ce challenge ne se lisent pas. Aucune prime n'a été créée ni recalculée. Une prime dont les commandes ont été remboursées peut être passée à reprendre.",
  prix_minimum:
    "Le prix minimum demandé par le règlement n'est pas réglé sur le serveur, ou diffère du montant écrit. Rien n'a été modifié.",
  motif: "Indiquez un motif de 3 à 300 caractères.",
  presentation_coupee:
    "La présentation ne tient plus (lien coupé, personne présentée par elle-même, effacement ou dossier d'essai) : aucune prime de présentation n'est due.",
  presentation_a_verifier:
    "Une demande d'effacement a coupé la présentation : la prime de la personne présentée reste à vérifier. Rien n'est versé ni refusé.",
  plafond_presentes:
    "Le plafond de personnes présentées est atteint : la prime de qui a présenté n'est pas validable. Celle de la personne présentée l'est.",
  avenant_hors_delai:
    "L'avenant qui prévoit ces primes a été accepté après le dernier jour du challenge : la prime de présentation n'est pas validable.",
  avenant_sans_date:
    "La date d'acceptation de l'avenant qui prévoit ces primes manque : vérifiez l'avenant des deux personnes avant de valider.",
  compte_remonte: "Le compte a remonté : la prime est de nouveau due.",
  reprise_impossible: "La reprise n'a pas pu être enregistrée.",
  rapport_non_date:
    "Il manque un rapport daté pour une Journée comptée : dossier de garantie absent, non daté, ou non rattaché à la commande. Vérifiez les dossiers du client et indiquez le devis.",
  attente_rapport:
    "Trop tôt : la prime attend le nombre de jours écrit au règlement, après la remise du rapport de chaque Journée comptée.",
  demande_en_cours:
    "Un client a demandé un remboursement et attend la réponse : la prime attend aussi.",
  lien_client:
    "Une entreprise cliente partage une adresse ou un domaine d'e-mail avec l'apporteur. Vérifiez : SIREN différents, dirigeants différents, commande non passée par l'apporteur. Écrivez ce que vous avez vérifié, puis validez ; si le lien est réel, refusez la prime.",
  origine_non_controlee:
    "Cochez la case : l'origine de chaque Journée doit être contrôlée à la main avant de valider.",
  reglement_non_accepte:
    "Le règlement demande un accord avant le versement, et cette personne ne l'a pas encore donné. La prime reste « à valider » : rien n'est perdu.",
  prime_acquise:
    "Le virement de cette prime est fait : elle est acquise. Dans l'outil, seule une fraude la fait reprendre. Erreur de calcul ou double versement : à traiter avec la direction.",
  pas_versee: "La reprise pour fraude ne concerne qu'une prime dont le virement est fait.",
  lot_commande: "Un lot est commandé : annulez d'abord la commande.",
  niveaux_modifies:
    "Les niveaux ou le règlement de ce challenge ne sont plus ceux de la publication : validation impossible. Rien n'a été modifié.",
  rien_a_ramener: "Aucune ligne de cette prime n'attend d'être ramenée au niveau atteint.",
  technique: "Validation impossible. Réessayez.",
  lot_eteint: "Les lots sont éteints : rien n'a été modifié.",
  lot_inconnu: "Lot introuvable : rien n'a été modifié.",
  lot_prime_non_validee: "La prime de ce lot n'est pas validée : rien n'a été modifié.",
  lot_complement: "Cette prime porte un complément : aucun lot n'est possible.",
  lot_commission:
    "L'état de la commission ne permet pas ce geste sur le lot : rien n'a été modifié.",
  lot_lot_inconnu: "Ce lot n'est plus proposé pour ce niveau : rien n'a été modifié.",
  lot_valeur: "Le montant saisi doit être égal à la valeur du lot : rien n'a été modifié.",
  lot_deja_choisi: "Un lot est déjà choisi pour cette prime.",
  lot_statut: "Ce lot a changé d'état : rechargez la page.",
  lot_commande_a_annuler:
    "Lot commandé : annulez la commande chez le fournisseur et cochez la case avant de refuser.",
  lot_saisie: "Saisie incomplète ou date impossible : rien n'a été modifié.",
  compte_change:
    "Le nombre de Journées a changé depuis l'affichage. Contrôlez l'origine des Journées, puis validez de nouveau.",
  lot_vide: "Cochez au moins une prime.",
  lot_trop_grand: "Trop de primes cochées : 30 au plus en une fois.",
};

const texte = (code: string | undefined, table: Readonly<Record<string, string>>): string | null =>
  code !== undefined && Object.hasOwn(table, code) ? (table[code] ?? null) : null;

interface LignePrime {
  id: string;
  nom: string;
  nbJournees: number;
  atteintLe: string;
  statut: string;
  /** La version en vigueur ne prévoit pas les primes : la validation serait refusée. */
  contratSansPrimes: boolean;
  /** Aucune version de contrat enregistrée : un avenant ne peut pas être proposé. */
  contratIllisible: boolean;
  /** Avenant refusé avant la publication, pas accepté à temps : la validation serait refusée. */
  ferme: boolean;
  /** Due sans avenant : la personne établira sa facture, aucune autofacture. */
  surFacture: boolean;
  /** Le virement est fait : la prime est acquise (fraude exceptée). */
  versee: boolean;
  /** À reprendre, et une de ses commissions n'est pas encore virée. */
  resteAReprendre: boolean;
  /** Le dernier essai a buté sur une adresse ou un domaine d'e-mail en commun avec un client. */
  lienAVerifier: boolean;
  /** Validée alors que le jalon des présentations n'était pas au vert : le motif. */
  alerteJalon: string | null;
  /** Le règlement demande un accord, et cette personne ne l'a pas encore donné. */
  sansAccord: boolean;
}

const colonnes: ReadonlyArray<AdminTableColumn<LignePrime>> = [
  { key: "apporteur", header: "Apporteur", cell: (l) => l.nom || "Apporteur" },
  { key: "journees", header: "Journées retenues", cell: (l) => l.nbJournees, align: "right" },
  { key: "atteintLe", header: "Jour d'atteinte", cell: (l) => l.atteintLe },
  {
    key: "statut",
    header: "Statut",
    cell: (l) => (
      <>
        <span className="inline-flex flex-wrap items-center gap-[var(--space-admin-2)]">
          <AdminBadge tone={TON_STATUT[l.statut] ?? "neutral"}>
            {LIBELLE_STATUT[l.statut] ?? l.statut}
          </AdminBadge>
          {l.sansAccord ? <AdminBadge tone="warning">Accord pas encore donné</AdminBadge> : null}
        </span>
        {l.alerteJalon ? (
          <p className="text-[length:var(--text-admin-sm)]">Alerte jalon, {l.alerteJalon}</p>
        ) : null}
      </>
    ),
  },
];

function FormulaireFraude({ id, challengeId }: { id: string; challengeId: string }) {
  return (
    <form
      action={reprendrePrimePourFraudeAction}
      className="relative flex flex-wrap items-center justify-end gap-[var(--space-admin-2)]"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="challengeId" value={challengeId} />
      <label className="sr-only" htmlFor={`fraude-${id}`}>
        Motif de la fraude
      </label>
      <input
        id={`fraude-${id}`}
        type="text"
        name="motif"
        required
        minLength={3}
        maxLength={300}
        placeholder="Motif de la fraude"
        className="admin-input"
      />
      <button type="submit" className="admin-button-danger">
        Reprendre pour fraude
      </button>
    </form>
  );
}

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function PrimesChallengePage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const acces = await gardeLectureEchanges(`/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesConsoleActifs() || !challengesPrimesActifs()) return <ChallengesEteints />;
  if (!UUID.test(id)) notFound();
  const challenge = await lireChallenge(id);
  if (!challenge) notFound();

  const peutDecider = peutEngager(acces.role, "valider_prime");
  const sp = await searchParams;
  const finPassee = new Date().toISOString().slice(0, 10) > challenge.finLe;
  const retour = `/fr/${adminPrefix}/apporteurs/challenges`;

  const primes = await prisma.challengePrime.findMany({ where: { challengeId: id } });
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...new Set(primes.map((p) => p.apporteurId))] } },
    select: { id: true, prenom: true, nom: true, signatureApporteur: true },
  });
  const nomDe = new Map(
    apporteurs.map((a) => [
      a.id,
      [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ").trim(),
    ]),
  );
  // `null` : avenants illisibles, la validation est bloquée pour toutes les lignes.
  const voies = await voiesDesPrimes(apporteurs, challenge, new Date());
  const sansVersion = new Set(
    apporteurs.filter((a) => versionContratSignee(a.signatureApporteur) === null).map((a) => a.id),
  );
  // L'équipe l'apprend ici, sans avoir à cliquer sur « Valider ».
  const sansAccord = await accordsManquants(
    id,
    primes.filter((p) => p.statut === "a_valider").map((p) => p.apporteurId),
  );
  const commissionIds = primes.map((p) => p.commissionId).filter((c): c is string => !!c);
  const versees = new Set(
    commissionIds.length === 0
      ? []
      : (
          await prisma.commissionApporteur.findMany({
            where: { id: { in: commissionIds }, statut: "versee" },
            select: { id: true },
          })
        ).map((c) => c.id),
  );
  // Une prime versée en plusieurs fois : sa première somme peut être virée, et une autre rester à reprendre.
  const resteAReprendre = new Set<string>();
  for (const p of primes) {
    if (p.statut !== "a_reprendre" || p.palierRang == null) continue;
    if (!p.commissionId || !versees.has(p.commissionId)) continue;
    const sommes = await commissionsDeLaPrime(prisma, p);
    if (
      sommes.some(
        ({ commission: c }) =>
          c.statut !== "versee" && !STATUTS_COMMISSION_ETEINTE.includes(c.statut),
      )
    )
      resteAReprendre.add(p.id);
  }
  const lignes: LignePrime[] = primes
    .map((p) => ({
      id: p.id,
      nom: nomDe.get(p.apporteurId) ?? "",
      nbJournees: p.nbJournees,
      atteintLe: dateFr(p.atteintLe.toISOString().slice(0, 10)),
      statut: p.statut,
      contratSansPrimes: !voies?.has(p.apporteurId),
      contratIllisible:
        voies !== null && !voies.has(p.apporteurId) && sansVersion.has(p.apporteurId),
      ferme: voies?.get(p.apporteurId) === "ferme",
      surFacture: voies?.get(p.apporteurId) === "facture_apporteur",
      versee: !!p.commissionId && versees.has(p.commissionId),
      resteAReprendre: resteAReprendre.has(p.id),
      lienAVerifier: (p.motif ?? "").startsWith("[contrôle] lien_client"),
      alerteJalon: (p.motif ?? "").startsWith("[jalon] ")
        ? (p.motif ?? "").slice("[jalon] ".length)
        : null,
      sansAccord: p.statut === "a_valider" && sansAccord.has(p.apporteurId),
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.id.localeCompare(b.id));

  // En lot : jamais un bouton bloqué, ni un lien avec un client (à écrire prime par prime).
  const enLot =
    peutDecider && challengesPaliersActifs()
      ? new Set(
          lignes
            .filter(
              (l) =>
                l.statut === "a_valider" && !l.contratSansPrimes && !l.ferme && !l.lienAVerifier,
            )
            .map((l) => l.id),
        )
      : new Set<string>();

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={`${retour}/${id}`} className="text-[length:var(--text-admin-sm)] underline">
        ← Challenge
      </Link>
      <AdminPageHeader
        title={`Primes — ${challenge.titre}`}
        description="Chaque apporteur au seuil gagne la même prime. Liste triée par nom, jamais par nombre."
      />
      {texte(sp.retour, MESSAGES_RETOUR) ? (
        <p role="status" className="admin-alert admin-alert-success">
          {sp.retour === "constat" && /^\d{1,4}$/.test(sp.n ?? "")
            ? `Constat relancé : ${sp.n} prime(s) créée(s).`
            : texte(sp.retour, MESSAGES_RETOUR)}
        </p>
      ) : null}
      {peutDecider && finPassee ? (
        <form action={relancerConstatAction}>
          <input type="hidden" name="challengeId" value={id} />
          <button type="submit" className="admin-button">
            Relancer le constat
          </button>
        </form>
      ) : null}
      {texte(sp.erreur, MESSAGES_ERREUR) ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {texte(sp.erreur, MESSAGES_ERREUR)}
        </p>
      ) : null}
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Une prime « à reprendre » a sa commission gelée. Confirmer la reprise l&apos;annule, ou la
        retient si elle est déjà facturée. Une somme déjà virée est acquise.
      </p>
      {lignes.some(
        (l) => l.statut === "a_valider" && l.contratSansPrimes && !l.contratIllisible,
      ) ? (
        <p id="blocage-contrat" className="admin-alert admin-alert-error">
          Bouton « Valider » bloqué pour une ou plusieurs primes.{" "}
          {voies === null ? CONTRATS_ILLISIBLES : CONTRAT_SANS_PRIMES} La prime reste « à valider »
          : rien n&apos;est perdu.
        </p>
      ) : null}
      <RapportDuLot
        validees={sp.lot}
        refus={sp.refus}
        noms={new Map(lignes.map((l) => [l.id, l.nom || "Apporteur"]))}
        messages={MESSAGES_ERREUR}
      />
      {enLot.size > 0 ? <FormulaireDuLot challengeId={id} /> : null}
      <AdminCard as="section">
        <AdminTable
          columns={
            enLot.size > 0
              ? [
                  // À côté du nom : sur téléphone, on voit qui l'on coche.
                  ...colonnes.slice(0, 1),
                  {
                    key: "lot",
                    header: "En lot",
                    cell: (l: LignePrime) =>
                      enLot.has(l.id) ? (
                        <CaseDuLot id={l.id} nom={l.nom || "Apporteur"} nbJournees={l.nbJournees} />
                      ) : null,
                  },
                  ...colonnes.slice(1),
                ]
              : colonnes
          }
          rows={lignes}
          getRowId={(l) => l.id}
          caption="Primes à valider ou à refuser"
          // Les libellés masqués restent dans le tableau : sans cela, la page déborde sur téléphone.
          className="relative"
          emptyState={<p>Aucune prime pour ce challenge.</p>}
          {...(peutDecider
            ? {
                rowAction: (l: LignePrime) =>
                  l.statut === "a_valider" ? (
                    <div className="flex flex-wrap items-center justify-end gap-[var(--space-admin-3)]">
                      <form action={validerPrimeAction}>
                        <input type="hidden" name="id" value={l.id} />
                        <input type="hidden" name="challengeId" value={id} />
                        <label className="mr-[var(--space-admin-2)] inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
                          <input type="checkbox" name="origine" required />
                          Origine de chaque Journée contrôlée à la main, selon le règlement de ce
                          challenge
                        </label>
                        {l.lienAVerifier ? (
                          <label className="flex flex-col gap-1 text-left text-[length:var(--text-admin-sm)]">
                            Adresse ou domaine d&apos;e-mail en commun avec un client : ce que vous
                            avez vérifié
                            <input
                              type="text"
                              name="lien"
                              required
                              minLength={3}
                              maxLength={300}
                              className="admin-input"
                            />
                          </label>
                        ) : null}
                        {l.surFacture ? (
                          <p className="text-left text-[length:var(--text-admin-sm)]">
                            Due sans avenant : aucune autofacture ne partira. La personne vous
                            envoie sa facture.
                          </p>
                        ) : null}
                        {l.ferme || l.contratIllisible ? (
                          <p
                            id={`ferme-${l.id}`}
                            className="text-left text-[length:var(--text-admin-sm)]"
                          >
                            {l.ferme ? MESSAGE_CHALLENGE_FERME : MESSAGE_CONTRAT_ILLISIBLE}
                          </p>
                        ) : null}
                        <button
                          type="submit"
                          className="admin-button"
                          disabled={l.contratSansPrimes || l.ferme}
                          aria-describedby={
                            l.ferme || l.contratIllisible
                              ? `ferme-${l.id}`
                              : l.contratSansPrimes
                                ? "blocage-contrat"
                                : undefined
                          }
                        >
                          Valider
                        </button>
                      </form>
                      <form
                        action={refuserPrimeAction}
                        className="flex items-center gap-[var(--space-admin-2)]"
                      >
                        <input type="hidden" name="id" value={l.id} />
                        <input type="hidden" name="challengeId" value={id} />
                        <label className="sr-only" htmlFor={`motif-${l.id}`}>
                          Motif du refus
                        </label>
                        <input
                          id={`motif-${l.id}`}
                          type="text"
                          name="motif"
                          required
                          minLength={3}
                          maxLength={300}
                          placeholder="Motif du refus"
                          className="admin-input"
                        />
                        <button type="submit" className="admin-button-danger">
                          Refuser
                        </button>
                      </form>
                    </div>
                  ) : l.statut === "a_reprendre" ? (
                    <div className="flex flex-wrap items-start justify-end gap-[var(--space-admin-3)]">
                      {[
                        {
                          action: confirmerReprisePrimeAction,
                          bouton: "Confirmer la reprise",
                          classe: "admin-button-danger",
                          // Tout est déjà viré : elle est acquise, le serveur refuserait.
                          cache: l.versee && !l.resteAReprendre,
                        },
                        {
                          action: garderPrimeAction,
                          bouton: "Garder la prime",
                          classe: "admin-button",
                          cache: false,
                        },
                      ]
                        .filter((f) => !f.cache)
                        .map((f) => (
                          <form
                            key={f.bouton}
                            action={f.action}
                            className="flex items-center gap-[var(--space-admin-2)]"
                          >
                            <input type="hidden" name="id" value={l.id} />
                            <input type="hidden" name="challengeId" value={id} />
                            <label className="sr-only" htmlFor={`motif-${f.bouton}-${l.id}`}>
                              Motif : {f.bouton}
                            </label>
                            <input
                              id={`motif-${f.bouton}-${l.id}`}
                              type="text"
                              name="motif"
                              required
                              minLength={3}
                              maxLength={300}
                              placeholder="Motif"
                              className="admin-input"
                            />
                            <button type="submit" className={f.classe}>
                              {f.bouton}
                            </button>
                          </form>
                        ))}
                      {l.versee ? <FormulaireFraude id={l.id} challengeId={id} /> : null}
                    </div>
                  ) : l.statut === "validee" && l.versee ? (
                    <FormulaireFraude id={l.id} challengeId={id} />
                  ) : null,
              }
            : {})}
        />
      </AdminCard>
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Rien n&apos;est montré à l&apos;apporteur avant la validation. Après la validation, la ligne
        « Prime exceptionnelle » apparaît dans l&apos;espace quand son autofacture est établie. Une
        prime due sans avenant n&apos;y apparaît pas : prévenez la personne et demandez-lui sa
        facture.
      </p>
    </div>
  );
}
