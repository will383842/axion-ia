// Les interdits du § 0 bis, point 7 de EXEC-DESIGN, en liste nommée pour `it.each`.
export const INTERDITS_V10_TEXTES: ReadonlyArray<[string, RegExp]> = [
  ["« depuis 2023 »", /depuis 2023/i],
  ["« Aucun gain garanti »", /Aucun gain garanti/i],
  ["point d'exclamation", /[!！]/],
  ["« il vous reste »", /il vous reste/i],
  ["décompte", /plus que|encore \d+|jours? restants?/i],
  ["classement", /classement|palmar[èe]s|meilleur apporteur/i],
  ["« Axion-IA » sans .com", /Axion-IA(?!\.com)/],
  ["« Action IA »", /Action IA/i],
  ["« indépendant »", /ind[ée]pendant/i],
  ["« palier débloqué »", /palier débloqué/i],
  ["« bravo »", /bravo/i],
  ["« Diagnostic IA »", /diagnostic\s+ia/i],
  ["« abonnement »", /abonnement/i],
  ["outre-mer", /outre[-\s]?mer/i],
  [
    "validation demandée à l'apporteur",
    /(validez|confirmez) (votre|vos|la|cette) (commission|prime|facture|versement)/i,
  ],
  [
    "virement à la demande",
    /virement (à la|sur) demande|demandez (votre|le) (virement|versement)/i,
  ],
  ["jour de versement ferme", /vous serez (payé|viré)e? le \d/i],
];
