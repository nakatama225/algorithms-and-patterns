"""符号付き順位検定（``paired.py`` の ``signed_rank_test``）のテスト。

固定値の表の値は、部品とは別の求め方で出した。``SIGNED_RANK`` は、平均順位を定義（より
小さい値の数と同じ値の数）から求め、符号の付け方を全部並べて数えた（部品は、絶対値を並べて
から同じ値のまとまりを探し、通り数の表を足し算で作る）。分母は 2 の n 乗なので、どの値も
小数で正確に表せる。``SIGNED_RANK_ALL_TIED`` は、同じ数の符号検定の値を、パスカルの
三角形を整数の足し算だけで作って求めた。TypeScript のテスト
（``paired-signed-rank.test.ts``）にも同じ表があり、``test_cross_language.py`` が
2つの表を比べる。値は ``float.hex`` で比べる。
"""

import itertools
import math
from collections.abc import Sequence
from fractions import Fraction

import pytest

from algorithms_and_patterns.lib.paired import (
    Alternative,
    SignedRankResult,
    sign_test,
    signed_rank_test,
)

ALTERNATIVES: tuple[Alternative, ...] = ("greater", "less", "two-sided")

# 差の列・0 でない差の数・正の差の順位の和・3つの向きの p 値（greater・less・
# two-sided の順）。行の選び方：
# - 先頭の9行は順位の付け方の基本。(1, 1, -1) は全部が同じ順位、(5, 1, -5, 3) と
#   (0.5, -1.5, 2.5, 2.5, -0.5) は符号をまたいで同じ順位になり、順位の和が .5 で終わる。
#   (0, 0, 1, 2, 3) は 0 の差を除くと (1, 2, 3) と同じになる。(1, -2) は、小さいほうの
#   裾の2倍がちょうど全部の通り数になる
# - 次の22行は、0 の差だけの列、1件の列、同じ順位の多い列、小数の差、0 でない差が
#   16 個までの列
# - 最後の2行：0.1 + 0.2（0.30000000000000004）と 0.3 は2進では別の値なので同じ順位に
#   ならず、0.3 と -0.3 はなる
SIGNED_RANK: list[tuple[tuple[float, ...], int, float, float, float, float]] = [
    ((1, 2, 3), 3, 6.0, 0.125, 1.0, 0.25),
    ((-1, 2, 3), 3, 5.0, 0.25, 0.875, 0.5),
    ((-1, -2, -3), 3, 0.0, 1.0, 0.125, 0.25),
    ((1, 1, -1), 3, 4.0, 0.5, 0.875, 1.0),
    ((5, 1, -5, 3), 4, 6.5, 0.375, 0.75, 0.75),
    ((0.5, -1.5, 2.5, 2.5, -0.5), 5, 10.5, 0.28125, 0.84375, 0.5625),
    ((0, 0, 1, 2, 3), 3, 6.0, 0.125, 1.0, 0.25),
    ((1, -2), 2, 1.0, 0.75, 0.5, 1.0),
    ((3, -1, 4, -1, 5, -9, 2, 6), 8, 25.0, 0.18359375, 0.8359375, 0.3671875),
    ((0, 0, 0), 0, 0.0, 1.0, 1.0, 1.0),
    ((3,), 1, 1.0, 0.5, 1.0, 1.0),
    ((-3,), 1, 0.0, 1.0, 0.5, 1.0),
    ((2, -1, 3, 5, -4), 5, 10.0, 0.3125, 0.78125, 0.625),
    ((1, -1, 2, 3), 4, 8.5, 0.1875, 0.9375, 0.375),
    ((2, -2, 2, 5, -7, 7), 6, 13.5, 0.3125, 0.78125, 0.625),
    ((0, 1, -2, 0, 3, 4), 4, 8.0, 0.1875, 0.875, 0.375),
    ((1, -1, 1, -1, 1), 5, 9.0, 0.5, 0.8125, 1.0),
    ((2, 2, 2, 2), 4, 10.0, 0.0625, 1.0, 0.125),
    ((1, 2, 3, 4, 5, 6), 6, 21.0, 0.015625, 1.0, 0.03125),
    ((-1, -2, -3, -4, -5, -6), 6, 0.0, 1.0, 0.015625, 0.03125),
    ((0.5, -1.5, 2.0, 2.5, -0.5, 1.5, 3.0), 7, 23.0, 0.0859375, 0.953125, 0.171875),
    ((0.25, -0.75, 1.25, 0.125, -2.5, 3.75), 6, 13.0, 0.34375, 0.71875, 0.6875),
    (
        (1, 2, -3, 4, 5, -6, 7, 8, 9, 10),
        10,
        46.0,
        0.0322265625,
        0.9755859375,
        0.064453125,
    ),
    (
        (1, 1, -1, 2, 2, -3, 3, 4, -5, 5, 6, 6),
        12,
        60.0,
        0.05517578125,
        0.95458984375,
        0.1103515625,
    ),
    (
        (0, 2, -2, 0, 3, 3, -1, 4, 5, -5, 6, 0, 7, 8, -9, 10, 0),
        13,
        68.0,
        0.061279296875,
        0.943603515625,
        0.12255859375,
    ),
    (
        (0.5, -1.0, 1.5, 2.0, -2.5, 3.0, 3.5, -4.0, 4.5, 5.0, 5.5, -6.0, 6.5, 7.0, 7.5),
        15,
        93.0,
        0.0318603515625,
        0.972320556640625,
        0.063720703125,
    ),
    (
        (3, -1, 4, 1, -5, 9, 2, 6, -5, 3, 5, 8, -9, 7, 9, 3),
        16,
        101.5,
        0.042388916015625,
        0.959869384765625,
        0.08477783203125,
    ),
    (
        (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16),
        16,
        136.0,
        1.52587890625e-05,
        1.0,
        3.0517578125e-05,
    ),
    (
        (-1, 2, -3, 4, -5, 6, -7, 8, -9, 10, -11, 12, -13, 14),
        14,
        56.0,
        0.4276123046875,
        0.59613037109375,
        0.855224609375,
    ),
    (
        (5, 5, 5, -5, -5, 5, 5, 5, 5, -5, 5),
        11,
        48.0,
        0.11328125,
        0.96728515625,
        0.2265625,
    ),
    ((-5, -3, -1), 3, 0.0, 1.0, 0.125, 0.25),
    ((0.30000000000000004, -0.3), 2, 2.0, 0.5, 0.75, 1.0),
    ((0.3, -0.3), 2, 1.5, 0.75, 0.75, 1.0),
]

# 対の数・正の差の数・正の差の順位の和・3つの向きの p 値。差の列は、1 を正の差の数
# だけ並べ、残りを -1 にして作る。絶対値が全部同じなので順位はどれも (n + 1) / 2 で、
# p 値は同じ数の符号検定と同じになる。通り数を倍精度で数える形では、(54, 3) から下の
# 行の値が変わる。
SIGNED_RANK_ALL_TIED: list[tuple[int, int, float, float, float, float]] = [
    (54, 1, 27.5, 1.0, 3.0531133177191805e-15, 6.106226635438361e-15),
    (54, 3, 82.5, 0.9999999999999175, 1.4593881658697683e-12, 2.9187763317395365e-12),
    (57, 3, 87.0, 0.9999999999999886, 2.1450896614538806e-13, 4.290179322907761e-13),
    (86, 0, 0.0, 1.0, 1.2924697071141057e-26, 2.5849394142282115e-26),
    (86, 43, 1870.5, 0.5428941814587749, 0.5428941814587749, 1.0),
    (86, 86, 3741.0, 1.2924697071141057e-26, 1.0, 2.5849394142282115e-26),
]


def tied(n: int, positives: int) -> list[int]:
    """1 を ``positives`` 個並べ、残りを -1 にした、長さ ``n`` の差の列。"""
    return [1] * positives + [-1] * (n - positives)


def counted(differences: Sequence[float]) -> tuple[int, Fraction, list[Fraction]]:
    """0 でない差の数・順位の和・3つの向きの p 値を、定義どおりに数える。

    部品とは別の求め方。順位は「より小さい絶対値の数 + (同じ絶対値の数 + 1) / 2」。
    符号の付け方 2 の n 乗通りを全部並べる。両側は、順位の和の中心からの離れ方が観測
    以上の通り数で数える。
    """
    values = [Fraction(d) for d in differences if d != 0]
    sizes = [abs(v) for v in values]
    ranks = [
        sum(s < x for s in sizes) + Fraction(sum(s == x for s in sizes) + 1, 2)
        for x in sizes
    ]
    observed = sum((r for r, v in zip(ranks, values, strict=True) if v > 0), Fraction())
    centre = sum(ranks, Fraction()) / 2
    sums = [
        sum((r for r, keep in zip(ranks, signs, strict=True) if keep), Fraction())
        for signs in itertools.product((False, True), repeat=len(values))
    ]
    p = [
        Fraction(sum(s >= observed for s in sums), len(sums)),
        Fraction(sum(s <= observed for s in sums), len(sums)),
        Fraction(
            sum(abs(s - centre) >= abs(observed - centre) for s in sums), len(sums)
        ),
    ]
    return len(values), observed, p


def summary(result: SignedRankResult) -> list[str]:
    return [float(result.nonzero).hex(), result.rank_sum.hex(), result.p.hex()]


class Test固定値の表:
    @pytest.mark.parametrize("row", SIGNED_RANK)
    def test_差の列の表と_数と順位の和と3つの向きのp値が最後の桁まで同じ(
        self, row: tuple[tuple[float, ...], int, float, float, float, float]
    ) -> None:
        """0 の差の扱い、同じ値の順位、裾の境目、向きの取り違えの誤りで、値が変わる。"""
        differences, nonzero, rank_sum, *expected = row
        for alternative, p in zip(ALTERNATIVES, expected, strict=True):
            got = signed_rank_test(differences, alternative=alternative)
            assert summary(got) == summary(SignedRankResult(nonzero, rank_sum, p))

    @pytest.mark.parametrize("row", SIGNED_RANK_ALL_TIED)
    def test_全部が同じ絶対値の54組からの表と_最後の桁まで同じ(
        self, row: tuple[int, int, float, float, float, float]
    ) -> None:
        """通り数を倍精度で数えると、(54, 3) から下の行は最後の桁が変わる。

        表の値は、同じ数の符号検定（固定値の表で確認した部品）とも同じであることを見る。
        """
        n, positives, rank_sum, *expected = row
        assert Fraction(rank_sum) == Fraction(positives * (n + 1), 2)
        for alternative, p in zip(ALTERNATIVES, expected, strict=True):
            got = signed_rank_test(tied(n, positives), alternative=alternative)
            assert summary(got) == summary(SignedRankResult(n, rank_sum, p))
            assert sign_test(positives, n - positives, alternative=alternative) == p

    def test_表は33行と6行で_同じ行を2度置いていない(self) -> None:
        """読み込みや書き写しの誤りで行が減ると、その行を見ないまま通る。"""
        assert len(SIGNED_RANK) == len({row[0] for row in SIGNED_RANK}) == 33
        assert len(SIGNED_RANK_ALL_TIED) == 6
        assert len({row[:2] for row in SIGNED_RANK_ALL_TIED}) == 6

    def test_12組以下の行の値は_定義どおりに数えた値と同じ(self) -> None:
        """表の書き写しの誤りを見つける前提の確認。

        13 組からの行は、数える時間がかかるので除く。
        """
        checked = 0
        for differences, *expected in SIGNED_RANK:
            if sum(d != 0 for d in differences) > 12:
                continue
            nonzero, observed, p = counted(differences)
            assert [nonzero, float(observed), *map(float, p)] == expected, differences
            checked += 1
        assert checked == 28


class Test全通りの数え上げ:
    def test_絶対値の組ごとに_どの符号の付け方を観測にしても_数えた値と同じ(
        self,
    ) -> None:
        """同じ値の順位（平均順位）、0 の差、両側の定め方の誤りで、値が変わる。

        両側は、順位の和の中心からの離れ方で数える。部品の両側（小さいほうの裾の2倍を
        1 で抑える）とは別の定め方で、差が無いときの分布が中心について左右対称なので、
        同じ値になる。
        """
        checked = 0
        for sizes in [(1, 2, 3, 4, 5), (1, 1, 2, 3, 3, 3), (0.5,) * 4, (0, 1, 1, 2)]:
            for signs in itertools.product((1, -1), repeat=len(sizes)):
                differences = [s * size for s, size in zip(signs, sizes, strict=True)]
                nonzero, observed, p = counted(differences)
                for alternative, value in zip(ALTERNATIVES, p, strict=True):
                    got = signed_rank_test(differences, alternative=alternative)
                    assert (got.nonzero, got.rank_sum) == (nonzero, float(observed))
                    assert got.p == float(value), (differences, alternative)
                checked += 1
        assert checked == 32 + 64 + 16 + 16


class Test性質:
    def test_全部が同じ絶対値なら_同じ数の符号検定と同じp値(self) -> None:
        """順位がどれも同じなら、順位の和は正の差の数に比例し、分布は二項分布になる。"""
        n = 10
        for positives in range(n + 1):
            differences = [3] * positives + [-3] * (n - positives)
            for alternative in ALTERNATIVES:
                got = signed_rank_test(differences, alternative=alternative)
                assert got.p == sign_test(
                    positives, n - positives, alternative=alternative
                )

    @pytest.mark.parametrize("n", [54, 86, 200])
    def test_1からnまで全部が正なら_greaterは2のマイナスn乗で_lessは1(
        self, n: int
    ) -> None:
        """全部が負の列はその鏡。上側の裾を観測より大きい和だけで足すと 0 になる。"""
        up = list(range(1, n + 1))
        down = [-d for d in up]
        got = signed_rank_test(up, alternative="greater")
        assert (got.rank_sum, got.p) == (n * (n + 1) / 2, math.ldexp(1, -n))
        assert signed_rank_test(up, alternative="less").p == 1.0
        assert signed_rank_test(down, alternative="less").p == math.ldexp(1, -n)
        assert signed_rank_test(down, alternative="greater").p == 1.0

    def test_符号を反転すると_greaterとlessが入れ替わり_順位の和は残りになる(
        self,
    ) -> None:
        """順位の和の合計は n(n + 1) / 2 なので、反転した列の和はその残りになる。"""
        for differences, nonzero, rank_sum, *_ in SIGNED_RANK:
            flipped = [-d for d in differences]
            forward = [
                signed_rank_test(differences, alternative=a) for a in ALTERNATIVES
            ]
            back = [signed_rank_test(flipped, alternative=a) for a in ALTERNATIVES]
            assert [r.p for r in forward] == [back[1].p, back[0].p, back[2].p]
            assert back[0].rank_sum == nonzero * (nonzero + 1) / 2 - rank_sum
