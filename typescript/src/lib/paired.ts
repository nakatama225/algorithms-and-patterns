/**
 * 対応のある検定（paired test） — 同じ対象を2つの条件で測った値の差を検定する。
 *
 * いまは符号検定（sign test）を置く。差が無いという帰無仮説（null hypothesis）のもとでは、どの対でも1つ目と
 * 2つ目のどちらが大きいかは確率 1/2 で決まる、とみなし、起こりうる符号の並べ方を全部数えて、観測と同じか
 * それより偏った並べ方の割合を p 値として返す。正規分布で近似しないので、対が少なくても近似の誤差を含まない。
 *
 * 通り数は最大で 2 の n 乗（n は対の数）になり、number のまま数えると 54 組から p 値の最後の桁が違う。そこで
 * BigInt で数え、p 値は「通り数 ÷ 2 の n 乗」の割り算1回だけで小数にする。`Number(通り数)` は 53 ビットに丸め
 * （同じ近さなら偶数の側）、割る数は 2 の累乗なので、Python 版（`python/src/algorithms_and_patterns/lib/paired.py`）の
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
