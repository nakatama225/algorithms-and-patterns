"""符号検定（``paired.py`` の ``sign_test``）のテスト。

固定値の表（``SIGN_TEST``）の値は、部品とは別の求め方で出した。パスカルの三角形を整数の
足し算だけで作り、上側と下側の通り数の和を 2 の n 乗で割った分数を、正しく丸めて小数に
した（部品は、二項係数の行を掛け算と割り切れる割り算で作る）。TypeScript のテスト
（``paired.test.ts``）にも同じ表があり、``test_cross_language.py`` が2つの表を比べる。
値は ``float.hex`` で比べ、最後の桁まで見る。
"""

import itertools
import math
from fractions import Fraction

import pytest

from algorithms_and_patterns.lib.paired import MAX_PAIRS, Alternative, sign_test

ALTERNATIVES: tuple[Alternative, ...] = ("greater", "less", "two-sided")

# 1つ目のほうが大きかった対の数・2つ目のほうが大きかった対の数・3つの向きの p 値
# （greater・less・two-sided の順）。行の選び方：
# - (0, 0) は対が無い。(1, 0) から (10, 0) までは片方だけで、greater は 2 の -n 乗
# - (2, 2)・(3, 3)・(5, 5)・(28, 29)・(512, 511) は中央の近く。両側は、小さいほうの
#   裾の2倍が全部の通り数を超え、1 で抑える。(3, 2) は 2 × 16 が全部の通り数 32 と
#   ちょうど等しい
# - (3, 50) は 53 組。倍精度（double precision）で数えても正しい値になる最大の組数
# - (3, 51)・(51, 3) は 54 組。倍精度で数えると最後の桁が違う最初の組数
# - (3, 54)・(28, 29) は 57 組。二項係数 C(57, 28) が 2**53 - 1 を超える
# - (1023, 0)・(0, 1023)・(512, 511) は上限。最小の p 値は 2 の -1023 乗（非正規化数）
SIGN_TEST: list[tuple[int, int, float, float, float]] = [
    (0, 0, 1.0, 1.0, 1.0),
    (1, 0, 0.5, 1.0, 1.0),
    (0, 1, 1.0, 0.5, 1.0),
    (3, 0, 0.125, 1.0, 0.25),
    (0, 3, 1.0, 0.125, 0.25),
    (5, 0, 0.03125, 1.0, 0.0625),
    (0, 5, 1.0, 0.03125, 0.0625),
    (10, 0, 0.0009765625, 1.0, 0.001953125),
    (8, 1, 0.01953125, 0.998046875, 0.0390625),
    (1, 8, 0.998046875, 0.01953125, 0.0390625),
    (7, 2, 0.08984375, 0.98046875, 0.1796875),
    (2, 7, 0.98046875, 0.08984375, 0.1796875),
    (2, 2, 0.6875, 0.6875, 1.0),
    (3, 3, 0.65625, 0.65625, 1.0),
    (5, 5, 0.623046875, 0.623046875, 1.0),
    (3, 2, 0.5, 0.8125, 1.0),
    (30, 10, 0.0011107168866146822, 0.9996602258725034, 0.0022214337732293643),
    (3, 50, 0.999999999999841, 2.759792394613214e-12, 5.519584789226428e-12),
    (3, 51, 0.9999999999999175, 1.4593881658697683e-12, 2.9187763317395365e-12),
    (51, 3, 1.4593881658697683e-12, 0.9999999999999175, 2.9187763317395365e-12),
    (3, 54, 0.9999999999999886, 2.1450896614538806e-13, 4.290179322907761e-13),
    (28, 29, 0.6043167861104097, 0.5, 1.0),
    (77, 0, 6.617444900424222e-24, 1.0, 1.3234889800848443e-23),
    (0, 77, 1.0, 6.617444900424222e-24, 1.3234889800848443e-23),
    (40, 37, 0.40994645187452433, 0.6756044188446776, 0.8198929037490487),
    (37, 40, 0.6756044188446776, 0.40994645187452433, 0.8198929037490487),
    (60, 17, 4.454923984167437e-07, 0.9999998791184359, 8.909847968334874e-07),
    (40, 46, 0.774726211999205, 0.2950178055742787, 0.5900356111485574),
    (1023, 0, 1.1125369292536007e-308, 1.0, 2.2250738585072014e-308),
    (0, 1023, 1.0, 1.1125369292536007e-308, 2.2250738585072014e-308),
    (512, 511, 0.5, 0.5249278058929795, 1.0),
]

# greater の厳密な値（既約分数）。上側の裾の二項係数を分数のまま足して求めた。二項係数を
# ``math.comb`` で求めた形と、分数の掛け算で組み立てた形の2通りで同じ値になったもの
# （どちらも部品とは別の求め方）。表の greater がこれを正しく丸めた値であることを下で
# 確認する。
EXACT_GREATER: dict[tuple[int, int], Fraction] = {
    (0, 0): Fraction(1),
    (1, 0): Fraction(1, 2),
    (0, 1): Fraction(1),
    (3, 0): Fraction(1, 8),
    (0, 3): Fraction(1),
    (5, 0): Fraction(1, 32),
    (0, 5): Fraction(1),
    (10, 0): Fraction(1, 1024),
    (8, 1): Fraction(5, 256),
    (7, 2): Fraction(23, 256),
    (2, 7): Fraction(251, 256),
    (3, 3): Fraction(21, 32),
    (30, 10): Fraction(305311533, 274877906944),
    (77, 0): Fraction(1, 151115727451828646838272),
    (0, 77): Fraction(1),
    (40, 37): Fraction(7743669536414350926417, 18889465931478580854784),
    (37, 40): Fraction(51047226611691689817173, 75557863725914323419136),
    (60, 17): Fraction(8415113482625763, 18889465931478580854784),
}


def float_count(positives: int, negatives: int, alternative: Alternative) -> float:
    """通り数を、int でなく倍精度の小数のまま数える形（対照に使う）。

    二項係数は c × (n − k) ÷ (k + 1) で作り、上側と下側は k の小さい順に足す。全部の
    通り数は 1 を n 回 2 倍した値（2 の累乗なのでちょうど表せる）。TypeScript のテストの
    ``floatCount`` と同じ形で、同じ値を出す。
    """
    n = positives + negatives
    upper = lower = 0.0
    c = 1.0
    for k in range(n + 1):
        if k >= positives:
            upper += c
        if k <= positives:
            lower += c
        c = c * (n - k) / (k + 1)
    total = 1.0
    for _ in range(n):
        total *= 2
    if alternative == "greater":
        return upper / total
    if alternative == "less":
        return lower / total
    return min(2 * min(upper, lower), total) / total


class Test固定値の表:
    @pytest.mark.parametrize(
        ("positives", "negatives", "greater", "less", "two_sided"), SIGN_TEST
    )
    def test_3つの向きのp値が_表と最後の桁まで同じ(
        self,
        positives: int,
        negatives: int,
        greater: float,
        less: float,
        two_sided: float,
    ) -> None:
        """裾の境目（≥ と >）や向きの取り違え、両側の抑え方の誤りで、値が変わる。

        54 組からの行は、通り数を倍精度で数えると最後の桁が変わる。
        """
        expected = (greater, less, two_sided)
        got = tuple(
            sign_test(positives, negatives, alternative=alternative)
            for alternative in ALTERNATIVES
        )
        assert [value.hex() for value in got] == [value.hex() for value in expected]

    def test_表は31行で_同じ組を2度置いていない(self) -> None:
        """読み込みや書き写しの誤りで行が減ると、その行を見ないまま通る。"""
        assert len(SIGN_TEST) == 31
        assert len({(row[0], row[1]) for row in SIGN_TEST}) == 31

    def test_表の値は_二項係数の和の分数を正しく丸めた値(self) -> None:
        """表の書き写しの誤りを見つける前提の確認。

        二項係数は ``math.comb`` で求め、分数のまま割ってから小数にする（部品とも、表を
        作ったパスカルの三角形とも別の求め方）。
        """
        for positives, negatives, *expected in SIGN_TEST:
            n = positives + negatives
            upper = sum(math.comb(n, k) for k in range(positives, n + 1))
            lower = sum(math.comb(n, k) for k in range(positives + 1))
            total = 2**n
            exact = [
                Fraction(upper, total),
                Fraction(lower, total),
                min(Fraction(1), 2 * Fraction(min(upper, lower), total)),
            ]
            assert [float(value) for value in exact] == expected

    def test_greaterの18行は_二項係数を分数のまま足した値を丸めた値(self) -> None:
        """表の値の書き写しの誤りと、別の求め方と一致しない値を見つける前提の確認。

        分母が 2 の 77 乗のように大きい行も、既約分数のまま書き、小数に丸めて比べる。
        """
        table = {(row[0], row[1]): row[2] for row in SIGN_TEST}
        assert len(EXACT_GREATER) == 18
        for key, exact in EXACT_GREATER.items():
            assert table[key] == float(exact), key


class Test全通りの数え上げ:
    def test_12組までの全部の組と3つの向きで_符号の並べ方を全部数えた値と同じ(
        self,
    ) -> None:
        """両側は「観測と同じかそれより偏った」並べ方を、両方の裾から数える。

        1つ目のほうが大きい対の数を k とすると、偏りは |2k − n| で測れる。部品の両側
        （小さいほうの裾の2倍を 1 で抑える）とは別の定め方で、差が無いときの分布が左右
        対称なので、同じ値になる。
        """
        checked = 0
        for n in range(13):
            # 2 の n 乗通りの符号の並べ方ごとの、1つ目のほうが大きい対の数。
            ks = [sum(order) for order in itertools.product((True, False), repeat=n)]
            total = len(ks)
            for positives in range(n + 1):
                expected = (
                    Fraction(sum(k >= positives for k in ks), total),
                    Fraction(sum(k <= positives for k in ks), total),
                    Fraction(
                        sum(abs(2 * k - n) >= abs(2 * positives - n) for k in ks), total
                    ),
                )
                for alternative, value in zip(ALTERNATIVES, expected, strict=True):
                    got = sign_test(positives, n - positives, alternative=alternative)
                    assert got == float(value), (positives, n - positives, alternative)
                checked += 1
        assert checked == 91


class Test性質:
    @pytest.mark.parametrize("n", [0, 1, 9, 10, 53, 54, 57])
    def test_2つの数を入れ替えると_greaterとlessが入れ替わり_両側は変わらない(
        self, n: int
    ) -> None:
        """差が無いときの分布は左右対称なので、向きを逆にした組の片側は入れ替わる。

        両側をいつも上側の2倍にする誤りや、倍精度で数える誤りで崩れる。
        """
        for positives in range(n + 1):
            negatives = n - positives
            forward = [
                sign_test(positives, negatives, alternative=a) for a in ALTERNATIVES
            ]
            back = [
                sign_test(negatives, positives, alternative=a) for a in ALTERNATIVES
            ]
            assert (forward[0], forward[1], forward[2]) == (back[1], back[0], back[2])

    @pytest.mark.parametrize("n", [10, 53])
    def test_greaterと_1つ下の数のlessを足すと1(self, n: int) -> None:
        """P(X ≥ k) + P(X ≤ k − 1) = 1。上側の裾を k + 1 から足す誤りで崩れる。

        53 組までは丸めが生じないので、等号で比べる。
        """
        for k in range(1, n + 1):
            greater = sign_test(k, n - k, alternative="greater")
            less = sign_test(k - 1, n - k + 1, alternative="less")
            assert greater + less == 1.0, k

    def test_両側は1を超えない(self) -> None:
        """2倍しただけで抑えないと、中央の近くで 1 を超える（(2, 2) では 1.375）。"""
        for n in range(21):
            for positives in range(n + 1):
                assert sign_test(positives, n - positives, alternative="two-sided") <= 1

    @pytest.mark.parametrize("n", [54, 86, 1023])
    def test_全部が同じ向きなら_その向きの片側は2のマイナスn乗(self, n: int) -> None:
        """2 の -1023 乗は非正規化数だが、ちょうど表せる。"""
        assert sign_test(n, 0, alternative="greater") == math.ldexp(1, -n)
        assert sign_test(0, n, alternative="less") == math.ldexp(1, -n)
        assert math.ldexp(1, -1023) > 0

    def test_57組では_1つの二項係数が2の53乗マイナス1を超える(self) -> None:
        """表に 57 組の行を置く理由（前提）。56 組では、どの二項係数も収まる。"""
        assert math.comb(57, 28) > 2**53 - 1
        assert max(math.comb(56, k) for k in range(57)) <= 2**53 - 1

    def test_倍精度で数えると_54組から最後の桁が違う(self) -> None:
        """BigInt をやめて number で数える変更を、表の行が止められることの対照。

        53 組の (3, 50) は倍精度でも表と同じ値になる。54 組の (3, 51) は最後の桁が違い、
        57 組の (28, 29) の less は、ちょうど 1/2 のはずが 1/2 より大きくなる。
        """
        assert float_count(3, 50, "greater") == 0.999999999999841
        assert float_count(3, 51, "greater") == 0.9999999999999174
        assert sign_test(3, 51, alternative="greater") == 0.9999999999999175
        assert float_count(28, 29, "less") == 0.5000000000000001
        assert sign_test(28, 29, alternative="less") == 0.5


class Test止める値:
    @pytest.mark.parametrize(("positives", "negatives"), [(-1, 0), (0, -1), (-5, 3)])
    def test_負の数は止まる(self, positives: int, negatives: int) -> None:
        """検査が無いと、負の数でも p 値を返す（(5, -2) は 0.0 になる）。"""
        with pytest.raises(ValueError, match="0 以上にする"):
            sign_test(positives, negatives, alternative="greater")

    @pytest.mark.parametrize("value", [2.5, 3.0, True])
    def test_intでない数は止まる(self, value: object) -> None:
        """3.0 と True も止める。True は int の子なので、型検査は止めない。

        検査が無いと、True は 1 組として数え、小数は ``range`` の TypeError（どの引数の
        誤りかが文から分からない）で止まる。
        """
        with pytest.raises(TypeError, match="int で渡す"):
            sign_test(value, 0, alternative="greater")  # type: ignore[arg-type]
        with pytest.raises(TypeError, match="int で渡す"):
            sign_test(0, value, alternative="greater")  # type: ignore[arg-type]

    @pytest.mark.parametrize(("positives", "negatives"), [(1024, 0), (512, 512)])
    def test_対の数が1023を超えると止まる(self, positives: int, negatives: int) -> None:
        """TypeScript 版は 2 の 1024 乗を小数で表せないので、両方の言語でそろえる。"""
        assert MAX_PAIRS == 1023
        with pytest.raises(ValueError, match="1023 以下にする: 1024"):
            sign_test(positives, negatives, alternative="two-sided")

    @pytest.mark.parametrize("alternative", ["two_sided", "Greater", ""])
    def test_知らない向きは止まる(self, alternative: str) -> None:
        """検査が無いと、知らない向きを両側として黙って計算する。"""
        with pytest.raises(ValueError, match="向き"):
            sign_test(3, 0, alternative=alternative)  # type: ignore[arg-type]

    def test_向きを渡さないと止まる(self) -> None:
        """既定を持たない。片側と両側で p 値がおよそ2倍違い、黙って片方に倒さない。"""
        with pytest.raises(TypeError):
            sign_test(3, 0)  # type: ignore[call-arg]

    def test_向きを位置で渡すと止まる(self) -> None:
        """向きはキーワード専用の引数。位置で受けると、呼び出しの行から向きが読めない。"""
        with pytest.raises(TypeError, match="positional"):
            sign_test(3, 0, "greater")  # type: ignore[call-arg]
        # 対照：キーワードで渡せば計算する。
        assert sign_test(3, 0, alternative="greater") == 0.125

    def test_向きと数が両方誤りなら_向きの文で止まる(self) -> None:
        """確認は、向き・各数・合計の順に行う。順が変わると、止める文が変わる。"""
        with pytest.raises(ValueError, match="向き"):
            sign_test(-1, 0, alternative="x")  # type: ignore[arg-type]
        # 前提：負の数だけなら、数の文で止まる。
        with pytest.raises(ValueError, match="0 以上にする"):
            sign_test(-1, 0, alternative="greater")
