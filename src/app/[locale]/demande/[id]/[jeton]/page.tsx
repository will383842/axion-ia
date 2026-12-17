/**
 * Page signée du CLIENT (régime garde, lot L5, plan § 8) : choisir un moment de rappel, ou dire « je n'ai pas
 * été appelé(e) ».
 *
 * - Le GET AFFICHE, il n'écrit jamais ; le bouton POSTE vers `/api/demande-client`, qui revérifie le jeton.
 * - `noindex`, `Referrer-Policy: no-referrer`, aucune donnée personnelle ni nom de collaborateur dans la page
 *   ni dans l'adresse (un identifiant opaque et le jeton signé).
 * - Interrupteur `equipe.garde_temoin_client` éteint : « page indisponible », aucune lecture de la demande.
 * - Français seulement (EN désactivé, AGENTS.md).
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireLienClient } from "@/lib/equipe/lien-demande-client";
import { libelleCreneau } from "@/lib/equipe/libelle-creneau";
import { creneauxProposes, lireVueClient } from "@/server/equipe/demandes/client-garde";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Votre demande · Axion-IA.com",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

interface Props {
  params: Promise<{ locale: string; id: string; jeton: string }>;
  searchParams: Promise<{ statut?: string }>;
}

const carte = "mx-auto my-12 max-w-xl rounded-lg border border-border bg-white p-6 text-fg";
const titreStyle = "font-display text-2xl";
const boutonPlein =
  "inline-flex min-h-12 items-center justify-center rounded-md bg-terracotta px-5 text-white";
const boutonContour =
  "inline-flex min-h-12 items-center justify-center rounded-md border border-terracotta px-5 text-terracotta";

function Message({ titre, texte }: { titre: string; texte: string }) {
  return (
    <main className={carte} role="status">
      <h1 className={titreStyle}>{titre}</h1>
      <p className="mt-3">{texte}</p>
    </main>
  );
}

function Formulaire({
  id,
  jeton,
  valeur,
  libelle,
  contour,
}: {
  id: string;
  jeton: string;
  valeur: string;
  libelle: string;
  contour?: boolean;
}) {
  return (
    <form method="POST" action="/api/demande-client">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <input type="hidden" name="valeur" value={valeur} />
      <button type="submit" className={contour ? boutonContour : boutonPlein}>
        {libelle}
      </button>
    </form>
  );
}

export default async function PageDemandeClient({ params, searchParams }: Props) {
  const { locale, id, jeton } = await params;
  if (locale !== "fr") notFound();
  const { statut } = await searchParams;

  const lecture = lireLienClient(id, jeton);
  if (!lecture.ok) {
    return lecture.motif === "expire" ? (
      <Message
        titre="Ce lien a expiré"
        texte="Répondez à l'e-mail reçu : Axion-IA.com vous rappelle."
      />
    ) : (
      <Message
        titre="Ce lien n'est pas valable"
        texte="Répondez à l'e-mail reçu : Axion-IA.com vous répond."
      />
    );
  }

  if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeTemoinClient))) {
    return (
      <Message titre="Page indisponible" texte="Cette page n'est pas disponible pour le moment." />
    );
  }

  if (statut === "ok") return <Message titre="Merci, c'est noté" texte="Nous vous rappelons." />;
  if (statut === "deja") {
    return <Message titre="C'est déjà noté" texte="Votre réponse a déjà été enregistrée. Merci." />;
  }
  if (statut === "expire") {
    return <Message titre="Ce lien a expiré" texte="Répondez à l'e-mail reçu." />;
  }
  if (statut === "limite" || statut === "indisponible" || statut === "invalide") {
    return (
      <Message
        titre="Un instant"
        texte="Votre réponse n'a pas pu être enregistrée. Réessayez dans un moment."
      />
    );
  }

  const vue = await lireVueClient(id);
  if (!vue || !vue.rappelPersonneAt) {
    return (
      <Message titre="Page indisponible" texte="Cette page n'est pas disponible pour le moment." />
    );
  }

  if (lecture.action === "rien_recu") {
    if (vue.clientRienRecuAt) {
      return (
        <Message titre="C'est déjà noté" texte="Votre réponse a déjà été enregistrée. Merci." />
      );
    }
    return (
      <main className={carte}>
        <h1 className={titreStyle}>Vous n&apos;avez pas été appelé(e) ?</h1>
        <p className="mt-3">Dites-le-nous d&apos;un clic : nous vous rappelons.</p>
        <div className="mt-6">
          <Formulaire
            id={id}
            jeton={jeton}
            valeur="rien_recu"
            libelle="Je n'ai pas été appelé(e)"
          />
        </div>
      </main>
    );
  }

  if (vue.clientCreneau) {
    return <Message titre="C'est déjà noté" texte="Votre choix a déjà été enregistré. Merci." />;
  }
  const tuiles = creneauxProposes(vue.rappelPersonneAt)
    .map((code) => ({ code, l: libelleCreneau(code) }))
    .filter((t): t is { code: string; l: NonNullable<typeof t.l> } => t.l !== null);
  return (
    <main className={carte}>
      <h1 className={titreStyle}>Choisir quand être rappelé(e)</h1>
      <p className="mt-3">Un clic sur le moment qui vous convient.</p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        {tuiles.map((t) => (
          <Formulaire
            key={t.code}
            id={id}
            jeton={jeton}
            valeur={t.code}
            libelle={t.code === "peu_importe" ? "Peu importe" : t.l.court}
            contour={t.code !== "peu_importe"}
          />
        ))}
      </div>
      <p className="mt-8">Aucun message reçu ?</p>
      <div className="mt-3">
        <Formulaire
          id={id}
          jeton={jeton}
          valeur="rien_recu"
          libelle="Je n'ai pas été appelé(e)"
          contour
        />
      </div>
    </main>
  );
}
