// Copying the room's code and link (GDD 6 rule 4). The clipboard API exists only on secure
// pages (https, localhost, a file): a game served over plain http on a home network or
// Tailscale has none, so the copy falls back to selecting the text and the browser's copy command.

/** What copying needs from the page: the clipboard API, if any, and the old way. */
export interface CopyWays {
  readonly clipboard: { writeText(text: string): Promise<void> } | undefined;
  /** Selects `text` somewhere and runs the browser's copy command; true when it copied. */
  selectAndCopy(text: string): boolean;
}

/** Copies `text`: the clipboard API first, the old way when it is missing or refuses. True when copied. */
export async function copyText(text: string, ways: CopyWays): Promise<boolean> {
  if (ways.clipboard) {
    try {
      await ways.clipboard.writeText(text);
      return true;
    } catch { /* refused: the old way below */ }
  }
  return ways.selectAndCopy(text);
}

/** The page's own ways: `navigator.clipboard`, and a hidden field with `execCommand('copy')`. */
export function pageCopyWays(): CopyWays {
  return {
    clipboard: window.isSecureContext ? navigator.clipboard : undefined,
    selectAndCopy: text => {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      document.body.append(field);
      field.select();
      // Deprecated, but the only copy a page over plain http has.
      const ok = document.execCommand('copy');
      field.remove();
      return ok;
    },
  };
}
