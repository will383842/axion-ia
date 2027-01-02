// Challenges d'apporteurs — la fiche d'un challenge : brouillon (modifiable, publiable), publié
// (règlement figé, archivable) ou archivé. Seuls les noms du registre des accords sont lus, pour les
// rôles qui voient les primes.

import { libelleNiveaux } from "@/features/apporteurs-reseau/mots-reseau";
import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { AccordsDuReglement } from "@/components/admin/apporteurs/challenges/AccordsDuReglement";
import { AmeliorerPourTous } from "@/components/admin/apporteurs/challenges/AmeliorerPourTous";
import { EncartApercu } from "@/components/admin/apporteurs/challenges/EncartApercu";
import {
  EtatEtGestesChallenge,
  Modifier,
  phraseDEtat,
} from "@/components/admin/apporteurs/challenges/EtatEtGestesChallenge";
import {
  FicheDessin,
  type Panneau,
} from "@/components/admin/apporteurs/challenges/dessin/FicheDessin";
import { momentDe, periodeCourte } from "@/components/admin/apporteurs/challenges/dessin/mots";
import { GesteChallenge } from "@/components/admin/apporteurs/challenges/GestesChallenge";
import { Couples } from "@/components/admin/ui/console";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { FormulaireChallenge } from "@/components/admin/apporteurs/challenges/FormulaireChallenge";
import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { acceptationDemandee } from "@/features/apporteurs-reseau/acceptation-reglement";
import { lireAccordsDonnes } from "@/features/apporteurs-reseau/accords-console";
import { ajouterCartesAfficheAction } from "@/features/apporteurs-reseau/actions-cartes-affiche-console";
import { deciderAnnonceAction } from "@/features/apporteurs-reseau/actions-annonce-console";
import {
  archiverChallengeAction,
  ecarterBrouillonAction,
  publierChallengeAction,
} from "@/features/apporteurs-reseau/actions-challenges-console";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { verifierAjoutCartes } from "@/features/apporteurs-reseau/challenge-affiche-ajout";
import { lireChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { lireEtatConsoleChallenge } from "@/features/apporteurs-reseau/challenge-suspension";
import { vueDeChallenge } from "@/features/apporteurs-reseau/challenge-vue-console";
import {
  jourEnvoiAnnonce,
  libelleEtatAnnonce,
} from "@/features/apporteurs-reseau/etat-annonce-console";
import { compterDestinataires } from "@/features/apporteurs-reseau/etape-annonce-challenge";
import { challengesAnnonceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-annonce";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import {
  LIBELLE_CRITERE,
  LIBELLE_PRODUIT,
  montantEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";
import { phraseDeMarche } from "@/features/apporteurs-reseau/challenge-reglement-genere";
import { regleProprePourChacun } from "@/features/apporteurs-reseau/challenge-niveaux";
import { lirePaliers } from "@/features/apporteurs-reseau/challenge-paliers";
import { reservationDe } from "@/features/apporteurs-reseau/challenge-periode-personne";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { messageErreur, messageRetour } from "@/features/apporteurs-reseau/challenge-messages";
import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { AfficheChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/AfficheChallenge";
import { lireComplementsAValider } from "@/features/apporteurs-reseau/complements-a-valider";
import { prisma } from "@/lib/prisma";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";
import { gardePage } from "@/server/auth/garde-page";
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateFr = (iso: string) => iso.split("-").reverse().join("/");

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ChallengePage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  if (!UUID.test(id)) notFound();
  // Le rôle d'abord : les primes relèvent du dossier client, rien n'est lu avant de savoir qui regarde.
  const primesOuvertes = challengesPrimesActifs() && peutVoirLesEchanges(acces.role);
  const c = await lireChallenge(id);
  if (!c) notFound();
  const peutEcrire = peutEngager(acces.role, "facturer");
  // Publier et archiver : super administrateur seul (acte `publier_challenge`, fiche R-06).
  const peutPublier = peutEngager(acces.role, "publier_challenge");
  const sp = await searchParams;
  const aujourdhui = jourParis(new Date());
  const retour = `/fr/${adminPrefix}/apporteurs/challenges`;
  // Les primes n'existent que pour un challenge publié ; la page des primes a ses propres gardes.
  // Étiquette « Réservé » : ce challenge n'est ouvert qu'après « Premiers pas ».
  const titreAffiche = c.reserve ? `${c.titre} · Réservé` : c.titre;
  const lienPrimes = c.statut !== "brouillon" && c.publieAt !== null && primesOuvertes;
  // L'annonce par e-mail : DÉCIDÉE ici (publication ou geste A6), ENVOYÉE par le worker. Les deux
  // interrupteurs doivent être allumés sur le site, sinon rien n'est proposé.
  const maintenant = new Date();
  const aAnnoncer = {
    id: c.id,
    titre: c.titre,
    debutLe: c.debutLe,
    finLe: c.finLe,
    paiementJusquAu: c.paiementJusquAu,
    produit: c.produit,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    annonceDecideeAt: null,
    // Non réservé : rien de plus à lire. Réservé : le compteur relit la référence.
    ...(c.reserve ? {} : { reserveApresId: null }),
  };
  // Réglage des niveaux éteint : aucune lecture de plus, l'écran reste celui d'avant.
  const etat = challengesPaliersActifs() ? await lireEtatConsoleChallenge(c.id, maintenant) : null;
  const suspendu = etat?.suspendu ?? null;
  // Une règle propre à chacun (Premiers pas, Présenter un contact) ne s'annonce pas par e-mail.
  const propre = etat !== null && regleProprePourChacun(etat);
  const annonceActive = challengesAnnonceActifs() && challengesEspaceActifs() && !propre;
  // Déjà vu et pas fini : il ne se retire pas, il se suspend.
  const retraitRefuse = etat?.etat === "annonce" && aujourdhui <= c.finLe;
  const peutDeciderAnnonce =
    !suspendu &&
    annonceActive &&
    c.statut === "publie" &&
    !c.annonceDecision &&
    aujourdhui <= c.finLe &&
    peutEngager(acces.role, "decider_annonce");
  // Fiche B6 : cartes de l'affiche d'un challenge publié avant la fonction, une seule fois.
  const peutAjouterCartes =
    c.statut === "publie" &&
    peutEngager(acces.role, "ajouter_cartes_affiche") &&
    verifierAjoutCartes({
      statut: c.statut,
      publieAt: c.publieAt,
      afficheBrute: c.affiche,
      reglement: c.reglement,
    }).ok;
  // La liste des destinataires n'est lue que pour qui peut publier.
  const voirAnnonce =
    annonceActive && peutPublier && (c.statut === "brouillon" || peutDeciderAnnonce);
  const nbDestinataires = voirAnnonce
    ? await compterDestinataires(aAnnoncer, maintenant).catch(() => null)
    : null;
  const jourEnvoi = dateFr(
    jourEnvoiAnnonce({ debutLe: c.debutLe, finLe: c.finLe, annonceDecideeAt: maintenant }),
  );
  // Un brouillon programmé le dit ici, pas seulement au calendrier.
  const jourProgramme =
    c.statut === "brouillon" && c.publicationProgrammeeLe
      ? jourParis(c.publicationProgrammeeLe)
      : null;
  const phraseProgrammee = jourProgramme
    ? jourProgramme < aujourdhui
      ? `Publication prévue le ${dateFr(jourProgramme)} : elle n'a pas eu lieu.`
      : `Publication programmée le ${dateFr(jourProgramme)}.`
    : null;
  const nbEnvoyes =
    c.annonceDecision === "envoyee"
      ? await prisma.challengeAnnonce
          .count({ where: { challengeId: c.id, issue: "envoye" } })
          .catch(() => 0)
      : 0;
  const nbPrimes = lienPrimes
    ? await Promise.all([
        prisma.challengePrime.count({ where: { challengeId: c.id, statut: "a_valider" } }),
        lireComplementsAValider(c.id),
      ])
        .then(([primes, complements]) => primes + complements.length)
        // Une panne n'est pas un zéro : des primes peuvent attendre.
        .catch(() => null)
    : 0;

  // Un brouillon à niveaux ne se modifie pas avec le formulaire à un seuil, qui n'en montre qu'un.
  const niveaux =
    c.statut === "brouillon"
      ? await prisma.challengePalier
          .findMany({ where: { challengeId: c.id }, orderBy: { rang: "asc" } })
          .catch(() => [])
      : [];
  // Noms : mêmes rôles que la page des primes. Panne : le bloc n'est pas montré.
  const registre =
    c.statut !== "brouillon" && peutVoirLesEchanges(acces.role)
      ? await lireAccordsDonnes(c.id).catch(() => null)
      : null;
  const paliersPublies =
    c.statut === "publie" &&
    peutPublier &&
    challengesPrimesActifs() &&
    challengesPaliersActifs() &&
    etat
      ? etat.paliers.map((x) => ({ seuil: x.seuilJournees, montantHtCents: x.montantHtCents }))
      : null;
  const vue = {
    ...vueDeChallenge(c),
    ...(c.reserve ? { reserve: true as const } : {}),
    ...(suspendu ? { suspendu: true as const } : {}),
  };
  // Réservé : l'aperçu se choisit, « débutant » ou « a fini Premiers pas » (5). Sinon, rien de plus.
  const profil: "debutant" | "fini" | null = c.reserve
    ? sp.voir === "debutant"
      ? "debutant"
      : "fini"
    : null;
  const jours = profil ? await lireJoursDePremiersPas(c.id).catch(() => null) : null;
  const reserveApercu = profil ? { reserve: { profil, jours, adresse: `${retour}/${c.id}` } } : {};
  // Aperçu « comme l'apporteur » (5-D11) : réglage des paliers allumé seulement. Panne : pas d'aperçu.
  const accueil =
    c.statut === "brouillon" && peutPublier && challengesPaliersActifs()
      ? await lireApercuAccueil(c).catch(() => null)
      : null;
  // Aperçu de l'affiche : la dernière version enregistrée, liens inertes (rien vers l'espace).
  const apercuAffiche =
    vue.aTaire || suspendu || profil === "debutant" ? null : (
      <section aria-label="Aperçu de l'affiche">
        <AfficheChallenge
          modele={modeleAffiche(vue)}
          liens={{ reglement: null, a4: null }}
          idTitre="titre-apercu-affiche"
        />
        <p className="mt-[var(--space-admin-2)] flex flex-wrap items-center gap-[var(--space-admin-3)]">
          <a
            href={`${retour}/${c.id}/affiche/pdf`}
            className="bg-terracotta rounded-full px-5 py-2 font-bold text-white"
            target="_blank"
            rel="noopener"
          >
            Ouvrir le PDF
          </a>
          <a href={`${retour}/${c.id}/affiche/pdf?dl=1`} className="underline">
            Télécharger
          </a>
          <a
            href={`${retour}/${c.id}/affiche`}
            className="underline"
            target="_blank"
            rel="noopener"
          >
            Version page web (A4, secours)
          </a>
          {vue.niveaux ? (
            <>
              <a
                href={`${retour}/${c.id}/affiche/pdf?doc=fiche`}
                className="underline"
                target="_blank"
                rel="noopener"
              >
                Fiche de challenge (A4)
              </a>
              <a
                href={`${retour}/${c.id}/affiche/pdf?doc=fiche&sortie=imprimeur&dl=1`}
                className="underline"
              >
                Fiche pour l&apos;imprimeur (fond perdu 3 mm)
              </a>
            </>
          ) : null}
        </p>
      </section>
    );

  // Formulaires et blocs communs aux deux dessins : un seul exemplaire de chaque champ.
  const formPublier = () => (
    <form
      action={publierChallengeAction}
      className="mt-[var(--space-admin-4)] flex flex-col gap-[var(--space-admin-2)]"
    >
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="version" value={c.version} />
      <label className="flex items-start gap-2">
        <input type="checkbox" name="case1" value="oui" required />
        <span>J&apos;ai relu la règle et le règlement.</span>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="case2" value="oui" required />
        <span>
          {etat
            ? "Je sais qu'une fois vus, ils ne pourront plus être modifiés."
            : "Je sais qu'ils ne pourront plus être modifiés."}
        </span>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="case3" value="oui" required />
        <span>Les conditions sont les mêmes pour tous les apporteurs.</span>
      </label>
      {c.affiche ? (
        <label className="flex items-start gap-2">
          <input type="checkbox" name="case5" value="oui" required />
          <span>Chaque carte de l&apos;affiche correspond à un article du règlement.</span>
        </label>
      ) : null}
      {c.debutLe < aujourdhui ? (
        <label className="flex items-start gap-2">
          <input type="checkbox" name="case4" value="oui" required />
          <span>Je publie un challenge déjà commencé.</span>
        </label>
      ) : null}
      {annonceActive ? (
        <fieldset className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)] rounded-lg border p-3">
          <legend className="px-1 font-semibold">Annonce par e-mail</legend>
          <p>
            Envoi prévu le {jourEnvoi}
            {nbDestinataires !== null
              ? `, à ${nbDestinataires} apporteur${nbDestinataires > 1 ? "s" : ""} sous contrat.`
              : "."}
          </p>
          <p>
            <Link
              href={`/fr/${adminPrefix}/emails/gabarits/apporteur-challenge-annonce`}
              className="underline"
            >
              Voir l&apos;e-mail
            </Link>
          </p>
          <label className="flex items-start gap-2">
            <input type="checkbox" name="case6" value="oui" required />
            <span>
              Je sais qu&apos;un e-mail d&apos;annonce partira aux apporteurs sous contrat le{" "}
              {jourEnvoi}, une seule fois.
            </span>
          </label>
        </fieldset>
      ) : (
        <p>Aucun e-mail d&apos;annonce ne partira pour ce challenge.</p>
      )}
      <div>
        <BoutonEnvoi className="admin-button">Publier le challenge</BoutonEnvoi>
      </div>
    </form>
  );
  const formEcarter = () => (
    <form action={ecarterBrouillonAction} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={c.id} />
      <label className="flex min-h-[44px] items-center gap-3">
        <input type="checkbox" name="confirmer" value="oui" required />
        <span>Je le mets à l&apos;écart : il n&apos;est jamais supprimé.</span>
      </label>
      <div>
        <BoutonEnvoi className="admin-button-danger">Mettre à l&apos;écart</BoutonEnvoi>
      </div>
    </form>
  );
  const formAnnonce = () => (
    <form action={deciderAnnonceAction} className="flex flex-col gap-[var(--space-admin-2)]">
      <input type="hidden" name="id" value={c.id} />
      <label className="flex items-start gap-2">
        <input type="checkbox" name="confirmer" value="oui" required />
        <span>
          Je décide d&apos;envoyer maintenant l&apos;annonce de ce challenge à{" "}
          {nbDestinataires ?? "tous les"} apporteurs. Elle ne partira qu&apos;une fois.
        </span>
      </label>
      <div>
        <BoutonEnvoi className="admin-button">Annoncer ce challenge</BoutonEnvoi>
      </div>
    </form>
  );
  const formCartes = () => (
    <form action={ajouterCartesAfficheAction} className="flex flex-col gap-[var(--space-admin-2)]">
      <input type="hidden" name="id" value={c.id} />
      <label className="flex items-start gap-2">
        <input type="checkbox" name="confirmer" value="oui" required />
        <span>
          Je confirme : cette carte correspond à l&apos;article du règlement publié, et je sais que
          le geste ne se pose qu&apos;une fois.
        </span>
      </label>
      <div>
        <BoutonEnvoi className="admin-button">Ajouter les cartes à l&apos;affiche</BoutonEnvoi>
      </div>
    </form>
  );
  const formArchiver = () => (
    <form action={archiverChallengeAction} className="flex flex-col gap-[var(--space-admin-2)]">
      <input type="hidden" name="id" value={c.id} />
      <label className={etat ? "flex min-h-[44px] items-center gap-3" : "flex items-start gap-2"}>
        <input type="checkbox" name="confirmer" value="oui" required />
        <span>
          Je confirme l&apos;archivage : le challenge disparaît de l&apos;espace des apporteurs.
        </span>
      </label>
      <div>
        <BoutonEnvoi className={etat ? "admin-button-danger min-h-[44px]" : "admin-button-danger"}>
          Archiver le challenge
        </BoutonEnvoi>
      </div>
    </form>
  );
  const corpsBrouillon = () =>
    etat?.aNiveaux && peutPublier ? (
      <p>Ce challenge a des niveaux : modifiez-le avec le formulaire ci-dessus.</p>
    ) : (etat ? etat.aNiveaux : niveaux.length > 0) ? (
      <>
        <p>Ce challenge a des niveaux : ils ne se modifient pas ici.</p>
        <ul className="list-disc pl-5">
          {(etat ? etat.paliers : niveaux).map((p) => (
            <li key={p.seuilJournees}>
              {phraseDeMarche({
                seuil: p.seuilJournees,
                montantHtCents: p.montantHtCents,
              })}
            </li>
          ))}
        </ul>
        {challengesPaliersActifs() ? (
          <Link href={`${retour}/nouveau?depuis=${c.id}`} className="underline">
            Reprendre dans un nouveau brouillon
          </Link>
        ) : null}
      </>
    ) : (
      <FormulaireChallenge
        initial={{
          id: c.id,
          titre: c.titre,
          debutLe: c.debutLe,
          finLe: c.finLe,
          paiementJusquAu: c.paiementJusquAu ?? "",
          produit: c.produit,
          critere: c.critere,
          seuil: String(c.seuil),
          primeHt: String(c.primeHtCents / 100),
          reglement: c.reglement,
          ...Object.fromEntries((c.affiche?.cartes ?? []).map((x) => [`carte_${x.cle}`, "oui"])),
          virementJours: String(
            c.affiche?.cartes.find((x) => x.cle === "virement")?.params?.jours ?? "",
          ),
          virementRepere: c.affiche?.cartes.find((x) => x.cle === "virement")?.params?.repere ?? "",
        }}
      />
    );
  const detailsPublie = () => (
    <>
      <p>
        {c.statut === "publie"
          ? etat
            ? "Ce challenge est publié."
            : "Ce challenge est publié. Son règlement ne peut plus être modifié. Pour corriger une erreur avant le premier jour, archivez-le et créez-en un nouveau."
          : c.statut === "archive"
            ? c.publieAt === null
              ? "Brouillon mis à l'écart : il n'a jamais été publié, aucune prime n'est due."
              : c.archiveLe && c.archiveLe < c.debutLe
                ? "Archivé avant son premier jour : aucune prime n'est due."
                : c.archiveLe
                  ? `Ce challenge est archivé : il n'est plus visible des apporteurs. Les Journées facturées jusqu'au ${dateFr(c.archiveLe)} inclus comptent encore ; les primes nées restent dues.`
                  : "Ce challenge est archivé : il n'est plus visible des apporteurs. Les droits déjà nés restent acquis."
            : "Ce challenge est un brouillon : seul un administrateur peut le modifier."}
      </p>
      {c.statut !== "brouillon" ? (
        <p className="mt-[var(--space-admin-3)]" data-testid="etat-annonce">
          {libelleEtatAnnonce(c, nbEnvoyes)}
        </p>
      ) : null}
      <dl className="mt-[var(--space-admin-3)] grid gap-1">
        <dt className="font-semibold">Condition</dt>
        <dd>
          {LIBELLE_CRITERE[c.critere]}, seuil :{" "}
          {c.niveaux ? c.niveaux.map((n) => n.seuil).join(", puis ") : c.seuil}
        </dd>
        {c.paiementJusquAu ? (
          <>
            <dt className="font-semibold">Dernier jour de paiement client</dt>
            <dd>{dateFr(c.paiementJusquAu)}</dd>
          </>
        ) : null}
        {c.affiche?.horsEmpreinte ? (
          <>
            <dt className="font-semibold">Cartes de l&apos;affiche</dt>
            <dd>
              Cartes ajoutées le{" "}
              {c.affiche.ajouteesLe ? dateFr(c.affiche.ajouteesLe.slice(0, 10)) : "—"} après la
              publication ; hors empreinte, le règlement n&apos;a pas changé.
            </dd>
          </>
        ) : null}
        {c.reglementSha256 ? (
          <>
            <dt className="font-semibold">Empreinte du règlement (SHA-256)</dt>
            <dd className="break-all">{c.reglementSha256}</dd>
          </>
        ) : null}
      </dl>
      <pre className="mt-[var(--space-admin-3)] max-h-80 overflow-auto rounded-lg border p-3 whitespace-pre-wrap">
        {c.reglement}
      </pre>
    </>
  );

  if (consoleDessinActif()) {
    const moment = momentDe(
      { statut: c.statut, debutLe: c.debutLe, finLe: c.finLe, suspendu },
      aujourdhui,
    );
    const nonVu = c.statut === "publie" && etat?.etat === "publie_non_vu" && !suspendu;
    const annonce = c.statut === "publie" && etat?.etat === "annonce";
    const brouillonModifiable = c.statut === "brouillon" && peutEcrire;
    // Mêmes conditions que l'écran actuel (`EtatEtGestesChallenge`).
    const modifiable = nonVu || (c.statut === "brouillon" && etat?.aNiveaux === true);
    const niveauxDessin =
      etat && etat.paliers.length > 0
        ? etat.paliers.map((x) => ({ seuil: x.seuilJournees, montantHtCents: x.montantHtCents }))
        : (c.niveaux?.map((x) => ({ seuil: x.seuil, montantHtCents: x.montantHtCents })) ??
          (niveaux.length > 0
            ? niveaux.map((x) => ({ seuil: x.seuilJournees, montantHtCents: x.montantHtCents }))
            : [{ seuil: c.seuil, montantHtCents: c.primeHtCents }]));
    const recap = (
      <Couples
        couples={[
          ["Période", periodeCourte(c.debutLe, c.finLe)],
          ["Primes HT", niveauxDessin.map((x) => montantEnLettres(x.montantHtCents)).join(", ")],
          [
            "Paiement client",
            c.paiementJusquAu ? `au plus tard le ${dateFr(c.paiementJusquAu)}` : "à indiquer",
          ],
        ]}
      />
    );
    const panneaux: Panneau[] = [];
    if (brouillonModifiable && peutPublier)
      panneaux.push({
        libelle: "Publier…",
        titre: `Publier : ${c.titre}`,
        classe: "admin-button",
        contenu: (
          <>
            {recap}
            {c.paiementJusquAu === null ? (
              <p role="alert" className="my-3 font-semibold">
                Indiquez la date limite de paiement du client avant de publier.
              </p>
            ) : null}
            <p className="my-3">Enregistrez d&apos;abord toute modification.</p>
            {formPublier()}
          </>
        ),
      });
    if (brouillonModifiable && challengesPaliersActifs())
      panneaux.push({
        libelle: "Mettre à l'écart…",
        titre: "Mettre ce brouillon à l'écart",
        classe: "admin-button-ghost admin-button-ghost-danger",
        contenu: formEcarter(),
      });
    if (peutPublier && etat && (nonVu || annonce || suspendu)) {
      const gestes = suspendu
        ? (["reprendre"] as const)
        : nonVu
          ? (["depublier", "remplacer"] as const)
          : (["suspendre"] as const);
      const noms = {
        reprendre: "Reprendre…",
        depublier: "Dépublier…",
        remplacer: "Remplacer…",
        suspendre: "Suspendre…",
      } as const;
      for (const geste of gestes)
        panneaux.push({
          libelle: noms[geste],
          titre: noms[geste].replace("…", ""),
          contenu: <GesteChallenge geste={geste} id={c.id} version={c.version} />,
        });
    }
    if (peutDeciderAnnonce)
      panneaux.push({
        libelle: "Annoncer…",
        titre: "Annoncer ce challenge",
        contenu: (
          <>
            <p className="mb-3">
              Ce challenge a été publié sans annonce par e-mail. Vous pouvez décider de
              l&apos;annoncer maintenant : l&apos;e-mail partira au prochain passage du matin, une
              seule fois par apporteur.{" "}
              <Link
                href={`/fr/${adminPrefix}/emails/gabarits/apporteur-challenge-annonce`}
                className="underline"
              >
                Voir l&apos;e-mail
              </Link>
            </p>
            {formAnnonce()}
          </>
        ),
      });
    if (c.statut === "publie" && peutPublier && !retraitRefuse)
      panneaux.push({
        libelle: "Archiver…",
        titre: "Archiver ce challenge",
        classe: "admin-button-ghost admin-button-ghost-danger",
        contenu: formArchiver(),
      });

    const replis: Array<{ titre: string; ouvert?: boolean; contenu: React.ReactNode }> = [];
    if (peutPublier && modifiable && etat)
      replis.push({ titre: "Modifier", contenu: <Modifier c={c} e={etat} /> });
    if (brouillonModifiable && !(peutPublier && modifiable))
      replis.push({ titre: "Le brouillon", ouvert: true, contenu: corpsBrouillon() });
    if (brouillonModifiable)
      replis.push({
        titre: "Ce que verront les apporteurs",
        contenu: (
          <div id="reglement">
            {apercuAffiche}
            <EncartApercu vue={vue} accueil={accueil} regleDeChacun={propre} {...reserveApercu} />
            <pre className="mt-3 max-h-80 overflow-auto rounded-lg border p-3 whitespace-pre-wrap">
              {c.reglement}
            </pre>
          </div>
        ),
      });
    else
      replis.push({
        titre: "Règlement et détails",
        contenu: (
          <div id="reglement">
            {detailsPublie()}
            {c.statut !== "brouillon" ? (
              <>
                {apercuAffiche}
                <EncartApercu vue={vue} regleDeChacun={propre} {...reserveApercu} />
              </>
            ) : null}
          </div>
        ),
      });
    if (registre)
      replis.push({
        titre: "Accords du règlement",
        contenu: <AccordsDuReglement lignes={registre} />,
      });
    if (paliersPublies)
      replis.push({
        titre: "Améliorer pour tous",
        contenu: <AmeliorerPourTous challengeId={c.id} paliers={paliersPublies} />,
      });
    if (peutAjouterCartes)
      replis.push({
        titre: "Cartes de l'affiche",
        contenu: (
          <>
            <TexteCartes />
            {formCartes()}
          </>
        ),
      });

    return (
      <FicheDessin
        retourHref={retour}
        titre={titreAffiche}
        description={`${LIBELLE_PRODUIT[c.produit]} · ${periodeCourte(c.debutLe, c.finLe)}`}
        moment={moment}
        messageOk={messageRetour(sp.retour)}
        messageErreur={messageErreur(sp.erreur)}
        etat={
          [etat ? phraseDEtat(c, etat) : null, phraseProgrammee].filter(Boolean).join(" ") || null
        }
        niveaux={niveauxDessin}
        dates={{
          debutLe: c.debutLe,
          finLe: c.finLe,
          paiementJusquAu: c.paiementJusquAu,
          aujourdhui,
        }}
        pdfHref={apercuAffiche ? `${retour}/${c.id}/affiche/pdf` : null}
        reglementHref="#reglement"
        pageA4Href={apercuAffiche ? `${retour}/${c.id}/affiche` : null}
        emails={c.annonceDecision === "envoyee" ? nbEnvoyes : null}
        primes={lienPrimes ? nbPrimes : undefined}
        lienPrimes={lienPrimes ? `${retour}/${c.id}/primes` : null}
        panneaux={panneaux}
        replis={replis}
        motifRefus={brouillonModifiable && !peutPublier ? MOTIF_REFUS.publier_challenge : null}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={retour} className="text-[length:var(--text-admin-sm)] underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title={titreAffiche}
        description={`${LIBELLE_PRODUIT[c.produit]} · du ${dateFr(c.debutLe)} au ${dateFr(c.finLe)} · ${
          c.niveaux
            ? libelleNiveaux(c.niveaux.map((n) => montantEnLettres(n.montantHtCents)))
            : `${montantEnLettres(c.primeHtCents)} HT`
        }`}
        actions={
          lienPrimes ? (
            <Link href={`${retour}/${c.id}/primes`} className="admin-button-secondary">
              {nbPrimes === null
                ? "Primes (nombre indisponible)"
                : nbPrimes > 0
                  ? `Primes à valider (${nbPrimes})`
                  : "Primes"}
            </Link>
          ) : null
        }
      />
      {messageRetour(sp.retour) ? (
        <p role="status" className="admin-alert admin-alert-success">
          {messageRetour(sp.retour)}
        </p>
      ) : null}
      {messageErreur(sp.erreur) ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {messageErreur(sp.erreur)}
        </p>
      ) : null}

      {etat ? <EtatEtGestesChallenge c={c} e={etat} peutPublier={peutPublier} /> : null}
      {phraseProgrammee ? <p data-testid="publication-programmee">{phraseProgrammee}</p> : null}

      {registre ? <AccordsDuReglement lignes={registre} /> : null}
      {paliersPublies ? <AmeliorerPourTous challengeId={c.id} paliers={paliersPublies} /> : null}

      {c.statut === "brouillon" && peutEcrire ? (
        <>
          <AdminCard as="section">
            <h2 className="mb-[var(--space-admin-3)] font-semibold">Brouillon</h2>
            {corpsBrouillon()}
          </AdminCard>
          {challengesPaliersActifs() ? (
            <AdminCard as="section">
              <details>
                <summary className="min-h-[44px] cursor-pointer content-center">
                  Mettre ce brouillon à l&apos;écart
                </summary>
                {formEcarter()}
              </details>
            </AdminCard>
          ) : null}
          {peutPublier ? (
            <AdminCard as="section">
              <h2 className="mb-[var(--space-admin-3)] font-semibold">Publier</h2>
              <p className="mb-[var(--space-admin-3)]">
                Voici ce que verront les apporteurs. Enregistrez d&apos;abord toute modification.
              </p>
              {c.paiementJusquAu === null ? (
                <p role="alert" className="mb-[var(--space-admin-3)] font-semibold">
                  Indiquez la date limite de paiement du client avant de publier.
                </p>
              ) : null}
              {apercuAffiche}
              <EncartApercu vue={vue} accueil={accueil} regleDeChacun={propre} {...reserveApercu} />
              <pre className="mt-[var(--space-admin-3)] max-h-80 overflow-auto rounded-lg border p-3 whitespace-pre-wrap">
                {c.reglement}
              </pre>
              {formPublier()}
            </AdminCard>
          ) : (
            <p>{MOTIF_REFUS.publier_challenge}</p>
          )}
        </>
      ) : (
        <AdminCard as="section">
          {detailsPublie()}
          {c.statut !== "brouillon" ? (
            <>
              {apercuAffiche}
              <EncartApercu vue={vue} regleDeChacun={propre} {...reserveApercu} />
            </>
          ) : null}
        </AdminCard>
      )}
      {peutAjouterCartes ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold">Cartes de l&apos;affiche</h2>
          <TexteCartes />
          {formCartes()}
        </AdminCard>
      ) : null}
      {peutDeciderAnnonce ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold">Annoncer ce challenge</h2>
          <p className="mb-[var(--space-admin-3)]">
            Ce challenge a été publié sans annonce par e-mail. Vous pouvez décider de
            l&apos;annoncer maintenant : l&apos;e-mail partira au prochain passage du matin, une
            seule fois par apporteur.{" "}
            <Link
              href={`/fr/${adminPrefix}/emails/gabarits/apporteur-challenge-annonce`}
              className="underline"
            >
              Voir l&apos;e-mail
            </Link>
          </p>
          {formAnnonce()}
        </AdminCard>
      ) : null}
      {c.statut === "publie" && peutPublier && !retraitRefuse ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold text-[color:var(--color-admin-accent)]">
            Zone sensible
          </h2>
          {formArchiver()}
        </AdminCard>
      ) : null}
    </div>
  );
}

/** La durée de « Premiers pas » lue sur la référence de ce challenge réservé ; `null` : illisible. */
async function lireJoursDePremiersPas(id: string): Promise<number | null> {
  const l = await prisma.challengeApporteur.findUnique({
    where: { id },
    select: { reserveApresId: true },
  });
  if (!l?.reserveApresId) return null;
  return (await reservationDe(l.reserveApresId))?.dureeJours ?? null;
}

/** Ce que la carte de l'Accueil lit du challenge lui-même : aucune donnée d'apporteur. */
async function lireApercuAccueil(c: {
  id: string;
  seuil: number;
  primeHtCents: number;
  reglement: string;
}) {
  const l = await prisma.challengeApporteur.findUnique({
    where: { id: c.id },
    select: {
      version: true,
      niveau: true,
      acceptationRequise: true,
      typeLigne: true,
      cumulMention: true,
    },
  });
  if (!l) return null;
  const paliers = await lirePaliers([
    {
      id: c.id,
      seuil: c.seuil,
      primeHtCents: c.primeHtCents,
      version: l.version,
      niveau: l.niveau,
    },
  ]);
  return {
    paliers: paliers.get(c.id) ?? null,
    acceptationDemandee: acceptationDemandee({ ...l, id: c.id, reglement: c.reglement }),
    reglement: c.reglement,
    niveau: l.niveau,
    typeLigne: l.typeLigne,
    cumulMention: l.cumulMention === true,
  };
}

/** La phrase du geste « cartes de l'affiche », la même aux deux dessins. */
function TexteCartes() {
  return (
    <p className="mb-[var(--space-admin-3)]">
      {
        "Ce challenge a été publié sans les cartes de son affiche. Ce geste ajoute la carte « Sous 30 jours » au calendrier (versement au plus tard 30 jours après le paiement de la dernière Journée qui atteint le seuil), si le règlement publié le dit. Le règlement et son empreinte ne changent pas ; le geste se pose une seule fois."
      }
    </p>
  );
}
