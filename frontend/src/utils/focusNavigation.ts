/**
 * Focuses the given target element safely and selects text for text-like inputs.
 */
export function focusTargetElement(target: HTMLElement | null): boolean {
  if (!target) return false;

  if (
    target.hasAttribute("data-busy-first") ||
    target.getAttribute("data-busy-first") === "true" ||
    target.closest("[data-busy-first='true']") ||
    target.closest("[data-busy-table]")
  ) {
    const innerInput = target.querySelector<HTMLElement>(
      "input:not([disabled]), [tabindex]:not([tabindex='-1'])"
    );
    if (innerInput) {
      innerInput.focus();
      if (innerInput instanceof HTMLInputElement && innerInput.type !== "button") {
        setTimeout(() => {
          try { innerInput.select(); } catch {}
        }, 0);
      }
      return true;
    }

    const table = target.closest("[data-busy-table]");
    const firstEditable = table?.querySelector<HTMLElement>(
      '[data-r="0"] input:not([disabled]), [data-r="0"] [tabindex]:not([tabindex=\'-1\'])'
    );
    if (firstEditable) {
      firstEditable.focus();
      if (firstEditable instanceof HTMLInputElement && firstEditable.type !== "button") {
        setTimeout(() => {
          try { firstEditable.select(); } catch {}
        }, 0);
      }
      return true;
    }
  }

  target.focus();
  if (
    target instanceof HTMLInputElement &&
    !["button", "submit", "checkbox", "radio", "file"].includes(target.type)
  ) {
    setTimeout(() => {
      try { target.select(); } catch {}
    }, 0);
  }
  return true;
}

function getFormContainer(fromEl: HTMLElement): HTMLElement {
  return (
    (fromEl.closest("form") as HTMLElement | null) ||
    (fromEl.closest('[role="dialog"]') as HTMLElement | null) ||
    document.body
  );
}

function getNavFields(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>("[data-nav], [data-busy-first='true']")
  ).filter(
    (el) =>
      !el.hasAttribute("disabled") &&
      !(el as HTMLInputElement).disabled &&
      el.offsetParent !== null &&
      (!el.closest("[data-busy-table]") ||
        Boolean(el.closest("[data-r='0'][data-c='0']")) ||
        el.getAttribute("data-busy-first") === "true" ||
        Boolean(el.closest("[data-busy-first='true']")))
  );
}

function getTabbableFields(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => {
    if (el.getAttribute("tabindex") === "-1") return false;
    if (el.offsetParent === null) return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

/**
 * Returns true if pressing Backspace on `el` should move focus to the previous field
 * (i.e. non-text control, read-only field, empty input, or caret at index 0 with no selection).
 */
export function shouldBackspaceMoveBackward(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.isContentEditable) return false;

  if (el instanceof HTMLTextAreaElement) {
    if (el.readOnly) return true;
    return el.value === "" || (el.selectionStart === 0 && el.selectionEnd === 0);
  }

  if (el instanceof HTMLInputElement) {
    if (["button", "submit", "reset", "checkbox", "radio", "file"].includes(el.type)) {
      return true;
    }
    if (el.readOnly) return true;
    if (el.value === "") return true;
    try {
      return el.selectionStart === 0 && el.selectionEnd === 0;
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Advances keyboard focus from `fromEl` to the next visible, enabled form field
 * using `[data-nav]` / `[data-busy-first="true"]` order inside the nearest form/dialog,
 * falling back to standard tabbable elements when a form does not use `[data-nav]`.
 */
export function focusNextFormField(fromEl: HTMLElement | null): boolean {
  if (!fromEl) return false;

  const container = getFormContainer(fromEl);
  const navFields = getNavFields(container);

  const activeNav =
    (fromEl.closest("[data-nav]") as HTMLElement | null) ||
    (fromEl.closest("[data-busy-first='true']") as HTMLElement | null) ||
    fromEl;

  const navIdx = navFields.indexOf(activeNav);
  if (navIdx !== -1 && navIdx + 1 < navFields.length) {
    return focusTargetElement(navFields[navIdx + 1]);
  }

  const tabbables = getTabbableFields(container);
  const tabIdx = tabbables.indexOf(fromEl);
  if (tabIdx !== -1 && tabIdx + 1 < tabbables.length) {
    return focusTargetElement(tabbables[tabIdx + 1]);
  }

  return false;
}

/**
 * Moves keyboard focus backward from `fromEl` to the previous visible, enabled form field
 * using `[data-nav]` / `[data-busy-first="true"]` order inside the nearest form/dialog,
 * falling back to standard tabbable elements when a form does not use `[data-nav]`.
 */
export function focusPreviousFormField(fromEl: HTMLElement | null): boolean {
  if (!fromEl) return false;

  const container = getFormContainer(fromEl);
  const navFields = getNavFields(container);

  const activeNav =
    (fromEl.closest("[data-nav]") as HTMLElement | null) ||
    (fromEl.closest("[data-busy-first='true']") as HTMLElement | null) ||
    fromEl;

  const navIdx = navFields.indexOf(activeNav);
  if (navIdx > 0) {
    return focusTargetElement(navFields[navIdx - 1]);
  }

  const tabbables = getTabbableFields(container);
  const tabIdx = tabbables.indexOf(fromEl);
  if (tabIdx > 0) {
    return focusTargetElement(tabbables[tabIdx - 1]);
  }

  return false;
}
