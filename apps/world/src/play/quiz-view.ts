import type { QuizQuestion } from "@tuttemuj/schema";

/** A small stable hash, so the options come in the same mixed order every time for a question. */
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};

/**
 * Draw one question into `root`: the prompt and the answer mixed with the wrong options as
 * buttons. A click locks the buttons, marks right and wrong, and shows the source link:
 * the reward is reading the page on nykarlebyvyer.nu.
 */
export const renderQuiz = (
  root: HTMLElement,
  q: QuizQuestion,
  onAnswer: (right: boolean) => void,
) => {
  root.replaceChildren();
  root.append(el("p", "quiz__prompt", q.prompt));
  const list = el("div", "quiz__options");
  const options = [q.answer, ...q.options].sort((a, b) => hash(q.id + a) - hash(q.id + b));
  const buttons = options.map((text) => {
    const b = el("button", "quiz__option", text);
    b.type = "button";
    b.addEventListener("click", () => {
      const right = text === q.answer;
      for (const other of buttons) {
        other.disabled = true;
        if (other.textContent === q.answer) other.classList.add("is-right");
      }
      if (!right) b.classList.add("is-wrong");
      const result = el("p", "quiz__result", right ? "Rätt!" : `Fel. Svaret: ${q.answer}`);
      const source = el("a", "quiz__source", "Läs mer på nykarlebyvyer.nu");
      Object.assign(source, { href: q.sourceUrl, target: "_blank", rel: "noopener" });
      root.append(result, source);
      onAnswer(right);
    });
    return b;
  });
  list.append(...buttons);
  root.append(list);
};
