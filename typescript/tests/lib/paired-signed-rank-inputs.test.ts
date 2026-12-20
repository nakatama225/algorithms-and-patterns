import { describe, expect, it } from 'vitest';
import { type Alternative, MAX_PAIRS, signedRankTest } from '../../src/lib/paired.js';

/*
 * src/lib/paired.ts の符号付き順位検定（signedRankTest）が受ける差の値と、止める値のテスト。
 * 0 と -0 を除くこと、同じ順位を === で決めること、無限大を受けること、空の列・NaN・空きのある配列・上限を超える
 * 列・知らない向きを止めること。差の値の約束は、順位と通り数の数え方とは別の理由で変わるので、
 * paired-signed-rank.test.ts から分けた。
 */

const ALTERNATIVES: readonly Alternative[] = ['greater', 'less', 'two-sided'];

/** 0 でない差の数・正の差の順位の和・p 値を並べたもの（比べるための形）。 */
function summary(differences: readonly number[], alternative: Alternative): number[] {
  const got = signedRankTest(differences, alternative);
  return [got.nonzero, got.rankSum, got.p];
}

describe('受ける値', () => {
  it('-0 は 0 として除く', () => {
    // 0 を符号のビットで見る（Object.is(d, 0) など）と、-0 を負の差として数える。前提として、渡す -0 は
    // Object.is では 0 と別の値。
    expect(Object.is(-0, 0)).toBe(false);
    expect(summary([-0, 1], 'greater')).toEqual([1, 1, 0.5]);
    // 対照：0 でない、いちばん小さい負の数は除かない。
    expect(signedRankTest([-Number.MIN_VALUE, 1], 'greater').nonzero).toBe(2);
  });

  it('全部の差が 0 なら、0 と 0 と 1 を返す', () => {
    // 差があることを示すものが何も無いので、どの向きでも p 値は 1。
    for (const alternative of ALTERNATIVES) {
      expect(signedRankTest([0, -0, 0], alternative)).toEqual({ nonzero: 0, rankSum: 0, p: 1 });
    }
  });

  it('小数の差は、同じに見えても等しくなければ別の順位', () => {
    // 同じ順位は === で決める。許容差で比べる誤りで、対照と同じ 1.5 になる。
    expect(0.3 - 0.1 === 0.5 - 0.3).toBe(false);
    expect(signedRankTest([0.3 - 0.1, -(0.5 - 0.3)], 'greater').rankSum).toBe(1);
    // 対照：同じ値なら、平均順位 1.5 が両方に付く。
    expect(signedRankTest([0.2, -0.2], 'greater').rankSum).toBe(1.5);
  });

  it('無限大は受け、絶対値のいちばん大きい差として順位を付ける', () => {
    // 並べる順と符号が決まるので、順位を付けられる。大小で比べるので、無限大どうしの差（NaN）に頼らない。
    expect(summary([Infinity, -1, 2], 'greater')).toEqual([3, 5, 0.25]);
    expect(summary([Infinity, -Infinity], 'greater')).toEqual([2, 1.5, 0.75]);
  });

  it('渡した配列を書き換えない', () => {
    const differences = [3, -1, 0, 2];
    signedRankTest(differences, 'less');
    expect(differences).toEqual([3, -1, 0, 2]);
  });
});

describe('止める値', () => {
  it('空の配列は止まる', () => {
    // 集計の誤りで対が1つも残らなかったことを、全部の差が 0 だったことと区別する。
    expect(() => signedRankTest([], 'greater')).toThrow(RangeError);
    expect(() => signedRankTest([], 'greater')).toThrow('差の列が空');
  });

  it('NaN を含む配列は止まり、止める文に位置を書く', () => {
    // NaN は 0 と等しくないので除かれずに残り、絶対値を並べた順が崩れる。
    expect(() => signedRankTest([1, NaN, 2], 'greater')).toThrow(RangeError);
    expect(() => signedRankTest([1, NaN, 2], 'greater')).toThrow('差が NaN: 1 番目');
  });

  it('空きのある配列の空きも、NaN と同じく止める', () => {
    // eslint の no-sparse-arrays に当たらないよう、長さを決めてから値を入れる。
    const differences = new Array<number>(3);
    differences[0] = 1;
    differences[2] = 2;
    expect(() => signedRankTest(differences, 'greater')).toThrow('差が NaN: 1 番目');
  });

  it('0 でない差が 1023 を超えると止まり、0 の差は数えない', () => {
    // 0 の差は 2 の n 乗の n に数えないので、上限は 0 でない差の数に掛ける。
    expect(MAX_PAIRS).toBe(1023);
    const differences = [...new Array<number>(1024).fill(1), ...new Array<number>(6).fill(0)];
    expect(() => signedRankTest(differences, 'two-sided')).toThrow(RangeError);
    expect(() => signedRankTest(differences, 'two-sided')).toThrow(/0 でない差の数は 1023 以下にする: 1024$/);
  });

  it('知らない向きと、向きを渡さない呼び出しは、型検査が止め、実行しても止まる', () => {
    // 検査が無いと、知らない向きを黙ってどれかの向きとして計算する。
    // @ts-expect-error 向きは 'greater'・'less'・'two-sided' のどれか
    expect(() => signedRankTest([1, 2], 'two_sided')).toThrow(RangeError);
    // @ts-expect-error 向きは既定を持たず、必ず渡す
    expect(() => signedRankTest([1, 2])).toThrow('向き');
  });
});
