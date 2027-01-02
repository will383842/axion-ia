// MA PAGE SUR LE SITE — l'accord donné depuis l'espace, après la signature.
//
// `/apporteur/dossier/<id>/<jeton>/ma-page/sur-le-site` : même case et mêmes textes qu'à la signature, choix du
// département ou de la ville, jamais pré-cochée. Derrière `equipe.accord_provisoire_signature` : éteint, lien faux,
// dossier non signé, mode restreint ou résilié → la page neutre (jamais un 404). Serveur, jamais indexée.

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import {
  slugPageProvisoireEnLigne,
  surLeSiteProposable,
} from "@/features/apporteurs-reseau/page-provisoire-espace";
import { departementsProposes } from "@/features/apporteurs-reseau/page-provisoire-regles";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { Coquille, EcranInvalide } from "../../Coquille";
import { CorpsB } from "../../_communs/CorpsB";
import { EspaceCadre } from "../../EspaceCadre";
import { FormulaireSurLeSite } from "./FormulaireSurLeSite";
import { MessageApresAccord } from "./MessageApresAccord";
import { TEXTES_SUR_LE_SITE as T } from "./textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Ma page sur le site — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4";

const MESSAGES_ERREUR: Readonly<Record<string, string>> = {
  case: T.erreurCase,
  indisponible: T.erreurIndisponible,
  emprunt: T.erreurEmprunt,
  erreur: T.erreurGenerique,
  deja: T.dejaDonne,
  // Le message du lieu est celui de la signature (département ou commune non reconnus).
  lieu: "Choisissez le département où vous travaillez. Si vous donnez une ville, vérifiez son orthographe ou choisissez le département.",
};

function premier(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function SurLeSite({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const q = (await searchParams) ?? {};
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) {
    return (
      <Coquille>
        <EcranInvalide />
      </Coquille>
    );
  }
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  // Interrupteur éteint : l'adresse directe ne montre rien, elle renvoie vers l'accueil de l'espace.
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.accordProvisoireSignature))) redirect(base);
  const ok = premier(q["ok"]);
  const erreur = MESSAGES_ERREUR[premier(q["e"])];
  const proposable = await surLeSiteProposable(dossier.id);
  // Le lien n'est lu que pour le message de réussite, et seulement si la page est vraiment en ligne.
  const slug = ok === "1" ? await slugPageProvisoireEnLigne(dossier.id) : null;
  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      sousTitre={T.sousTitre}
    >
      <CorpsB v10={espaceV10Pour(dossier.id)}>
        <MessageApresAccord ok={ok} slug={slug} />
        {erreur ? (
          <p role="alert" className="text-terracotta-deep mt-5 text-[17px] font-bold">
            {erreur}
          </p>
        ) : null}
        {proposable ? (
          <div className="mt-5">
            <FormulaireSurLeSite
              id={dossier.id}
              jeton={jeton}
              departements={departementsProposes()}
            />
          </div>
        ) : null}
        <a href={base} className={`${LIEN} mt-4`}>
          {espaceV10Pour(dossier.id) ? "Retour à l'accueil" : T.retourEspace}
        </a>
      </CorpsB>
    </EspaceCadre>
  );
}
