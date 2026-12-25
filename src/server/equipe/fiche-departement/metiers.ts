// Fiche locale par département (LOCAL-1B, point 12) : LISTE FERMÉE des métiers qu'une fiche peut afficher.
//
// Module PUR. Une centaine de métiers courants des TPE, PME, associations et services. Le libellé affiché vient
// d'ICI, jamais du modèle ; la preuve reste exigée (le métier, ou l'une de ses variantes, doit figurer dans
// l'extrait). Un métier hors liste est refusé : en cas de doute, on refuse.
//
// Chaque entrée : forme au masculin, forme au féminin quand elle diffère (sinon `null`), variantes en plus.
// Les formes sont comparées sans accents ni casse, tiret et apostrophe lus comme une espace, au singulier comme
// au pluriel.

export interface MetierConnu {
  /** Libellé affiché (écrit par nous). */
  libelle: string;
  /** Toutes les écritures reconnues, normalisées par `normaliserMetier`. */
  variantes: readonly string[];
}

/** Sans accents ni casse ; tirets, apostrophes et espaces multiples lus comme une seule espace. */
export function normaliserMetier(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2010-\u2014\-'’`´]/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pluriels(forme: string): string[] {
  const mots = forme.split(" ");
  const s = (m: string) => (/[sxz]$/.test(m) ? m : `${m}s`);
  const premier = [s(mots[0]!), ...mots.slice(1)].join(" ");
  const dernier = [...mots.slice(0, -1), s(mots.at(-1)!)].join(" ");
  const tous = mots.map(s).join(" ");
  return [premier, dernier, tous];
}

function m(masculin: string, feminin: string | null = null, ...extras: string[]): MetierConnu {
  const libelle = feminin
    ? `${masculin} / ${feminin.charAt(0).toLowerCase()}${feminin.slice(1)}`
    : masculin;
  const formes = [masculin, ...(feminin ? [feminin] : []), ...extras].map(normaliserMetier);
  const variantes = new Set<string>();
  for (const f of formes) {
    variantes.add(f);
    for (const p of pluriels(f)) variantes.add(p);
  }
  return { libelle, variantes: [...variantes] };
}

export const METIERS: readonly MetierConnu[] = [
  // Administratif, gestion, direction
  m("Comptable"),
  m("Assistant administratif", "Assistante administrative"),
  m("Secrétaire"),
  m("Secrétaire médical", "Secrétaire médicale"),
  m("Gestionnaire de paie"),
  m("Responsable administratif", "Responsable administrative"),
  m("Directeur", "Directrice"),
  m("Chef de projet"),
  m("Chargé de mission", "Chargée de mission"),
  m("Coordinateur", "Coordinatrice"),
  m("Employé de bureau", "Employée de bureau"),
  m("Agent administratif", "Agente administrative"),
  m(
    "Chargé d'accueil",
    "Chargée d'accueil",
    "Agent d'accueil",
    "Agente d'accueil",
    "Hôte d'accueil",
    "Hôtesse d'accueil",
  ),
  m("Juriste"),
  m("Chargé de recrutement", "Chargée de recrutement"),
  m(
    "Responsable des ressources humaines",
    null,
    "Responsable RH",
    "Responsable ressources humaines",
  ),
  m("Responsable qualité"),
  // Commerce, relation client, communication
  m("Commercial", "Commerciale"),
  m("Technico-commercial", "Technico-commerciale"),
  m("Responsable commercial", "Responsable commerciale"),
  m("Conseiller clientèle", "Conseillère clientèle"),
  m("Téléconseiller", "Téléconseillère"),
  m("Vendeur", "Vendeuse"),
  m("Caissier", "Caissière"),
  m(
    "Employé de commerce",
    "Employée de commerce",
    "Employé libre-service",
    "Employée libre-service",
  ),
  m("Responsable de magasin"),
  m("Chargé de communication", "Chargée de communication"),
  m("Community manager"),
  m("Graphiste"),
  m("Photographe"),
  m("Journaliste"),
  // Alimentation, restauration, hôtellerie
  m("Boulanger", "Boulangère"),
  m("Pâtissier", "Pâtissière"),
  m("Boucher", "Bouchère"),
  m("Cuisinier", "Cuisinière"),
  m("Serveur", "Serveuse"),
  m("Employé de restauration", "Employée de restauration", "Plongeur", "Plongeuse"),
  m("Femme de chambre", null, "Valet de chambre"),
  // Santé, social, éducation
  m("Aide-soignant", "Aide-soignante"),
  m("Infirmier", "Infirmière"),
  m("Auxiliaire de vie", null, "Auxiliaire de vie sociale"),
  m("Aide à domicile", null, "Aide ménager", "Aide ménagère"),
  m("Éducateur spécialisé", "Éducatrice spécialisée"),
  m("Moniteur-éducateur", "Monitrice-éducatrice"),
  m("Assistant de service social", "Assistante de service social"),
  m("Animateur", "Animatrice"),
  m("Médecin"),
  m("Pharmacien", "Pharmacienne"),
  m("Préparateur en pharmacie", "Préparatrice en pharmacie"),
  m("Kinésithérapeute"),
  m("Chirurgien-dentiste", "Chirurgienne-dentiste", "Dentiste"),
  m("Assistant dentaire", "Assistante dentaire"),
  m("Opticien", "Opticienne"),
  m("Vétérinaire"),
  m("Assistant maternel", "Assistante maternelle"),
  m("Éducateur de jeunes enfants", "Éducatrice de jeunes enfants"),
  m("Enseignant", "Enseignante"),
  m("Formateur", "Formatrice"),
  m("Technicien de laboratoire", "Technicienne de laboratoire"),
  // Bâtiment et travaux
  m("Maçon", "Maçonne"),
  m("Électricien", "Électricienne"),
  m("Plombier", "Plombière"),
  m("Chauffagiste"),
  m("Menuisier", "Menuisière"),
  m("Peintre en bâtiment"),
  m("Carreleur", "Carreleuse"),
  m("Couvreur", "Couvreuse"),
  m("Charpentier", "Charpentière"),
  m("Conducteur de travaux", "Conductrice de travaux"),
  m("Chef de chantier"),
  m("Dessinateur projeteur", "Dessinatrice projeteuse"),
  m("Architecte"),
  m("Ingénieur", "Ingénieure"),
  // Industrie, maintenance, automobile
  m("Soudeur", "Soudeuse"),
  m("Chaudronnier", "Chaudronnière"),
  m("Mécanicien", "Mécanicienne"),
  m("Carrossier", "Carrossière"),
  m("Technicien de maintenance", "Technicienne de maintenance"),
  m("Opérateur de production", "Opératrice de production"),
  m("Conducteur de ligne", "Conductrice de ligne"),
  // Transport et logistique
  m("Magasinier", "Magasinière"),
  m("Cariste"),
  m("Préparateur de commandes", "Préparatrice de commandes"),
  m("Manutentionnaire"),
  m("Chauffeur-livreur", "Chauffeuse-livreuse"),
  m(
    "Conducteur de poids lourd",
    "Conductrice de poids lourd",
    "Conducteur routier",
    "Conductrice routière",
  ),
  m("Conducteur de bus", "Conductrice de bus"),
  m("Logisticien", "Logisticienne"),
  m("Responsable logistique"),
  // Agriculture, espaces verts
  m("Agriculteur", "Agricultrice"),
  m("Ouvrier agricole", "Ouvrière agricole"),
  m("Viticulteur", "Viticultrice"),
  m("Jardinier", "Jardinière"),
  m("Paysagiste"),
  // Services à la personne, entretien, sécurité
  m("Coiffeur", "Coiffeuse"),
  m("Esthéticien", "Esthéticienne"),
  m("Agent d'entretien", "Agente d'entretien", "Agent de service", "Agente de service"),
  m("Agent de propreté", "Agente de propreté"),
  m("Gardien d'immeuble", "Gardienne d'immeuble"),
  m("Agent de sécurité", "Agente de sécurité"),
  // Numérique, immobilier, droit
  m("Développeur", "Développeuse"),
  m("Technicien informatique", "Technicienne informatique"),
  m("Administrateur systèmes", "Administratrice systèmes", "Administrateur réseaux"),
  m("Agent immobilier", "Agente immobilière"),
  m("Avocat", "Avocate"),
  m("Notaire"),
  m("Clerc de notaire"),
];

const INDEX: ReadonlyMap<string, MetierConnu> = (() => {
  const idx = new Map<string, MetierConnu>();
  for (const metier of METIERS) {
    for (const v of metier.variantes) if (!idx.has(v)) idx.set(v, metier);
  }
  return idx;
})();

/** Le métier de la liste que désigne le libellé proposé par le modèle, ou `null` (hors liste = refusé). */
export function metierConnu(libelleModele: string): MetierConnu | null {
  return INDEX.get(normaliserMetier(libelleModele)) ?? null;
}

/** Le métier (l'une de ses écritures) figure dans le texte, comme mots entiers. */
export function metierDansTexte(metier: MetierConnu, texte: string): boolean {
  const t = ` ${normaliserMetier(texte)} `;
  return metier.variantes.some((v) => t.includes(` ${v} `));
}
