import { describe, expect, it } from 'vitest';
import { type Alternative, MAX_PAIRS, signTest } from '../../src/lib/paired.js';

/*
 * src/lib/paired.ts の符号検定（signTest）のテスト。
 * 固定値の表（SIGN_TEST）は Python のテスト（test_cross_language.py）も読み、Python のテストの表と比べる。
 * 書き換えたら、Python のテストも走らせる。値は toBe（Object.is）で比べ、最後の桁まで見る。
 * 表の値は、部品とは別の求め方で出した。パスカルの三角形を整数の足し算だけで作り、上側と下側の通り数の和を
 * 2 の n 乗で割った分数を、正しく丸めて小数にした（部品は、二項係数の行を掛け算と割り切れる割り算で作る）。
 */

const ALTERNATIVES: readonly Alternative[] = ['greater', 'less', 'two-sided'];

/**
 * 1つ目のほうが大きかった対の数・2つ目のほうが大きかった対の数・3つの向きの p 値（greater・less・two-sided の順）。
 * 行の選び方は Python のテスト（test_paired.py）の表の説明にある。54 組からの行は、通り数を倍精度で数えると
 * 最後の桁が変わる。上限の 1023 組の最小の p 値は 2 の -1023 乗（非正規化数）。
 * 2 の -77 乗は 17 桁（6.6174449004242214e-24）で書く。最短の書き方（6.617444900424222e-24）は同じ数を表すが、
 * 16 桁に正しく丸めた値（…221）と違うので、静的検査の規則（no-loss-of-precision）が止める。
 */
const SIGN_TEST: readonly (readonly [
  positives: number,
  negatives: number,
  greater: number,
  less: number,
  twoSided: number,
])[] = [
  // 言語をまたぐ固定値：SIGN_TEST ここから
  [0, 0, 1, 1, 1],
  [1, 0, 0.5, 1, 1],
  [0, 1, 1, 0.5, 1],
  [3, 0, 0.125, 1, 0.25],
  [0, 3, 1, 0.125, 0.25],
  [5, 0, 0.03125, 1, 0.0625],
  [0, 5, 1, 0.03125, 0.0625],
  [10, 0, 0.0009765625, 1, 0.001953125],
  [8, 1, 0.01953125, 0.998046875, 0.0390625],
  [1, 8, 0.998046875, 0.01953125, 0.0390625],
  [7, 2, 0.08984375, 0.98046875, 0.1796875],
  [2, 7, 0.98046875, 0.08984375, 0.1796875],
  [2, 2, 0.6875, 0.6875, 1],
  [3, 3, 0.65625, 0.65625, 1],
  [5, 5, 0.623046875, 0.623046875, 1],
  [3, 2, 0.5, 0.8125, 1],
  [30, 10, 0.0011107168866146822, 0.9996602258725034, 0.0022214337732293643],
  [3, 50, 0.999999999999841, 2.759792394613214e-12, 5.519584789226428e-12],
  [3, 51, 0.9999999999999175, 1.4593881658697683e-12, 2.9187763317395365e-12],
  [51, 3, 1.4593881658697683e-12, 0.9999999999999175, 2.9187763317395365e-12],
  [3, 54, 0.9999999999999886, 2.1450896614538806e-13, 4.290179322907761e-13],
  [28, 29, 0.6043167861104097, 0.5, 1],
  [77, 0, 6.6174449004242214e-24, 1, 1.3234889800848443e-23],
  [0, 77, 1, 6.6174449004242214e-24, 1.3234889800848443e-23],
  [40, 37, 0.40994645187452433, 0.6756044188446776, 0.8198929037490487],
  [37, 40, 0.6756044188446776, 0.40994645187452433, 0.8198929037490487],
  [60, 17, 4.454923984167437e-7, 0.9999998791184359, 8.909847968334874e-7],
  [40, 46, 0.774726211999205, 0.2950178055742787, 0.5900356111485574],
  [1023, 0, 1.1125369292536007e-308, 1, 2.2250738585072014e-308],
  [0, 1023, 1, 1.1125369292536007e-308, 2.2250738585072014e-308],
  [512, 511, 0.5, 0.5249278058929795, 1],
  // 言語をまたぐ固定値：SIGN_TEST ここまで
];

/**
 * 通り数を、BigInt でなく number のまま数える形（対照に使う）。
 *
 * 二項係数は c × (n − k) ÷ (k + 1) で作り、上側と下側は k の小さい順に足す。全部の通り数は 1 を n 回 2 倍した値
 * （2 の累乗なのでちょうど表せる）。Python のテストの float_count と同じ形で、同じ値を出す。
 */
function floatCount(positives: number, negatives: number, alternative: Alternative): number {
  const n = positives + negatives;
  let upper = 0;
  let lower = 0;
  let c = 1;
  for (let k = 0; k <= n; k++) {
    if (k >= positives) upper += c;
    if (k <= positives) lower += c;
    c = (c * (n - k)) / (k + 1);
  }
  let total = 1;
  for (let i = 0; i < n; i++) total *= 2;
  if (alternative === 'greater') return upper / total;
  if (alternative === 'less') return lower / total;
  return Math.min(2 * Math.min(upper, lower), total) / total;
}

/** 2 の -n 乗。1 を n 回半分にする（2 の累乗なので、非正規化数の範囲でもちょうど表せる）。 */
function halved(n: number): number {
  let value = 1;
  for (let i = 0; i < n; i++) value /= 2;
  return value;
}

describe('固定値の表', () => {
  it.each(SIGN_TEST)('(%s, %s) の p 値は greater %s・less %s・両側 %s', (positives, negatives, ...expected) => {
    // 裾の境目（≥ と >）や向きの取り違え、両側の抑え方の誤りで、値が変わる。
    const got = ALTERNATIVES.map((alternative) => signTest(positives, negatives, alternative));
    expect(got).toEqual(expected);
    for (const [i, value] of got.entries()) {
      expect(value).toBe(expected[i]);
    }
  });

  it('表は 31 行で、同じ組を2度置いていない', () => {
    // 書き写しの誤りで行が減ると、その行を見ないまま通る。
    expect(SIGN_TEST.length).toBe(31);
    expect(new Set(SIGN_TEST.map(([p, q]) => `${p},${q}`)).size).toBe(31);
  });
});

describe('全通りの数え上げ', () => {
  it('12 組までの全部の組と3つの向きで、符号の並べ方を全部数えた値と同じ', () => {
    // 両側は「観測と同じかそれより偏った」並べ方を、両方の裾から数える。1つ目のほうが大きい対の数を k と
    // すると、偏りは |2k − n| で測れる。部品の両側（小さいほうの裾の2倍を 1 で抑える）とは別の定め方で、差が
    // 無いときの分布が左右対称なので、同じ値になる。通り数は 4096 以下なので、number のまま正確に数えられる。
    let checked = 0;
    for (let n = 0; n <= 12; n++) {
      const ks: number[] = [];
      for (let mask = 0; mask < 1 << n; mask++) {
        let k = 0;
        for (let bit = 0; bit < n; bit++) k += (mask >> bit) & 1;
        ks.push(k);
      }
      for (let positives = 0; positives <= n; positives++) {
        const expected = [
          ks.filter((k) => k >= positives).length / ks.length,
          ks.filter((k) => k <= positives).length / ks.length,
          ks.filter((k) => Math.abs(2 * k - n) >= Math.abs(2 * positives - n)).length / ks.length,
        ];
        const got = ALTERNATIVES.map((alternative) => signTest(positives, n - positives, alternative));
        expect(got, `(${positives}, ${n - positives})`).toEqual(expected);
        checked++;
      }
    }
    expect(checked).toBe(91);
  });
});

describe('性質', () => {
  it.each([0, 1, 9, 10, 53, 54, 57])('%s 組で2つの数を入れ替えると、greater と less が入れ替わり、両側は変わらない', (n) => {
    for (let positives = 0; positives <= n; positives++) {
      const negatives = n - positives;
      const forward = ALTERNATIVES.map((alternative) => signTest(positives, negatives, alternative));
      const back = ALTERNATIVES.map((alternative) => signTest(negatives, positives, alternative));
      expect(forward).toEqual([back[1], back[0], back[2]]);
    }
  });

  it.each([10, 53])('%s 組で greater と、1つ下の数の less を足すと 1', (n) => {
    // P(X ≥ k) + P(X ≤ k − 1) = 1。上側の裾を k + 1 から足す誤りで崩れる。53 組までは丸めが生じないので、
    // 等号で比べる。
    for (let k = 1; k <= n; k++) {
      const greater = signTest(k, n - k, 'greater');
      const less = signTest(k - 1, n - k + 1, 'less');
      expect(greater + less, `k = ${k}`).toBe(1);
    }
  });

  it('両側は 1 を超えない', () => {
    // 2倍しただけで抑えないと、中央の近くで 1 を超える（(2, 2) では 1.375）。
    for (let n = 0; n <= 20; n++) {
      for (let positives = 0; positives <= n; positives++) {
        expect(signTest(positives, n - positives, 'two-sided')).toBeLessThanOrEqual(1);
      }
    }
  });

  it.each([54, 86, 1023])('%s 組が全部同じ向きなら、その向きの片側は 2 の -n 乗', (n) => {
    // 2 の -1023 乗は非正規化数だが、ちょうど表せる。
    expect(signTest(n, 0, 'greater')).toBe(halved(n));
    expect(signTest(0, n, 'less')).toBe(halved(n));
    expect(halved(1023)).toBeGreaterThan(0);
  });

  it('倍精度で数えると、54 組から最後の桁が違う', () => {
    // BigInt をやめて number で数える変更を、表の行が止められることの対照。53 組の (3, 50) は倍精度でも表と同じ
    // 値になる。54 組の (3, 51) は最後の桁が違い、57 組の (28, 29) の less は、ちょうど 1/2 のはずが 1/2 より
    // 大きくなる。
    expect(floatCount(3, 50, 'greater')).toBe(0.999999999999841);
    expect(floatCount(3, 51, 'greater')).toBe(0.9999999999999174);
    expect(signTest(3, 51, 'greater')).toBe(0.9999999999999175);
    expect(floatCount(28, 29, 'less')).toBe(0.5000000000000001);
    expect(signTest(28, 29, 'less')).toBe(0.5);
  });
});

describe('止める値', () => {
  it.each([-1, 2.5, NaN, Infinity, 9007199254740992])('対の数 %s は止まる', (value) => {
    // 負の数・小数・NaN・無限大と、安全な整数でない 2 の 53 乗。検査が無いと、負の数では NaN を返し、小数などは
    // BigInt への変換が、どの引数の誤りかを書かない文で止める。止める文に、どちらの数かを書くことも確認する。
    expect(() => signTest(value, 0, 'greater')).toThrow(RangeError);
    expect(() => signTest(value, 0, 'greater')).toThrow('1つ目のほうが大きかった対の数');
    expect(() => signTest(0, value, 'greater')).toThrow('2つ目のほうが大きかった対の数');
  });

  it.each([
    [1024, 0],
    [512, 512],
  ])('対の数の和 (%s, %s) が 1023 を超えると止まる', (positives, negatives) => {
    // 2 の 1024 乗は number で表せず（Number にすると Infinity）、p 値が 0 か NaN になる。
    expect(MAX_PAIRS).toBe(1023);
    expect(() => signTest(positives, negatives, 'two-sided')).toThrow(RangeError);
    expect(() => signTest(positives, negatives, 'two-sided')).toThrow('1023 以下にする: 1024');
  });

  it('知らない向きと、向きを渡さない呼び出しは、型検査が止め、実行しても止まる', () => {
    // 検査が無いと、知らない向きを黙ってどれかの向きとして計算する。
    // @ts-expect-error 向きは 'greater'・'less'・'two-sided' のどれか
    expect(() => signTest(3, 0, 'two_sided')).toThrow(RangeError);
    // @ts-expect-error 向きは文字列で渡す
    expect(() => signTest(3, 0, true)).toThrow('向き');
    // @ts-expect-error 向きは既定を持たず、必ず渡す
    expect(() => signTest(3, 0)).toThrow('向き');
  });

  it('向きと数が両方誤りなら、向きの文で止まる', () => {
    // 確認は、向き・各数・合計の順に行う。順が変わると、止める文が変わる。
    // @ts-expect-error 向きは 'greater'・'less'・'two-sided' のどれか
    expect(() => signTest(-1, 0, 'x')).toThrow('向き');
    // 前提：負の数だけなら、数の文で止まる。
    expect(() => signTest(-1, 0, 'greater')).toThrow('1つ目のほうが大きかった対の数');
  });
});
