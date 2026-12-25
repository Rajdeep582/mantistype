/**
 * Pure IME composition & dead-key safe input guard.
 * Prevents grading, shortcuts, or premature error flashes while an IME
 * composition session is active (e.g. CJK, Devanagari, accented dead keys).
 */
export interface ImeKeyCheckInput {
  key: string;
  isComposing?: boolean;
  keyCode?: number;
}

export class ImeGuard {
  private composing = false;

  get isComposing(): boolean {
    return this.composing;
  }

  onCompositionStart(): void {
    this.composing = true;
  }

  onCompositionUpdate(): void {
    this.composing = true;
  }

  onCompositionEnd(): void {
    this.composing = false;
  }

  reset(): void {
    this.composing = false;
  }

  /**
   * Returns true if the event must NOT be graded as a standalone character or trigger a shortcut.
   */
  shouldIgnoreKeyDown(event: ImeKeyCheckInput): boolean {
    if (this.composing) return true;
    if (event.isComposing === true) return true;
    if (event.keyCode === 229) return true;
    if (event.key === 'Process' || event.key === 'Dead' || event.key === 'Unidentified') {
      return true;
    }
    return false;
  }
}
