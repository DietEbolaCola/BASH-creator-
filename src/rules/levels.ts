/** Turn a levels string from the rules file into legal ranks. Null means a fixed power. */
export function allowedLevels(levels: string): number[] | null {
  const s = levels.trim();
  if (s === "fixed" || s.startsWith("fixed")) return null;
  const nums = [...s.matchAll(/\d+/g)].map((match) => Number(match[0]));
  if (/even/i.test(s) && nums.length >= 2) {
    const out: number[] = [];
    for (let n = nums[0]; n <= nums[1]; n += 2) out.push(n);
    return out;
  }
  if (/density/i.test(s) || /levels\s+\d+\s*-\s*\d+/i.test(s)) {
    return range(nums[0], nums[1]);
  }
  if (/\bor\b|,/.test(s)) {
    const out: number[] = [];
    for (const n of nums) if (!out.includes(n)) out.push(n);
    return out;
  }
  if (nums.length >= 2) return range(nums[0], nums[1]);
  return nums;
}

function range(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let n = lo; n <= hi; n += 1) out.push(n);
  return out;
}

export function defaultLevel(levels: string): number {
  const allowed = allowedLevels(levels);
  if (!allowed || allowed.length === 0) return 1;
  return allowed.includes(1) ? 1 : allowed[0];
}
