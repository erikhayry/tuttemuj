import type { PhotoSpot } from "@tuttemuj/schema";
import type { Pickup } from "./cards.ts";
import type { Challenges } from "./challenge-data.ts";
import type { PhotoHunt } from "./photo-hunt.ts";
import { towards } from "./photo-hunt.ts";
import { renderQuiz } from "./quiz-view.ts";
import { saveAnswers } from "./saved.ts";

const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel);

/**
 * The optional challenges under a place's card (#188): "Fråga" asks the place's next unanswered
 * question from its deck; "Stå där fotografen stod" shows the old photo and starts a hunt for
 * the camera point. Both are optional: walking on just keeps collecting.
 */
export const challengePanel = (
  data: Challenges,
  answers: Map<string, boolean>,
  hunt: PhotoHunt,
  collectedCount: () => number,
  onScore: () => void,
) => {
  const root = q<HTMLElement>(".challenge");
  const quizButton = q<HTMLButtonElement>(".challenge__quiz");
  const photoButton = q<HTMLButtonElement>(".challenge__photo");
  const quizBox = q<HTMLElement>(".quiz");
  const huntBox = q<HTMLElement>(".hunt");
  const huntLink = q<HTMLAnchorElement>(".hunt__photo");
  const huntImg = q<HTMLImageElement>(".hunt__img");
  const huntText = q<HTMLElement>(".hunt__text");
  if (!root || !quizButton || !photoButton || !quizBox || !huntBox) return undefined;
  if (!huntLink || !huntImg || !huntText) return undefined;
  let place: Pickup | undefined;
  let spot: PhotoSpot | undefined;

  const nextQuestion = (p: Pickup) =>
    data.deck(p.marker.id, collectedCount()).find((question) => !answers.has(question.id));

  /** Show the buttons for a place (or hide everything for `undefined`). */
  const offer = (p: Pickup | undefined) => {
    place = p;
    quizBox.hidden = true;
    huntBox.hidden = true;
    spot = p && data.photoSpot(p.marker.id);
    const question = p && nextQuestion(p);
    quizButton.hidden = !question;
    photoButton.hidden = !spot || hunt.target()?.spot.id === spot.id;
    root.hidden = !p || (quizButton.hidden && photoButton.hidden);
  };

  quizButton.addEventListener("click", () => {
    const question = place && nextQuestion(place);
    if (!question) return;
    quizButton.hidden = true;
    quizBox.hidden = false;
    renderQuiz(quizBox, question, (right) => {
      answers.set(question.id, right);
      saveAnswers(answers);
      onScore();
    });
  });

  photoButton.addEventListener("click", () => {
    if (!spot) return;
    photoButton.hidden = true;
    huntBox.hidden = false;
    // The photo is loaded from nykarlebyvyer.nu and links to its page; never rehosted.
    huntLink.href = spot.pageUrl;
    huntImg.src = spot.imageUrl;
    huntImg.alt = "Gammalt foto på nykarlebyvyer.nu";
    const dir = spot.bearing === undefined ? "" : `, ${towards(spot.bearing)}`;
    huntText.textContent = `Följ kompassen till den gula ringen och se åt samma håll som fotografen${dir}.`;
    hunt.start(spot);
  });

  /** Called when the walker steps into the ring. */
  const huntDone = () => {
    const done = hunt.target()?.spot;
    hunt.stop();
    if (!done) return;
    const panel = q<HTMLElement>(".panel");
    if (panel) panel.hidden = false;
    root.hidden = false;
    quizButton.hidden = true;
    photoButton.hidden = true;
    quizBox.hidden = true;
    huntBox.hidden = false;
    huntLink.href = done.pageUrl;
    huntImg.src = done.imageUrl;
    const dir = done.bearing === undefined ? "" : ` Titta ${towards(done.bearing)}.`;
    const year = done.year === undefined ? "" : ` (${done.year})`;
    huntText.textContent = `Du står där fotografen stod${year}!${dir}`;
  };
  return { offer, huntDone };
};
