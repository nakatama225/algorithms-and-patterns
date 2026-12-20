/**
 * 対応のある検定（paired test） — 同じ対象を2つの条件で測った値の差を検定する。
 *
 * 符号検定（sign test）と符号付き順位検定（Wilcoxon signed-rank test）を置く。差が無いという帰無仮説
 * （null hypothesis）のもとでは、どの対でも差の正と負は確率 1/2 で決まる、とみなし、起こりうる符号の並べ方を
 * 全部数えて、観測と同じかそれより偏った並べ方の割合を p 値として返す。正規分布で近似しないので、対が少なくても
 * 近似の誤差を含まない。
 *
 * 通り数は最大で 2 の n 乗（n は検定に使う対の数）になり、number のまま数えると 54 組から p 値の最後の桁が違う。
 * そこで BigInt で数え、p 値は「通り数 ÷ 2 の n 乗」の割り算1回だけで小数にする。`Number(通り数)` は 53 ビットに
 * 丸め（同じ近さなら偶数の側）、割る数は 2 の累乗なので、Python 版（`python/src/algorithms_and_patterns/lib/paired.py`）の
 * int どうしの割り算と最後の桁まで同じ値になる。そのことは、両方の言語のテストに置いた固定値の表で確認して
 * いる。2 の n 乗は `2 ** n` でなく BigInt のシフトで作り、`round` と小数の累乗を使わない（README「決定性を
 * 崩す書き方の検査」）。
 */

import { checkAtLeast } from './safe-integer.js';

/**
 * 対立仮説（alternative hypothesis）の向き。
 *
 * `'greater'` は1つ目のほうが大きい、`'less'` は2つ目のほうが大きい、`'two-sided'` はどちらかに差がある。
 * 名前は広く使われている統計のライブラリ（SciPy など）にそろえた。
 */
export type Alternative = 'greater' | 'less' | 'two-sided';

/**
 * 対の数の上限。2 の 1024 乗は number で表せず（`Number` にすると `Infinity`）、p 値が 0 か NaN になる。
 * Python 版も同じ上限にそろえる。
 */
export const MAX_PAIRS = 1023;

const ALTERNATIVES: readonly string[] = ['greater', 'less', 'two-sided'];

/**
 * 符号検定（sign test）の厳密な p 値を返す。
 *
 * 差が無いとき、1つ目のほうが大きい対の数 X は、試行の数 n = positives + negatives、確率 1/2 の二項分布
 * （binomial distribution）に従う。その分布の通り数（二項係数）を BigInt で数え、観測した `positives` と同じか
 * それより偏る通り数を 2 の n 乗で割る。差の大きさは使わないので、差の列でなく、向きごとの対の数を受ける。
 *
 * @param positives 1つ目のほうが大きかった対の数。0 以上の整数
 * @param negatives 2つ目のほうが大きかった対の数。0 以上の整数。等しかった対は、どちらの向きも示さないので、
 *   どちらの数にも含めない
 * @param alternative 対立仮説の向き。既定を持たず、必ず渡す。`'greater'` は P(X ≥ positives)、`'less'` は
 *   P(X ≤ positives)、`'two-sided'` は分布の裾（tail）のうち小さいほうの通り数を2倍し、全部の通り数で抑えた値。
 *   差が無いときの分布は左右対称なので、両側は、観測と同じかそれより偏った通り数を両方の裾で足したものと同じに
 *   なる。既定を持たないのは、片側と両側で p 値がおよそ2倍違い、向きは結果を見る前に決めるものだから
 * @returns p 値。対が無い（n = 0）ときは 1（差を示すものが何も無い）
 * @throws RangeError 向きが3つのどれでもないとき、数が 0 以上の安全な整数でないとき（小数・NaN・無限大・
 *   2**53 以上）、対の数が `MAX_PAIRS` を超えるとき。どれも数え始める前に止める
 */
export function signTest(positives: number, negatives: number, alternative: Alternative): number {
  checkAlternative(alternative);
  checkAtLeast('1つ目のほうが大きかった対の数', positives, 0);
  checkAtLeast('2つ目のほうが大きかった対の数', negatives, 0);
  const n = positives + negatives;
  checkPairCount(n, '対の数（positives + negatives）');
  const size = BigInt(n);
  const observed = BigInt(positives);
  let upper = 0n; // X ≥ positives となる通り数
  let lower = 0n; // X ≤ positives となる通り数
  let coefficient = 1n; // 二項係数 C(n, k)
  for (let k = 0n; k <= size; k++) {
    if (k >= observed) upper += coefficient;
    if (k <= observed) lower += coefficient;
    // C(n, k) × (n − k) は k + 1 で割り切れ、C(n, k + 1) になる。k = n で 0 になる。
    coefficient = (coefficient * (size - k)) / (k + 1n);
  }
  return pValue(upper, lower, n, alternative);
}

/** 符号付き順位検定の結果。報告には p 値のほかに、検定に使った対の数と統計量も要る。 */
export interface SignedRankResult {
  /** 0 でない差の数（検定に使った対の数） */
  readonly nonzero: number;
  /** 正の差の順位の和。同じ値に平均順位（midrank）を付けるので、.5 で終わりうる */
  readonly rankSum: number;
  readonly p: number;
}

/**
 * 符号付き順位検定（Wilcoxon signed-rank test）の厳密な p 値を返す。
 *
 * 0 の差を除き、残った差を絶対値の小さい順に並べて 1 から順位を付け、同じ絶対値には平均順位を付ける。正の差の
 * 順位の和を統計量にし、符号の付け方 2 の n 乗通りの全部で数えた和の分布と比べる。同じ値があるときは、その順位の
 * ままの分布（条件付きの分布）で数える。順位を2倍した整数で数えるので、平均順位が .5 で終わっても厳密。
 *
 * 差の値は、並べる順・`===`・絶対値・符号にしか使わない。同じ順位かは `===` で決め、許容差は持たない（許容差で
 * 比べると、a と b、b と c が等しくても a と c がそうとは限らず、同じ順位のまとまりが並べ方で変わる）。刻みのある
 * 値は、呼ぶ側が刻みの整数にしてから差を取る。
 *
 * @param differences 対ごとの差（1つ目 − 2つ目）。差は呼ぶ側が取る。0（-0 も）はどちらの向きも示さないので
 *   除く。無限大は受ける。`differences` は書き換えない
 * @param alternative 対立仮説の向き。既定を持たず、必ず渡す。`'greater'` は観測以上、`'less'` は観測以下の和の
 *   割合、`'two-sided'` は小さいほうの裾を2倍して 1 で抑えた値（分布は全部の順位の合計の半分を中心に左右対称）
 * @returns 0 でない差の数・正の差の順位の和・p 値。全部の差が 0 なら `{ nonzero: 0, rankSum: 0, p: 1 }`
 * @throws RangeError 向きが3つのどれでもないとき、配列が空のとき（集計の誤りで対が1つも残らなかったことを、全部の
 *   差が 0 だったことと区別する）、NaN か空き（`[1, , 2]`）を含むとき（並べた順が決まらない）、0 でない差の数が
 *   `MAX_PAIRS` を超えるとき。どれも順位を付ける前に止める
 */
export function signedRankTest(differences: readonly number[], alternative: Alternative): SignedRankResult {
  checkAlternative(alternative);
  if (differences.length === 0) {
    throw new RangeError('差の列が空');
  }
  for (let index = 0; index < differences.length; index += 1) {
    // 空きのある配列（[1, , 2]）の空きも、NaN と同じく止める。
    if (Number.isNaN(differences[index] ?? NaN)) {
      throw new RangeError(`差が NaN: ${index} 番目`);
    }
  }
  // !== 0 で見るので -0 も除く。符号のビット（Object.is）で見ると、-0 を負の差として数える。
  const nonzero = differences.filter((d) => d !== 0);
  const n = nonzero.length;
  checkPairCount(n, '0 でない差の数');
  const ranks = doubledMidranks(nonzero.map((d) => Math.abs(d)));
  let observed = 0;
  for (const [i, rank] of ranks.entries()) {
    if ((nonzero[i] as number) > 0) observed += rank;
  }
  // counts[s]：正の差の、2倍した順位の和が s になる符号の付け方の数。和の最大は n(n + 1) で、添字は number の
  // ままでよい（1023 組で約 105 万）。順位を1つずつ足し、届く和の最大から下りて、同じ順位を2度使わない。
  const counts = new Array<bigint>(n * (n + 1) + 1).fill(0n);
  counts[0] = 1n;
  let reach = 0;
  for (const rank of ranks) {
    reach += rank;
    for (let total = reach; total >= rank; total -= 1) {
      counts[total] = (counts[total] as bigint) + (counts[total - rank] as bigint);
    }
  }
  let upper = 0n;
  let lower = 0n;
  for (const [total, count] of counts.entries()) {
    if (total >= observed) upper += count;
    if (total <= observed) lower += count;
  }
  return { nonzero: n, rankSum: observed / 2, p: pValue(upper, lower, n, alternative) };
}

/**
 * 値ごとの平均順位を、2倍した整数で返す。
 *
 * 小さい順に並べ、0 から数えた位置 i から j までが同じ値なら、どれにも (i + 1 + j + 1) / 2 の2倍 = i + j + 2 を
 * 付ける。小数の順位を求めてから丸めると、丸め方の違いで値が変わりうるので、整数のまま求める。添字の配列を、差
 * （`a - b`）でなく大小で比べて並べる。無限大どうしの差は NaN になり、`sort` がそれを「等しい」とみなす扱いに
 * 頼らないため。使う所が符号付き順位検定だけなので、非公開にしてここに置く。
 */
function doubledMidranks(values: readonly number[]): number[] {
  const order = [...values.keys()].sort((a, b) => {
    const [left, right] = [values[a] as number, values[b] as number];
    return left < right ? -1 : left > right ? 1 : 0;
  });
  const ranks = new Array<number>(values.length).fill(0);
  let start = 0;
  while (start < order.length) {
    const value = values[order[start] as number];
    let end = start;
    while (end + 1 < order.length && values[order[end + 1] as number] === value) end += 1;
    for (let position = start; position <= end; position += 1) {
      ranks[order[position] as number] = start + end + 2;
    }
    start = end + 1;
  }
  return ranks;
}

/** 向きが3つのどれかであることを確認する。知らない向きを、どれかの向きとして黙って計算しない。 */
function checkAlternative(alternative: Alternative): void {
  if (!ALTERNATIVES.includes(alternative)) {
    throw new RangeError(
      `向き（alternative）は 'greater'・'less'・'two-sided' のどれかにする: ${JSON.stringify(alternative)}`,
    );
  }
}

/**
 * 検定に使う対の数が `MAX_PAIRS` 以下であることを確認する。上限の確認はここ1か所にまとめる。
 *
 * @param name 止める文に書く、何の数か
 */
function checkPairCount(n: number, name: string): void {
  if (n > MAX_PAIRS) {
    throw new RangeError(`${name}は ${MAX_PAIRS} 以下にする: ${n}`);
  }
}

/**
 * 上側と下側の通り数から、向きに合う p 値を割り算1回で求める。
 *
 * @param upper 観測と同じかそれより大きい側の通り数
 * @param lower 観測と同じかそれより小さい側の通り数
 * @param n 対の数。全部の通り数は 2 の n 乗
 * @returns 通り数 ÷ 2 の n 乗。両側は、小さいほうの裾の2倍を全部の通り数で抑えてから割る（中央の近くでは
 *   2倍が全部の通り数を超える）
 */
function pValue(upper: bigint, lower: bigint, n: number, alternative: Alternative): number {
  const total = 1n << BigInt(n);
  return Number(chosenCount(upper, lower, total, alternative)) / Number(total);
}

/** 向きに合う通り数。 */
function chosenCount(upper: bigint, lower: bigint, total: bigint, alternative: Alternative): bigint {
  switch (alternative) {
    case 'greater':
      return upper;
    case 'less':
      return lower;
    case 'two-sided': {
      const doubled = 2n * (upper < lower ? upper : lower);
      return doubled < total ? doubled : total;
    }
  }
}
