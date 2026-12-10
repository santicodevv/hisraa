export function selectNotificationDialog(
  dialogs: readonly HTMLDialogElement[],
  openingOrder: readonly HTMLDialogElement[],
  activeElement: Element | null,
): HTMLDialogElement | null {
  const open = dialogs.filter((dialog) => {
    if (!dialog.isConnected || !dialog.open) return false;
    try {
      return dialog.matches(":modal");
    } catch {
      return true;
    }
  });
  const closest = activeElement?.closest<HTMLDialogElement>("dialog[open]");
  const focused = closest && open.includes(closest) ? closest : null;
  if (focused) return focused;
  return [...openingOrder].reverse().find((dialog) => open.includes(dialog)) ?? open.at(-1) ?? null;
}

export function containsNotificationContext(node: Node): boolean {
  return (
    node.nodeType === 1 &&
    ((node as Element).matches("dialog, .school-theme") ||
      Boolean((node as Element).querySelector("dialog, .school-theme")))
  );
}
