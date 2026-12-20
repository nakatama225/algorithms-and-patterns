"""符号付き順位検定（``signed_rank_test``）が受ける差の値と、止める値のテスト。

0 と -0.0 を除くこと、同じ順位を ``==`` で決めること、無限大と、float の範囲を
超える int を受けること、空の列・NaN・上限を超える列・知らない向き・位置で渡した
向き・結果の書き換えを止めること。差の値の約束は、順位と通り数の数え方とは別の
理由で変わるので、``test_paired_signed_rank.py`` から分けた。
"""

import dataclasses
import math

import pytest

from algorithms_and_patterns.lib.paired import (
    MAX_PAIRS,
    Alternative,
    SignedRankResult,
    signed_rank_test,
)

ALTERNATIVES: tuple[Alternative, ...] = ("greater", "less", "two-sided")


class Test受ける値:
    def test_マイナス0は_0として除く(self) -> None:
        """0 を符号のビットで見ると、-0.0 を負の差として数える。"""
        assert -0.0 == 0
        assert math.copysign(1, -0.0) == -1
        got = signed_rank_test([-0.0, 1.0], alternative="greater")
        assert (got.nonzero, got.rank_sum, got.p) == (1, 1.0, 0.5)
        # 対照：0 でない、いちばん小さい負の数は除かない。
        assert signed_rank_test([-5e-324, 1.0], alternative="greater").nonzero == 2

    def test_全部の差が0なら_0と0と1を返す(self) -> None:
        """差があることを示すものが何も無いので、どの向きでも p 値は 1。"""
        for alternative in ALTERNATIVES:
            got = signed_rank_test([0, -0.0, 0.0], alternative=alternative)
            assert got == SignedRankResult(nonzero=0, rank_sum=0.0, p=1.0)

    def test_小数の差は_同じに見えても等しくなければ別の順位(self) -> None:
        """同じ順位は == で決める。許容差で比べる誤りで、対照と同じ 1.5 になる。"""
        assert 0.3 - 0.1 != 0.5 - 0.3
        got = signed_rank_test([0.3 - 0.1, -(0.5 - 0.3)], alternative="greater")
        assert got.rank_sum == 1.0
        # 対照：同じ値なら、平均順位 1.5 が両方に付く。
        assert signed_rank_test([0.2, -0.2], alternative="greater").rank_sum == 1.5

    def test_無限大は受け_絶対値のいちばん大きい差として順位を付ける(self) -> None:
        """並べる順と符号が決まるので、順位を付けられる。"""
        got = signed_rank_test([math.inf, -1, 2], alternative="greater")
        assert (got.nonzero, got.rank_sum, got.p) == (3, 5.0, 0.25)
        got = signed_rank_test([math.inf, -math.inf], alternative="greater")
        assert (got.nonzero, got.rank_sum, got.p) == (2, 1.5, 0.75)

    def test_floatの範囲を超えるintも受ける(self) -> None:
        """NaN を ``math.isnan`` で見ると、float にできない int で止まってしまう。"""
        with pytest.raises(OverflowError):
            math.isnan(10**400)  # 前提
        got = signed_rank_test([10**400, -1], alternative="greater")
        assert (got.nonzero, got.rank_sum, got.p) == (2, 2.0, 0.5)

    def test_渡した列を書き換えず_タプルも受ける(self) -> None:
        differences = [3, -1, 0, 2]
        got = signed_rank_test(differences, alternative="less")
        assert differences == [3, -1, 0, 2]
        assert signed_rank_test(tuple(differences), alternative="less") == got


class Test止める値:
    def test_空の列は止まる(self) -> None:
        """集計の誤りで対が1つも残らなかったことを、差が全部 0 だったことと区別する。"""
        with pytest.raises(ValueError, match="差の列が空"):
            signed_rank_test([], alternative="greater")

    def test_NaNを含む列は止まり_止める文に位置を書く(self) -> None:
        """NaN は 0 と等しくないので除かれずに残り、絶対値を並べた順が崩れる。"""
        with pytest.raises(ValueError, match="差が NaN: 1 番目"):
            signed_rank_test([1, math.nan, 2], alternative="greater")

    def test_0でない差が1023を超えると止まり_0の差は数えない(self) -> None:
        """0 の差は 2 の n 乗の n に数えないので、上限は 0 でない差の数に掛ける。"""
        assert MAX_PAIRS == 1023
        differences = [1] * 1024 + [0] * 6
        with pytest.raises(ValueError, match="0 でない差の数は 1023 以下にする: 1024$"):
            signed_rank_test(differences, alternative="two-sided")

    @pytest.mark.parametrize("alternative", ["two_sided", "Greater", ""])
    def test_知らない向きは止まる(self, alternative: str) -> None:
        """検査が無いと、知らない向きを両側として黙って計算する。"""
        with pytest.raises(ValueError, match="向き"):
            signed_rank_test([1, 2], alternative=alternative)  # type: ignore[arg-type]

    def test_向きを渡さないと止まる(self) -> None:
        """既定を持たない。片側と両側で p 値がおよそ2倍違い、黙って片方に倒さない。"""
        with pytest.raises(TypeError):
            signed_rank_test([1, 2])  # type: ignore[call-arg]

    def test_向きを位置で渡すと止まる(self) -> None:
        """向きはキーワード専用の引数。位置で受けると、呼び出しの行から向きが読めない。"""
        with pytest.raises(TypeError, match="positional"):
            signed_rank_test([1, 2], "greater")  # type: ignore[call-arg]
        # 対照：キーワードで渡せば計算する。
        assert signed_rank_test([1, 2], alternative="greater").p == 0.25

    def test_結果の書き換えは止まる(self) -> None:
        """書き換えられると、報告した p 値が検定の結果と一致しなくなる。"""
        got = signed_rank_test([3, -1, 2], alternative="greater")
        with pytest.raises(dataclasses.FrozenInstanceError):
            got.p = 0.0  # type: ignore[misc]
        # 止めた後も、値は元のまま。
        assert got.p == signed_rank_test([3, -1, 2], alternative="greater").p
