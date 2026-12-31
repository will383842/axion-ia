// Page « Sécurité » : 30 derniers jours, en français simple. Lecture seule, réservée au
// super-administrateur et à l'administrateur. Elle n'affirme jamais que tout va bien : elle dit ce
// qui est enregistré, et ce qu'elle ne sait pas.
import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { peutVoirSecurite } from "@/server/auth/habilitations";
import {
  JOURS_SYNTHESE,
  lireSyntheseSecurite,
  type Analyse,
  type Compte,
  type Retrouve,
  type Signatures,
} from "@/server/securite/synthese";

export const dynamic = "force-dynamic";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function chiffre(c: Compte | null): string {
  if (!c) return "Illisible";
  return `${c.auMoins ? "Au moins " : ""}${c.nombre}`;
}

function Ligne({ titre, valeur, detail }: { titre: string; valeur: string; detail: string }) {
  return (
    <AdminCard>
      <h2 className="admin-h2">{titre}</h2>
      <p className="admin-meta-block">
        <strong>{valeur}</strong>
      </p>
      <p className="admin-meta">{detail}</p>
    </AdminCard>
  );
}

function texteSignatures(s: Signatures): [string, string] {
  if (s.etat === "sans-reponse") {
    return ["Antivirus sans réponse", "Les fichiers ne peuvent pas être contrôlés en ce moment."];
  }
  if (s.etat === "inconnu") {
    return ["Âge inconnu", "L'antivirus répond, sans dire de quand datent ses signatures."];
  }
  if (s.etat === "anciennes") {
    return [`Trop anciennes : ${jour(s.le)}`, "Plus de 48 heures : la mise à jour est à vérifier."];
  }
  return [`Du ${jour(s.le)}`, "Moins de 48 heures au moment de l'affichage."];
}

function lien(prefixe: string, r: Retrouve): string | null {
  const d = r.dossier;
  if (d?.type === "JobApplication") return `/fr/${prefixe}/contacts/candidatures/${d.id}`;
  if (d?.type === "Submission") return `/fr/${prefixe}/contacts/messages/${d.id}`;
  return null;
}

function EtatDuPassage({ p }: { p: Extract<Analyse, { etat: "commencee" }>["dernierPassage"] }) {
  if (!p) {
    return (
      <p className="admin-meta-block">
        <strong>Aucun passage terminé : ces comptes ne prouvent rien.</strong>
      </p>
    );
  }
  return (
    <p className="admin-meta-block">
      <strong>
        Dernier passage le {jour(p.le)} : {pluriel(p.restants, "restant")}.
        {p.illisibles.length > 0
          ? ` Illisible : ${p.illisibles.join(", ")}. L'analyse est incomplète.`
          : ""}
        {p.nonLus > 0
          ? ` ${pluriel(p.nonLus, "fichier")} impossible${p.nonLus > 1 ? "s" : ""} à lire.`
          : ""}
      </strong>
    </p>
  );
}

function AnalyseAnciens({ a, prefixe }: { a: Analyse | null; prefixe: string }) {
  return (
    <AdminCard>
      <h2 className="admin-h2">Analyse des anciens fichiers</h2>
      {!a ? (
        <p className="admin-meta-block">Illisible.</p>
      ) : a.etat === "jamais" ? (
        <p className="admin-meta-block">
          <strong>Pas encore lancée.</strong> Les fichiers reçus avant l&apos;antivirus n&apos;ont
          pas été passés en revue par elle.
        </p>
      ) : (
        <>
          <p className="admin-meta-block">
            <strong>
              {pluriel(a.analyses, "analysé")}, {pluriel(a.infectes, "infecté")}, {a.aRevoir} à
              revoir
            </strong>
          </p>
          <EtatDuPassage p={a.dernierPassage} />
          <p className="admin-meta">
            « À revoir » : pas de réponse de l&apos;antivirus, ou fichier trop gros pour lui. Ce
            compte ne dit pas que tous les fichiers ont été analysés.
          </p>
          {a.infectesListe.length > 0 ? (
            <ul className="admin-meta space-y-1">
              {a.infectesListe.map((r, i) => {
                const href = lien(prefixe, r);
                return (
                  <li key={i}>
                    Fichier infecté, gardé et bloqué : {r.nature}
                    {href ? (
                      <>
                        {" · "}
                        <Link href={href} className="admin-link">
                          Ouvrir le dossier
                        </Link>
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      )}
    </AdminCard>
  );
}

export default async function PageSecurite({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  if (!peutVoirSecurite((session.user as { role?: string }).role)) {
    return (
      <AccesRefuse
        motif="La page « Sécurité » est réservée au super-administrateur et à l'administrateur."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  }

  const s = await lireSyntheseSecurite();
  const [valeurSignatures, detailSignatures] = texteSignatures(s.signatures);
  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Sécurité"
        description={`Ce qui est enregistré sur les ${JOURS_SYNTHESE} derniers jours. Un zéro veut dire « rien d'enregistré », pas « aucun risque ».`}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Ligne
          titre="Connexions refusées"
          valeur={chiffre(s.connexionsRefusees)}
          detail="Essais de connexion à la console qui n'ont pas abouti."
        />
        <Ligne
          titre="Appareils nouveaux"
          valeur={chiffre(s.appareilsNouveaux)}
          detail="Connexions réussies depuis un appareil que la console ne connaissait pas."
        />
        <Ligne
          titre="Fichiers infectés"
          valeur={chiffre(s.fichiersInfectes)}
          detail="Fichiers reçus ou relus dans lesquels l'antivirus a trouvé un risque."
        />
        <Ligne
          titre="Champ piège"
          valeur={chiffre(s.champPiege)}
          detail="Envois de formulaires écartés par le champ invisible, le plus souvent des robots."
        />
        <Ligne
          titre="Signatures de l'antivirus"
          valeur={valeurSignatures}
          detail={detailSignatures}
        />
        <Ligne
          titre="Dernier contrôle du serveur"
          valeur="Non relié"
          detail="La console ne reçoit pas encore le résultat de ce contrôle : elle ne peut rien en dire."
        />
      </div>
      <div className="mt-4">
        <AnalyseAnciens a={s.analyse} prefixe={adminPrefix} />
      </div>
    </AdminPageShell>
  );
}
