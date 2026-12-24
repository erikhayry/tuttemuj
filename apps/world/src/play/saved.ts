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

/** Answered quiz questions: id → right or wrong, so a place asks its next question next time. */
const ANSWERS = "tuttemuj.world.answers";

export const loadAnswers = (): Map<string, boolean> => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(ANSWERS) ?? "{}");
    if (typeof raw !== "object" || raw === null) return new Map();
    return new Map(
      Object.entries(raw).filter((e): e is [string, boolean] => typeof e[1] === "boolean"),
    );
  } catch {
    return new Map();
  }
};

export const saveAnswers = (answers: ReadonlyMap<string, boolean>) =>
  localStorage.setItem(ANSWERS, JSON.stringify(Object.fromEntries(answers)));
