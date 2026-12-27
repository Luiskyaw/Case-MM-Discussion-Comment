export interface DiffSegment {
  type: "equal" | "del" | "add";
  text: string;
}

/**
 * Lightweight line & token diff for showing Teacher edits on Student Discussion in distinct colors.
 */
export function computeTextDiff(original: string, revised: string): DiffSegment[] {
  if (!revised || original === revised) {
    return [{ type: "equal", text: original }];
  }

  // Split by characters/words keeping newlines and CJK characters clean
  const tokenize = (s: string) => s.match(/[\u4e00-\u9fff]|[A-Za-z0-9_]+|\n|[^\s\u4e00-\u9fffA-Za-z0-9_]+|\s+/g) || [];
  const a = tokenize(original);
  const b = tokenize(revised);

  // Guard against extremely huge inputs by falling back to line diff
  const useLine = a.length * b.length > 600000;
  const seqA = useLine ? original.split(/(\n)/) : a;
  const seqB = useLine ? revised.split(/(\n)/) : b;

  const n = seqA.length;
  const m = seqB.length;
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (seqA[i] === seqB[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (seqA[i] === seqB[j]) {
      raw.push({ type: "equal", text: seqA[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "del", text: seqA[i] });
      i++;
    } else {
      raw.push({ type: "add", text: seqB[j] });
      j++;
    }
  }
  while (i < n) raw.push({ type: "del", text: seqA[i++] });
  while (j < m) raw.push({ type: "add", text: seqB[j++] });

  // Merge adjacent segments of the same type
  const merged: DiffSegment[] = [];
  for (const seg of raw) {
    if (merged.length > 0 && merged[merged.length - 1].type === seg.type) {
      merged[merged.length - 1].text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}
