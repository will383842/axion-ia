// Campagnes (lot L4 de F156) : quatre groupes de cartes. Le cadre (menu + garde) vient du layout.
// « + Nouvelle campagne » ouvre le panneau `#nouvelle` de cette page (F159) : formulaire simple, puis
// récapitulatif calculé par le serveur. L'assistant complet reste accessible depuis le récapitulatif.
import { auth } from "@/auth";
import { AvertissementBrouillons } from "@/features/console-contenus/AvertissementBrouillons";
import { compterBrouillonsOuNull } from "@/features/console-contenus/brouillons-en-attente";
import { SansAccesCampagnes } from "@/features/console-contenus/campagnes/acces";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { Archivees, Cartes, type Campagne } from "@/features/console-contenus/campagnes/Cartes";
import { Nouvelle, type ValeursFormulaire } from "@/features/console-contenus/campagnes/Nouvelle";
import { Recap } from "@/features/console-contenus/campagnes/Recap";
import { Lancer } from "@/features/console-contenus/campagnes/Lancer";
import { TitresNouvelle } from "@/features/console-contenus/campagnes/Titres";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import {
  lireSaisie,
  lireSaisieNavigateur,
} from "@/features/console-contenus/campagnes/garde-saisie";
import { lireLancement } from "@/features/console-contenus/campagnes/lire-lancer";
import { lireStatsCampagnes } from "@/features/console-contenus/campagnes/lire-stats";
import {
  lireContexteNouvelle,
  regionsAvecVilles,
} from "@/features/console-contenus/campagnes/lire-nouvelle";
import {
  assainirChamps,
  champsDepuisPaires,
  debutParDefaut,
  lireEntrees,
  planifierJourneeIA,
  planifierNouvelle,
  THEME_JOURNEE_IA,
} from "@/features/console-contenus/campagnes/nouvelle-pure";
import { aujourdhuiParis } from "@/features/console-contenus/dates-paris";
import { lienConsole } from "@/features/console-contenus/liens";
import { peutEcrire } from "@/server/auth/habilitations";
import { listCampaigns } from "@/server/actions/content-gen/coverage";

export const dynamic = "force-dynamic";

// Pas de repli silencieux : une panne de lecture remonte à `error.tsx`.
async function lireCampagnes(): Promise<Campagne[]> {
  const [actives, finies] = await Promise.all([
    listCampaigns({ view: "active", pageSize: 200 }),
    listCampaigns({ view: "terminated", pageSize: 200 }),
  ]);
  return [...actives.rows, ...finies.rows];
}

/** Lecture à part : en panne, « indisponible », sans cacher les autres campagnes. */
async function lireArchivees(): Promise<Campagne[] | null> {
  try {
    return [...(await listCampaigns({ view: "archived", pageSize: 200 })).rows];
  } catch (erreur) {
    console.error("[campagnes] archivées indisponibles", erreur);
    return null;
  }
}

/** En panne, les cartes restent affichées et le disent. */
async function lireStats(campagnes: ReadonlyArray<Campagne>) {
  try {
    return await lireStatsCampagnes(campagnes.map((c) => c.id));
  } catch (erreur) {
    console.error("[campagnes] chiffres indisponibles", erreur);
    return null;
  }
}

type Requete = Record<string, string | string[] | undefined>;

/** Lit les 5 champs de l'URL ; le récapitulatif n'est calculé que si le formulaire a été envoyé. */
async function preparerNouvelle(requete: Requete, maintenant: Date) {
  const champs = champsDepuisPaires(
    Object.entries(requete).flatMap(([k, v]) =>
      (Array.isArray(v) ? v : [v]).map((x) => [k, x] as const),
    ),
  );
  const envoye = requete["recap"] !== undefined;
  // Préremplissage : valeurs de l'URL revalidées par liste blanche (jamais recopiées brutes).
  const sures = assainirChamps(champs);
  const valeurs: ValeursFormulaire = {
    theme: sures.theme ?? "",
    familles: sures.famille ?? [],
    region: sures.region ?? "",
    nombre: sures.nombre ?? "",
    rythme: sures.rythme ?? "",
    debut: sures.debut || debutParDefaut(maintenant),
  };
  if (!envoye) return { valeurs, erreurs: [] as string[], entrees: null, plan: null };
  const lecture = lireEntrees(champs, maintenant);
  if (!lecture.ok) return { valeurs, erreurs: [...lecture.erreurs], entrees: null, plan: null };
  // Journée IA : pas de récapitulatif chiffré ici, la liste de titres d'abord.
  if (lecture.entrees.theme === THEME_JOURNEE_IA) {
    const essai = planifierJourneeIA(lecture.entrees, []);
    return {
      valeurs,
      erreurs: essai.ok ? [] : [essai.message],
      entrees: essai.ok ? lecture.entrees : null,
      plan: null,
    };
  }
  const plan = planifierNouvelle(lecture.entrees, await lireContexteNouvelle(maintenant));
  return { valeurs, erreurs: [] as string[], entrees: lecture.entrees, plan };
}

export default async function PageCampagnes({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { adminPrefix } = await params;
  const requete = (await searchParams) ?? {};
  const premier = (v: string | string[] | undefined): string | undefined =>
    Array.isArray(v) ? v[0] : v;
  const erreur = premier(requete["erreur"])?.slice(0, 300);
  const fait = premier(requete["fait"])?.slice(0, 300);
  const ouvert = premier(requete["nouvelle"]) === "1";
  // `?lancer=` est un GET qui n'écrit rien : la confirmation est un formulaire à part.
  const demande = premier(requete["lancer"]);
  const aLancer = demande && /^[A-Za-z0-9_-]{10,64}$/.test(demande) ? demande : null;
  const maintenant = new Date();
  const session = (await auth()) as {
    user?: { id?: string; role?: string | null } | null;
  } | null;
  if (!peutLancerCampagne(session?.user?.role)) {
    return (
      <Cadre adminPrefix={adminPrefix} actif="campagnes">
        <h1>
          Vos <em>campagnes</em>
        </h1>
        <SansAccesCampagnes />
      </Cadre>
    );
  }
  const ecriture = peutEcrire(session?.user?.role ?? null);
  const campagnes = await lireCampagnes();
  const [stats, brouillons, archivees] = await Promise.all([
    lireStats(campagnes),
    compterBrouillonsOuNull(),
    lireArchivees(),
  ]);
  const nouvelle = ouvert ? await preparerNouvelle(requete, maintenant) : null;
  const lancement = aLancer ? await lireLancement(aLancer, maintenant) : null;
  // Lancer est réservé aux administrateurs et aux éditeurs : plus étroit que `peutEcrire`.
  const peutLancer = peutLancerCampagne(session?.user?.role);
  // Après un refus : les titres tapés reviennent dans leur zone.
  const garde = premier(requete["saisie"]);
  const auteur = garde === "1" ? session?.user?.id : undefined;
  // « navigateur » : Redis était en panne au lancement refusé.
  const lireGardee = garde === "navigateur" ? lireSaisieNavigateur : lireSaisie;
  const auteurLancer = garde === "navigateur" ? session?.user?.id : auteur;
  const saisieLancer =
    auteurLancer && aLancer ? await lireGardee(auteurLancer, aLancer) : undefined;
  const saisieNouvelle = auteur && ouvert ? await lireSaisie(auteur, "nouvelle") : undefined;
  return (
    <Cadre adminPrefix={adminPrefix} actif="campagnes">
      <div className="cc-tete">
        <h1>
          Vos <em>campagnes</em>
        </h1>
        <a
          className="cc-btn cc-btn-p"
          href={`${lienConsole(adminPrefix, "campagnes", { nouvelle: 1 })}#nouvelle`}
        >
          + Nouvelle campagne
        </a>
      </div>
      <p className="cc-date">
        Une campagne = une série d&apos;articles sur un thème, écrits et publiés au fil des jours.
      </p>
      <AvertissementBrouillons adminPrefix={adminPrefix} brouillons={brouillons} />
      {/* Le message est rendu dans la section visée par l'adresse, visible au téléphone. */}
      {fait && !lancement ? (
        <p role="status" className="cc-camp-ok">
          <strong>Fait.</strong> {fait}
        </p>
      ) : null}
      {/* Avec un récapitulatif, c'est lui qui porte l'erreur. */}
      {erreur && !lancement && !nouvelle ? (
        <p role="alert" className="cc-camp-erreur">
          <strong>Action non faite.</strong> {erreur}
        </p>
      ) : null}
      {lancement ? (
        <Lancer
          adminPrefix={adminPrefix}
          plan={lancement}
          peutLancer={peutLancer}
          erreur={erreur}
          saisie={saisieLancer}
          fait={fait}
        />
      ) : null}
      <div id="nouvelle">
        {nouvelle ? (
          <>
            {erreur && !lancement ? (
              <p role="alert" className="cc-camp-erreur">
                <strong>Action non faite.</strong> {erreur}
              </p>
            ) : null}
            <Nouvelle
              saisieGardee={saisieNouvelle !== undefined}
              adminPrefix={adminPrefix}
              valeurs={nouvelle.valeurs}
              regions={regionsAvecVilles()}
              erreurs={nouvelle.erreurs}
              aujourdhui={aujourdhuiParis(maintenant)}
            />
            {nouvelle.entrees?.theme === THEME_JOURNEE_IA ? (
              <TitresNouvelle
                entrees={nouvelle.entrees}
                peutLancer={peutLancer}
                saisie={saisieNouvelle}
              />
            ) : null}
            {nouvelle.entrees && nouvelle.plan ? (
              <Recap
                adminPrefix={adminPrefix}
                entrees={nouvelle.entrees}
                plan={nouvelle.plan}
                peutLancer={peutLancer}
              />
            ) : null}
          </>
        ) : null}
      </div>
      <Cartes
        campagnes={campagnes}
        adminPrefix={adminPrefix}
        ecriture={ecriture}
        maintenant={maintenant}
        stats={stats}
      />
      <Archivees campagnes={archivees} adminPrefix={adminPrefix} />
    </Cadre>
  );
}
