// The gamification UI (docs/gamification.md): the badge star, toasts and Min samling.
export const gameSv = {
  "game.badges.star": "★ {count}",
  "game.badges.count": "Min samling, {count} märken",
  "game.toast.badge": "Nytt märke: {names}",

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
} as const;
