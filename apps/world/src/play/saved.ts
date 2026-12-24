/** Collected pickups (place ids), kept in localStorage so a walk can go on another day. */
const KEY = "tuttemuj.world.collected";

export const loadCollected = (): Set<string> => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(raw) ? raw.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
};

export const saveCollected = (ids: ReadonlySet<string>) =>
  localStorage.setItem(KEY, JSON.stringify([...ids]));
