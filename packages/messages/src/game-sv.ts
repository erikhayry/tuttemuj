// The gamification UI (docs/gamification.md): the badge star, toasts and Min samling.
export const gameSv = {
  "game.badges.star": "★ {count}",
  "game.badges.count": "Min samling, {count} märken",
  "game.toast.badge": "Nytt märke: {names}",
  "game.toast.gem": "Du hittade en pärla!",

  // Gems (pärlor) in the results.
  "gems.nearby": "Det finns en pärla i närheten.",
  "gems.ribbon": "Pärla",
  "gems.kind.story": "Berättelse",
  "gems.kind.photo": "Bild",
  "gems.kind.fact": "Fakta",
  "gems.rarity.vanlig": "Vanlig",
  "gems.rarity.sällsynt": "Sällsynt",
  "gems.rarity.legendarisk": "Legendarisk",
  "gems.found": "Hittad {date}",

  // Min samling: Platser, Pärlor, Märken.
  "collection.title": "Min samling",
  "collection.tab.places": "Platser",
  "collection.tab.gems": "Pärlor",
  "collection.tab.badges": "Märken",
  "collection.streak": "Dagar i rad: {days}",
  "collection.places.count": "Besökta platser: {count}",
  "collection.places.empty":
    "Du har inte besökt någon plats än. Gå till en plats och tryck på ”Använd min plats”.",
  "collection.gems.count": "Hittade pärlor: {count}",
  "collection.gems.empty": "Inga pärlor än. De finns på platser runt om i staden.",
  "collection.badges.count": "{earned} av {total} märken",
  "collection.badge.earned": "Fick märket {date}",
  "collection.badge.locked": "Inte än",

  // Settings.
  "settings.title": "Inställningar",
  "settings.show-game": "Visa märken och pärlor",
  "settings.export": "Spara samlingen som fil",
  "settings.import": "Hämta samlingen från fil",
  "settings.transfer.help": "Spara samlingen som fil och hämta den på en ny telefon.",
  "settings.clear": "Rensa min samling",
  "settings.clear.title": "Rensa din samling?",
  "settings.clear.body":
    "Besökta platser, pärlor och märken tas bort från den här telefonen. Det går inte att ångra.",
  "settings.clear.confirm": "Rensa",
  "settings.cancel": "Avbryt",
  "settings.note.imported": "Samlingen är hämtad.",
  "settings.note.import-failed": "Filen kunde inte läsas. Välj en fil som sparats från Tuttemuj.",
  "settings.note.cleared": "Samlingen är rensad.",
} as const;
