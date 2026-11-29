/** Input types that take no typing: shortcuts still work while they have focus. */
const NOT_TYPED = new Set([
  'checkbox',
  'radio',
  'range',
  'button',
  'submit',
  'reset',
  'color',
  'file',
]);

/**
 * Whether keys pressed on `target` are typing (a text field, a text area or
 * editable content), where the app's single-key and Ctrl shortcuts must not
 * act. A checkbox or switch is not: Ctrl+S still opens Settings from one.
 */
export function isTextEntry(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return !NOT_TYPED.has(target.type);
  return (
    target instanceof Element &&
    target.closest('[contenteditable=""], [contenteditable="true"]') !== null
  );
}
