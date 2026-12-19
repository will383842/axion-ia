// « RETROUVER MON ESPACE » (décision de Will, 2026-10-09).
//
// `/apporteur/dossier/retrouver` : l'apporteur qui a perdu son lien tape son adresse e-mail et
// reçoit le lien de son espace. Segment STATIQUE : il passe avant `[id]` et hérite des en-têtes
// de `/apporteur/dossier/*` (noindex, `Referrer-Policy: same-origin`, CSP), sans détour par le
// préfixe de langue (`src/proxy.ts` exclut `apporteur/dossier/`).

import type { Metadata } from "next";

import { pageNouvelle } from "@/lib/refonte/choix";
import { espaceV10Actif } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

import { EcranAcces } from "../[id]/[jeton]/_v10/acces/EcranAcces";
import { LienEnvoye } from "../[id]/[jeton]/_v10/acces/LienEnvoye";
import { TEXTES_ACCES } from "../[id]/[jeton]/_v10/textes-v10/acces";
import { Coquille } from "../[id]/[jeton]/Coquille";

import { FormulaireRetrouver } from "./FormulaireRetrouver";

const metadataActuelle: Metadata = {
  title: { absolute: "Retrouver mon espace d'apporteur — Axion-IA.com" },
  robots: { index: false, follow: false },
};

export async function generateMetadata(): Promise<Metadata> {
  // Refonte 2027 : titre de la nouvelle porte seulement si la clé vaut « nouvelle » ou en aperçu admin (toujours `noindex`).
  if (await pageNouvelle("porte-apporteur", "fr")) {
    const { TITRE_META } = await import("./_v2027/contenu-2027");
    return { title: { absolute: TITRE_META }, robots: { index: false, follow: false } };
  }
  return metadataActuelle;
}

export default async function RetrouverMonEspacePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const deconnecte = (await searchParams).deconnecte === "1";
  // Refonte 2027 : nouvelle porte derrière la clé « porte-apporteur » (éteinte = page actuelle, inchangée).
  if (await pageNouvelle("porte-apporteur", "fr")) {
    const { PorteApporteur2027 } = await import("./_v2027/PorteApporteur");
    return <PorteApporteur2027 deconnecte={deconnecte} />;
  }
  if (espaceV10Actif()) {
    const t = TEXTES_ACCES.retrouver;
    return (
      <EcranAcces titre={t.titre} phrase={t.phrase}>
        {deconnecte ? (
          <p role="status" className="bg-sage-soft text-fg rounded-2xl p-4 text-[18px] font-bold">
            {t.deconnecte}
          </p>
        ) : null}
        <FormulaireRetrouver apresEnvoi={<LienEnvoye />} />
      </EcranAcces>
    );
  }
  return (
    <Coquille>
      {deconnecte ? (
        <p role="status" className="bg-sage-soft text-fg rounded-2xl p-4 text-[16px] font-bold">
          Vous êtes déconnecté. Le lien que vous utilisiez ne fonctionne plus. Recevez un nouveau
          lien par e-mail ci-dessous.
        </p>
      ) : null}
      <h1 className="font-serif text-[28px] leading-tight font-medium">
        {deconnecte ? "Recevoir mon lien de connexion" : "Retrouver mon espace"}
      </h1>
      <p className="text-fg-soft mt-3 text-[16px] leading-relaxed">
        Vous êtes apporteur d&apos;affaires du réseau Axion-IA.com et vous ne retrouvez plus le lien
        de votre espace ? Indiquez l&apos;adresse e-mail que vous nous avez donnée : nous vous
        renvoyons votre lien personnel.
      </p>
      <FormulaireRetrouver />
    </Coquille>
  );
}
