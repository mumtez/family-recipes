export type Line = { text: string; isChanged: boolean };

/**
 * Two texts, with the lines marked that the other one does not have in the same order.
 * What is not marked is the longest run of lines that they share.
 */
export function markChangedLines(before: string[], after: string[]): { before: Line[]; after: Line[] } {
  // shared[i][j] is how many lines the rest of `before` from i and of `after` from j have in common.
  const shared = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
  const at = (i: number, j: number) => shared[i]?.[j] ?? 0;
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      const row = shared[i];
      if (row) row[j] = before[i] === after[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }

  const marked = {
    before: before.map((text) => ({ text, isChanged: true })),
    after: after.map((text) => ({ text, isChanged: true })),
  };
  let [i, j] = [0, 0];
  while (i < before.length && j < after.length) {
    const [one, other] = [marked.before[i], marked.after[j]];
    if (one && other && one.text === other.text) {
      one.isChanged = other.isChanged = false;
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) i++;
    else j++;
  }
  return marked;
}
