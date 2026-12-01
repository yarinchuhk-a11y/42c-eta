/**
 * Text boxes stay as typed while they are cleared or only partly entered.
 * A calculated arrangement may fill a box the user has not edited.
 * Leaving an empty or unusable box restores the last usable text.
 */

export function classifyEntry(text) {
  const trimmed = String(text ?? "").trim();
  if (trimmed === "") return { kind: "empty", number: null };
  if (/^[+-]$/.test(trimmed) || /^[+-]?\.$/.test(trimmed)) return { kind: "partial", number: null };
  if (/^[+-]?\d+\.$/.test(trimmed)) {
    const number = Number(trimmed);
    return { kind: "partial", number: Number.isFinite(number) ? number : null };
  }
  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) {
    const number = Number(trimmed);
    if (Number.isFinite(number)) return { kind: "number", number };
  }
  return { kind: "invalid", number: null };
}

export function commitOnBlur(text, committed) {
  const entry = classifyEntry(text);
  if (entry.kind === "number" || (entry.kind === "partial" && entry.number != null)) {
    return { text: String(text), committed: String(text), changed: false };
  }
  if (committed != null) {
    const restored = String(committed);
    return { text: restored, committed: restored, changed: String(text) !== restored };
  }
  return { text: String(text), committed: null, changed: false };
}

export function createFieldBook() {
  const edited = new WeakSet();
  const committed = new WeakMap();

  function remember(input, text) {
    committed.set(input, String(text));
  }

  return {
    noteEdit(input) {
      if (!input) return;
      edited.add(input);
      const entry = classifyEntry(input.value);
      if (entry.kind === "number" || (entry.kind === "partial" && entry.number != null)) {
        remember(input, input.value);
      }
    },
    applyCalculated(input, value, { focused = false } = {}) {
      if (!input || edited.has(input) || focused) return false;
      const text = String(value);
      if (input.value !== text) input.value = text;
      remember(input, text);
      return true;
    },
    clearCalculated(input, { focused = false } = {}) {
      if (!input || edited.has(input) || focused) return false;
      committed.delete(input);
      if (input.value === "") return false;
      input.value = "";
      return true;
    },
    finishEdit(input) {
      if (!input) return false;
      const previous = committed.has(input) ? committed.get(input) : null;
      const next = commitOnBlur(input.value, previous);
      if (next.committed != null) remember(input, next.committed);
      if (!next.changed) return false;
      input.value = next.text;
      return true;
    },
    releaseAll(inputs) {
      for (const input of inputs) {
        if (input) edited.delete(input);
      }
    },
    textForCalculation(input) {
      if (!input) return null;
      const entry = classifyEntry(input.value);
      if (entry.kind === "number" || (entry.kind === "partial" && entry.number != null)) return input.value;
      return committed.has(input) ? committed.get(input) : null;
    },
    isEdited(input) {
      return Boolean(input) && edited.has(input);
    },
  };
}

export function keepFormDraft(form) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
  });
  form.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target && event.target.tagName === "INPUT") {
      event.preventDefault();
    }
  });
}
