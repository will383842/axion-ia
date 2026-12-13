/** Libellés de l'historique des connexions (console). Dates en heure de Paris. */
import { LIBELLE_EVENEMENT } from "@/features/apporteurs-reseau/journal-connexions-regles";

export { LIBELLE_EVENEMENT };

export type TonConnexion = "success" | "destructive" | "neutral";

export function tonDe(evenement: string): TonConnexion {
  if (evenement === "ouverture") return "success";
  if (evenement.startsWith("echec_")) return "destructive";
  return "neutral";
}

/** Un mot accompagne toujours la pastille : la couleur n'est jamais seule porteuse de sens. */
export const MOT_TON: Record<TonConnexion, string> = {
  success: "Réussi",
  destructive: "Échec",
  neutral: "Info",
};

const LIEU_APPAREIL: Record<string, string> = {
  telephone: "Téléphone",
  tablette: "Tablette",
  ordinateur: "Ordinateur",
};

export function libelleAppareil(a: {
  appareil: string | null;
  systeme: string | null;
  navigateur: string | null;
}): string {
  const type = a.appareil ? (LIEU_APPAREIL[a.appareil] ?? null) : null;
  const morceaux = [type, a.systeme, a.navigateur].filter((x): x is string => !!x);
  return morceaux.length > 0 ? morceaux.join(" · ") : "Appareil inconnu";
}

const NOMS_PAYS = new Intl.DisplayNames(["fr"], { type: "region" });

export function libelleLieu(pays: string | null, ville: string | null): string {
  let nomPays: string | null = null;
  if (pays) {
    try {
      nomPays = NOMS_PAYS.of(pays) ?? pays;
    } catch {
      nomPays = pays;
    }
  }
  const m = [ville, nomPays].filter((x): x is string => !!x);
  return m.length > 0 ? m.join(", ") : "Lieu inconnu";
}

const FORMAT_LONG = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});
const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

/** « mercredi 2 décembre à 18 h 42 » */
export function dateLongue(d: Date): string {
  return FORMAT_LONG.format(d).replace(/\s(?:à\s)?(\d{2}):(\d{2})$/, " à $1 h $2");
}

export function dateJour(d: Date): string {
  return FORMAT_JOUR.format(d);
}

export function detailLigne(l: {
  evenement: string;
  nombre: number;
  debutAt: Date;
  finAt: Date | null;
}): string | null {
  if (l.evenement === "ouverture") {
    const pages = `${l.nombre} page${l.nombre > 1 ? "s" : ""}`;
    const minutes = l.finAt ? Math.round((l.finAt.getTime() - l.debutAt.getTime()) / 60_000) : 0;
    return minutes >= 1 ? `${pages} · ${minutes} min` : pages;
  }
  if (l.evenement.startsWith("echec_") && l.nombre > 1) return `${l.nombre} tentatives`;
  return null;
}

export const TEXTES = {
  titre: "Connexions à son espace",
  suivi: (d: Date) => `Suivi depuis le ${dateJour(d)}. L'adresse IP n'est jamais gardée en clair.`,
  vide: (d: Date) => `Aucune connexion enregistrée depuis le ${dateJour(d)}.`,
  indisponible: "Lecture impossible",
  indisponibleDetail:
    "L'historique ne peut pas être lu pour le moment. Réessayez dans quelques minutes.",
  renvoyer: "Renvoyer son lien",
  jamais: (d: Date) => `Pas encore de connexion enregistrée (suivi depuis le ${dateJour(d)})`,
  derniere: "Dernière connexion",
  afficherAuto: (n: number) =>
    `${n} ouverture${n > 1 ? "s" : ""} automatique${n > 1 ? "s" : ""} (logiciel de messagerie) masquée${n > 1 ? "s" : ""} — afficher`,
  masquerAuto: "Masquer les ouvertures automatiques",
  automatique: "ouverture automatique",
} as const;
