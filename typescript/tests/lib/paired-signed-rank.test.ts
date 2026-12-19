import { describe, expect, it } from 'vitest';
import { type Alternative, signTest, signedRankTest } from '../../src/lib/paired.js';

/*
 * src/lib/paired.ts の符号付き順位検定（signedRankTest）のテスト。
 * 固定値の表（SIGNED_RANK と SIGNED_RANK_ALL_TIED）は Python のテスト（test_cross_language.py）も読み、Python の
 * テストの表と比べる。書き換えたら、Python のテストも走らせる。値は toBe（Object.is）で比べ、最後の桁まで見る。
 * 表の値は、部品とは別の求め方で出した。SIGNED_RANK は、平均順位を定義（より小さい値の数と同じ値の数）から
 * 求め、符号の付け方を全部並べて数えた。SIGNED_RANK_ALL_TIED は、同じ数の符号検定の値を、パスカルの三角形を
 * 整数の足し算だけで作って求めた（部品は、通り数の表を順位ごとの足し算で作る）。
 */

const ALTERNATIVES: readonly Alternative[] = ['greater', 'less', 'two-sided'];

/**
 * 0 でない差の数・正の差の順位の和・3つの向きの p 値（greater・less・two-sided の順）と、差の列（行の最後に、
 * 長さは行ごとに違う）。行の選び方は Python のテスト（test_paired_signed_rank.py）の表の説明にある。
 */
const SIGNED_RANK: readonly (readonly number[])[] = [
  // 言語をまたぐ固定値：SIGNED_RANK ここから
  [3, 6, 0.125, 1, 0.25, 1, 2, 3],
  [3, 5, 0.25, 0.875, 0.5, -1, 2, 3],
  [3, 0, 1, 0.125, 0.25, -1, -2, -3],
  [3, 4, 0.5, 0.875, 1, 1, 1, -1],
  [4, 6.5, 0.375, 0.75, 0.75, 5, 1, -5, 3],
  [5, 10.5, 0.28125, 0.84375, 0.5625, 0.5, -1.5, 2.5, 2.5, -0.5],
  [3, 6, 0.125, 1, 0.25, 0, 0, 1, 2, 3],
  [2, 1, 0.75, 0.5, 1, 1, -2],
  [8, 25, 0.18359375, 0.8359375, 0.3671875, 3, -1, 4, -1, 5, -9, 2, 6],
  [0, 0, 1, 1, 1, 0, 0, 0],
  [1, 1, 0.5, 1, 1, 3],
  [1, 0, 1, 0.5, 1, -3],
  [5, 10, 0.3125, 0.78125, 0.625, 2, -1, 3, 5, -4],
  [4, 8.5, 0.1875, 0.9375, 0.375, 1, -1, 2, 3],
  [6, 13.5, 0.3125, 0.78125, 0.625, 2, -2, 2, 5, -7, 7],
  [4, 8, 0.1875, 0.875, 0.375, 0, 1, -2, 0, 3, 4],
  [5, 9, 0.5, 0.8125, 1, 1, -1, 1, -1, 1],
  [4, 10, 0.0625, 1, 0.125, 2, 2, 2, 2],
  [6, 21, 0.015625, 1, 0.03125, 1, 2, 3, 4, 5, 6],
  [6, 0, 1, 0.015625, 0.03125, -1, -2, -3, -4, -5, -6],
  [7, 23, 0.0859375, 0.953125, 0.171875, 0.5, -1.5, 2, 2.5, -0.5, 1.5, 3],
  [6, 13, 0.34375, 0.71875, 0.6875, 0.25, -0.75, 1.25, 0.125, -2.5, 3.75],
  [10, 46, 0.0322265625, 0.9755859375, 0.064453125, 1, 2, -3, 4, 5, -6, 7, 8, 9, 10],
  [12, 60, 0.05517578125, 0.95458984375, 0.1103515625, 1, 1, -1, 2, 2, -3, 3, 4, -5, 5, 6, 6],
  [13, 68, 0.061279296875, 0.943603515625, 0.12255859375, 0, 2, -2, 0, 3, 3, -1, 4, 5, -5, 6, 0, 7, 8, -9, 10, 0],
  [15, 93, 0.0318603515625, 0.972320556640625, 0.063720703125, 0.5, -1, 1.5, 2, -2.5, 3, 3.5, -4, 4.5, 5, 5.5, -6, 6.5, 7, 7.5],
  [16, 101.5, 0.042388916015625, 0.959869384765625, 0.08477783203125, 3, -1, 4, 1, -5, 9, 2, 6, -5, 3, 5, 8, -9, 7, 9, 3],
  [16, 136, 1.52587890625e-5, 1, 3.0517578125e-5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
  [14, 56, 0.4276123046875, 0.59613037109375, 0.855224609375, -1, 2, -3, 4, -5, 6, -7, 8, -9, 10, -11, 12, -13, 14],
  [11, 48, 0.11328125, 0.96728515625, 0.2265625, 5, 5, 5, -5, -5, 5, 5, 5, 5, -5, 5],
  [3, 0, 1, 0.125, 0.25, -5, -3, -1],
  [2, 2, 0.5, 0.75, 1, 0.30000000000000004, -0.3],
  [2, 1.5, 0.75, 0.75, 1, 0.3, -0.3],
  // 言語をまたぐ固定値：SIGNED_RANK ここまで
];

/**
 * 対の数・正の差の数・正の差の順位の和・3つの向きの p 値。差の列は、1 を正の差の数だけ並べ、残りを -1 にして
 * 作る。絶対値が全部同じなので、p 値は同じ数の符号検定と同じになる。通り数を倍精度で数える形では、(54, 3) から
 * 下の行の値が変わる。
 */
const SIGNED_RANK_ALL_TIED: readonly (readonly [
  n: number,
  positives: number,
  rankSum: number,
  greater: number,
  less: number,
  twoSided: number,
])[] = [
  // 言語をまたぐ固定値：SIGNED_RANK_ALL_TIED ここから
  [54, 1, 27.5, 1, 3.0531133177191805e-15, 6.106226635438361e-15],
  [54, 3, 82.5, 0.9999999999999175, 1.4593881658697683e-12, 2.9187763317395365e-12],
  [57, 3, 87, 0.9999999999999886, 2.1450896614538806e-13, 4.290179322907761e-13],
  [86, 0, 0, 1, 1.2924697071141057e-26, 2.5849394142282115e-26],
  [86, 43, 1870.5, 0.5428941814587749, 0.5428941814587749, 1],
  [86, 86, 3741, 1.2924697071141057e-26, 1, 2.5849394142282115e-26],
  // 言語をまたぐ固定値：SIGNED_RANK_ALL_TIED ここまで
];

/** 1 を `positives` 個並べ、残りを -1 にした、長さ `n` の差の列。 */
function tied(n: number, positives: number): number[] {
  return Array.from({ length: n }, (_, i) => (i < positives ? 1 : -1));
}

/** 0 でない差の数・正の差の順位の和・p 値を並べたもの（比べるための形）。 */
function summary(differences: readonly number[], alternative: Alternative): number[] {
  const got = signedRankTest(differences, alternative);
  return [got.nonzero, got.rankSum, got.p];
}

/**
 * 0 でない差の数・順位の和・3つの向きの p 値を、定義どおりに数える（部品とは別の求め方）。
 *
 * 2倍した順位は「2 × より小さい絶対値の数 + 同じ絶対値の数 + 1」。符号の付け方 2 の n 乗通りを全部並べる。両側は、
 * 順位の和の中心からの離れ方が観測以上の通り数で数える。差が 6 個までの列にだけ使うので、number のまま正確に数えられる。
 */
function counted(differences: readonly number[]): number[] {
  const values = differences.filter((d) => d !== 0);
  const sizes = values.map((d) => Math.abs(d));
  const ranks = sizes.map((x) => 2 * sizes.filter((s) => s < x).length + sizes.filter((s) => s === x).length + 1);
  const total = ranks.reduce((a, b) => a + b, 0);
  const observed = ranks.reduce((sum, r, i) => ((values[i] as number) > 0 ? sum + r : sum), 0);
  const sums: number[] = [];
  for (let mask = 0; mask < 1 << values.length; mask++) {
    sums.push(ranks.reduce((sum, r, i) => ((mask >> i) & 1 ? sum + r : sum), 0));
  }
  const share = (keep: (s: number) => boolean) => sums.filter(keep).length / sums.length;
  return [
    values.length,
    observed / 2,
    share((s) => s >= observed),
    share((s) => s <= observed),
    share((s) => Math.abs(2 * s - total) >= Math.abs(2 * observed - total)),
  ];
}

/**
 * 通り数の表を、BigInt でなく number のまま作る形（対照に使う）。2倍した順位と、正の差の2倍した順位の和を受け、
 * greater と less の p 値を返す。表の作り方と足す順は部品と同じで、全部の通り数は 1 を n 回 2 倍した値。
 */
function floatTails(ranks: readonly number[], observed: number): [greater: number, less: number] {
  const n = ranks.length;
  const counts = new Array<number>(n * (n + 1) + 1).fill(0);
  counts[0] = 1;
  let reach = 0;
  for (const r of ranks) {
    reach += r;
    for (let s = reach; s >= r; s--) counts[s] = (counts[s] as number) + (counts[s - r] as number);
  }
  let [upper, lower, total] = [0, 0, 1];
  for (const [s, c] of counts.entries()) {
    if (s >= observed) upper += c;
    if (s <= observed) lower += c;
  }
  for (let i = 0; i < n; i++) total *= 2;
  return [upper / total, lower / total];
}

/** 2 の -n 乗。1 を n 回半分にする（2 の累乗なので、ちょうど表せる）。 */
function halved(n: number): number {
  let value = 1;
  for (let i = 0; i < n; i++) value /= 2;
  return value;
}

describe('固定値の表', () => {
  it.each(SIGNED_RANK)('差の列の表の行 (%s, %s, …) と、数と順位の和と3つの向きの p 値が同じ', (...row) => {
    // 0 の差の扱い、同じ値の順位、裾の境目、向きの取り違えの誤りで、値が変わる。
    const [nonzero, rankSum, greater, less, twoSided] = row;
    const differences = row.slice(5);
    const got = ALTERNATIVES.map((alternative) => summary(differences, alternative));
    expect(got).toEqual([greater, less, twoSided].map((p) => [nonzero, rankSum, p]));
  });

  it.each(SIGNED_RANK_ALL_TIED)('全部が同じ絶対値の (%s, %s) の行と同じで、符号検定とも同じ', (n, positives, rankSum, ...p) => {
    // 通り数を倍精度で数えると、(54, 3) から下の行は最後の桁が変わる。
    expect(rankSum * 2).toBe(positives * (n + 1));
    for (const [i, alternative] of ALTERNATIVES.entries()) {
      expect(summary(tied(n, positives), alternative)).toEqual([n, rankSum, p[i]]);
      expect(signTest(positives, n - positives, alternative)).toBe(p[i]);
    }
  });

  it('表は 33 行と 6 行で、同じ行を2度置いていない', () => {
    // 書き写しの誤りで行が減ると、その行を見ないまま通る。
    expect(SIGNED_RANK.length).toBe(33);
    expect(new Set(SIGNED_RANK.map((row) => row.slice(5).join(','))).size).toBe(33);
    expect(SIGNED_RANK_ALL_TIED.length).toBe(6);
    expect(new Set(SIGNED_RANK_ALL_TIED.map(([n, p]) => `${n},${p}`)).size).toBe(6);
  });
});

describe('全通りの数え上げ', () => {
  it('絶対値の組ごとに、どの符号の付け方を観測にしても、定義どおりに数えた値と同じ', () => {
    // 両側は、順位の和の中心からの離れ方で数える。部品の両側（小さいほうの裾の2倍を 1 で抑える）とは別の定め方で、
    // 差が無いときの分布が中心について左右対称なので、同じ値になる。
    let checked = 0;
    for (const sizes of [[1, 2, 3, 4, 5], [1, 1, 2, 3, 3, 3], [0.5, 0.5, 0.5, 0.5], [0, 1, 1, 2]]) {
      for (let mask = 0; mask < 1 << sizes.length; mask++) {
        const differences = sizes.map((size, i) => ((mask >> i) & 1 ? -size : size));
        const [nonzero, rankSum, ...p] = counted(differences);
        const got = ALTERNATIVES.map((alternative) => summary(differences, alternative));
        expect(got, differences.join(',')).toEqual(p.map((value) => [nonzero, rankSum, value]));
        checked++;
      }
    }
    expect(checked).toBe(32 + 64 + 16 + 16);
  });
});

describe('性質', () => {
  it('全部が同じ絶対値なら、同じ数の符号検定と同じ p 値', () => {
    const n = 10;
    for (let positives = 0; positives <= n; positives++) {
      const differences = tied(n, positives).map((d) => 3 * d);
      for (const alternative of ALTERNATIVES) {
        expect(signedRankTest(differences, alternative).p).toBe(signTest(positives, n - positives, alternative));
      }
    }
  });

  it.each([54, 86, 200])('1 から %s まで全部が正なら、greater は 2 の -n 乗で、less は 1', (n) => {
    // 全部が負の列はその鏡。上側の裾を観測より大きい和だけで足す誤りで、0 になる。
    const up = Array.from({ length: n }, (_, i) => i + 1);
    const down = up.map((d) => -d);
    expect(summary(up, 'greater')).toEqual([n, (n * (n + 1)) / 2, halved(n)]);
    expect(signedRankTest(up, 'less').p).toBe(1);
    expect(signedRankTest(down, 'less').p).toBe(halved(n));
    expect(signedRankTest(down, 'greater').p).toBe(1);
  });

  it('符号を反転すると、greater と less が入れ替わり、順位の和は残りになる', () => {
    // 順位の和の合計は n(n + 1) / 2 なので、反転した列の和はその残りになる。
    for (const row of SIGNED_RANK) {
      const [nonzero, rankSum] = row as [number, number];
      const differences = row.slice(5);
      const flipped = differences.map((d) => -d);
      const forward = ALTERNATIVES.map((alternative) => signedRankTest(differences, alternative).p);
      const back = ALTERNATIVES.map((alternative) => signedRankTest(flipped, alternative));
      expect(forward).toEqual([back[1]?.p, back[0]?.p, back[2]?.p]);
      expect(back[0]?.rankSum).toBe((nonzero * (nonzero + 1)) / 2 - rankSum);
    }
  });

  it('倍精度で数えると、54 組から最後の桁が違う', () => {
    // BigInt をやめて number で数える変更を、表の行が止められることの対照。全部が同じ絶対値の列では、2倍した
    // 順位がどれも n + 1 になる。53 組は number の形でも部品と同じ値になり、54 組の (54, 3) は最後の桁が違い、
    // (86, 0) の greater と、1 から 86 まで全部が正の列の less は、ちょうど 1 のはずが 1 からずれる。
    const sameRanks = (n: number) => new Array<number>(n).fill(n + 1);
    const tied53 = ALTERNATIVES.slice(0, 2).map((alternative) => signedRankTest(tied(53, 3), alternative).p);
    expect(floatTails(sameRanks(53), 54 * 3)).toEqual(tied53);
    expect(floatTails(sameRanks(54), 55 * 3)[0]).toBe(0.9999999999999174);
    expect(floatTails(sameRanks(86), 0)[0]).toBe(1.0000000000000002);
    const oneTo86 = Array.from({ length: 86 }, (_, i) => 2 * (i + 1));
    expect(floatTails(oneTo86, 86 * 87)[1]).toBe(0.9999999999999994);
  });
});
