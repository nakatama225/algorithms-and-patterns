"""対応のある検定（paired test） — 同じ対象を2つの条件で測った値の差を検定する。

符号検定（sign test）と符号付き順位検定（Wilcoxon signed-rank test）を置く。差が
無いという帰無仮説（null hypothesis）のもとでは、どの対でも差の正と負は確率 1/2 で
決まる、とみなし、起こりうる符号の並べ方を全部数えて、観測と同じかそれより偏った
並べ方の割合を p 値として返す。正規分布で近似しないので、対が少なくても近似の誤差を
含まない。

通り数は int で数え、p 値は「通り数 ÷ 2 の n 乗」の割り算1回だけで小数にする
（n は検定に使う対の数）。int どうしの割り算は正しく丸められ、割る数が 2 の累乗
なので、TypeScript 版（``typescript/src/lib/paired.ts``）の
``Number(通り数) / Number(2 の n 乗)`` と最後の桁まで同じ値になる。そのことは、
両方の言語のテストに置いた固定値の表で確認している。計算は整数の足し算・掛け算・
割り切れる割り算と、最後の1回の割り算（符号付き順位検定の順位の和は、2倍した
整数を 2 で割る1回を足す）だけで、``round`` と小数の累乗を使わない（README
「決定性を崩す書き方の検査」）。
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal, get_args

Alternative = Literal["greater", "less", "two-sided"]
"""対立仮説（alternative hypothesis）の向き。

``"greater"`` は1つ目のほうが大きい、``"less"`` は2つ目のほうが大きい、``"two-sided"``
はどちらかに差がある。名前は広く使われている統計のライブラリ（SciPy など）にそろえた。
"""

MAX_PAIRS = 1023
"""対の数の上限。

TypeScript 版は 2 の 1024 乗を number で表せず（``Number`` にすると
``Infinity``）、p 値が 0 か NaN になる。Python は int のまま割れるが、2つの言語で
同じ答えを約束できる範囲にそろえる（乱数の上限を 2**53 - 1 にそろえたのと同じ考え）。
"""

_ALTERNATIVES: tuple[str, ...] = get_args(Alternative)


def sign_test(positives: int, negatives: int, *, alternative: Alternative) -> float:
    """符号検定（sign test）の厳密な p 値を返す。

    差が無いとき、1つ目のほうが大きい対の数 X は、試行の数 n = positives + negatives、
    確率 1/2 の二項分布（binomial distribution）に従う。その分布の通り数（二項係数）を
    int で数え、観測した ``positives`` と同じかそれより偏る通り数を 2 の n 乗で割る。
    差の大きさは使わないので、差の列でなく、向きごとの対の数を受ける。

    Args:
        positives: 1つ目のほうが大きかった対の数。0 以上の int。
        negatives: 2つ目のほうが大きかった対の数。0 以上の int。等しかった対は、どちらの
            向きも示さないので、どちらの数にも含めない。
        alternative: 対立仮説の向き。キーワードで必ず渡す。``"greater"`` は
            P(X ≥ positives)、``"less"`` は P(X ≤ positives)、``"two-sided"`` は
            分布の裾（tail）のうち小さいほうの通り数を2倍し、全部の通り数で抑えた値。
            差が無いときの分布は左右対称なので、両側は、観測と同じかそれより偏った
            通り数を両方の裾で足したものと同じになる。既定を持たないのは、片側と両側で
            p 値がおよそ2倍違い、向きは結果を見る前に決めるものだから。

    Returns:
        p 値。対が無い（n = 0）ときは 1.0（差を示すものが何も無い）。

    Raises:
        TypeError: ``positives`` か ``negatives`` が int でないとき（2.5・3.0・
            True）。bool は int の子なので型検査は True を止めず、止めなければ 1 組と
            して数える。
        ValueError: 向きが3つのどれでもないとき、数が負のとき、対の数が
            ``MAX_PAIRS`` を超えるとき。どれも数え始める前に止める。
    """
    _check_alternative(alternative)
    _check_count("1つ目のほうが大きかった対の数", positives)
    _check_count("2つ目のほうが大きかった対の数", negatives)
    n = positives + negatives
    _check_pair_count(n, "対の数（positives + negatives）")
    upper = 0  # X ≥ positives となる通り数
    lower = 0  # X ≤ positives となる通り数
    coefficient = 1  # 二項係数 C(n, k)
    for k in range(n + 1):
        if k >= positives:
            upper += coefficient
        if k <= positives:
            lower += coefficient
        # C(n, k) × (n − k) は k + 1 で割り切れ、C(n, k + 1) になる。k = n で 0 になる。
        coefficient = coefficient * (n - k) // (k + 1)
    return _p_value(upper, lower, n, alternative)


@dataclass(frozen=True, slots=True)
class SignedRankResult:
    """符号付き順位検定の結果。報告には p 値のほかに、検定に使った対の数と統計量も要る。

    Attributes:
        nonzero: 0 でない差の数（検定に使った対の数）。
        rank_sum: 正の差の順位の和。同じ値に平均順位（midrank）を付けるので、
            .5 で終わりうる。
        p: p 値。
    """

    nonzero: int
    rank_sum: float
    p: float


def signed_rank_test(
    differences: Sequence[float], *, alternative: Alternative
) -> SignedRankResult:
    """符号付き順位検定（Wilcoxon signed-rank test）の厳密な p 値を返す。

    0 の差を除き、残った差を絶対値の小さい順に並べて 1 から順位を付け、同じ絶対値には
    平均順位を付ける。正の差の順位の和を統計量にし、符号の付け方 2 の n 乗通りの
    全部で数えた和の分布と比べる。同じ値があるときは、その順位のままの分布（条件付きの
    分布）で数える。順位を2倍した整数で数えるので、平均順位が .5 で終わっても厳密。

    差の値は、並べる順・``==``・絶対値・符号にしか使わない。同じ順位かは ``==`` で
    決め、許容差は持たない（許容差で比べると、a と b、b と c が等しくても a と c が
    そうとは限らず、同じ順位のまとまりが並べ方で変わる）。刻みのある値は、呼ぶ側が
    刻みの整数にしてから差を取る。

    Args:
        differences: 対ごとの差（1つ目 − 2つ目）。差は呼ぶ側が取る。0（-0.0 も）は
            どちらの向きも示さないので除く。無限大は受ける。書き換えない。
        alternative: 対立仮説の向き。キーワードで必ず渡す。``"greater"`` は観測以上、
            ``"less"`` は観測以下の和の割合、``"two-sided"`` は小さいほうの裾を2倍して
            1 で抑えた値（分布は全部の順位の合計の半分を中心に左右対称）。

    Returns:
        0 でない差の数・正の差の順位の和・p 値。全部の差が 0 なら ``(0, 0.0, 1.0)``。

    Raises:
        ValueError: 向きが3つのどれでもないとき、列が空のとき（集計の誤りで対が1つも
            残らなかったことを、全部の差が 0 だったことと区別する）、NaN を含むとき
            （並べた順が決まらない）、0 でない差の数が ``MAX_PAIRS`` を超えるとき。
            どれも順位を付ける前に止める。
    """
    _check_alternative(alternative)
    if len(differences) == 0:
        raise ValueError("差の列が空")
    for index, difference in enumerate(differences):
        # 自分と等しくない値は NaN だけ。math.isnan は int を float に変換するので、
        # float の範囲を超える int を渡すと OverflowError で止まってしまう。
        if difference != difference:
            raise ValueError(f"差が NaN: {index} 番目")
    # != 0 で見るので -0.0 も除く。符号のビットで見ると、-0.0 を負の差として数える。
    nonzero = [d for d in differences if d != 0]
    n = len(nonzero)
    _check_pair_count(n, "0 でない差の数")
    ranks = _doubled_midranks([abs(d) for d in nonzero])
    observed = sum(r for r, d in zip(ranks, nonzero, strict=True) if d > 0)
    # counts[s]：正の差の、2倍した順位の和が s になる符号の付け方の数。和の最大は
    # n(n + 1)。順位を1つずつ足し、届く和の最大から下りて、同じ順位を2度使わない。
    counts = [0] * (n * (n + 1) + 1)
    counts[0] = 1
    reach = 0
    for rank in ranks:
        reach += rank
        for total in range(reach, rank - 1, -1):
            counts[total] += counts[total - rank]
    upper = sum(counts[observed:])
    lower = sum(counts[: observed + 1])
    return SignedRankResult(n, observed / 2, _p_value(upper, lower, n, alternative))


def _doubled_midranks(values: Sequence[float]) -> list[int]:
    """値ごとの平均順位を、2倍した整数で返す。

    小さい順に並べ、0 から数えた位置 i から j までが同じ値なら、どれにも
    (i + 1 + j + 1) / 2 の2倍 = i + j + 2 を付ける。小数の順位を求めてから丸めると、
    丸め方の違いで値が変わりうるので、整数のまま求める。使う所が符号付き順位検定
    だけなので、非公開にしてここに置く。
    """
    order = sorted(range(len(values)), key=lambda i: values[i])
    ranks = [0] * len(values)
    start = 0
    while start < len(order):
        end = start
        while end + 1 < len(order) and values[order[end + 1]] == values[order[start]]:
            end += 1
        for position in range(start, end + 1):
            ranks[order[position]] = start + end + 2
        start = end + 1
    return ranks


def _check_alternative(alternative: str) -> None:
    """向きが3つのどれかであることを確認する。知らない向きを両側などに倒さない。"""
    if alternative not in _ALTERNATIVES:
        raise ValueError(
            "向き（alternative）は 'greater'・'less'・'two-sided' のどれかにする: "
            f"{alternative!r}"
        )


def _check_count(name: str, value: int) -> None:
    """数が 0 以上の int であることを確認する（percentile の百分率と同じ書き方）。"""
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{name}は int で渡す: {value!r}")
    if value < 0:
        raise ValueError(f"{name}は 0 以上にする: {value}")


def _check_pair_count(n: int, name: str) -> None:
    """検定に使う対の数が ``MAX_PAIRS`` 以下であることを確認する。

    上限の確認はここ1か所にまとめる。``name`` は、止める文に書く、何の数か。
    """
    if n > MAX_PAIRS:
        raise ValueError(f"{name}は {MAX_PAIRS} 以下にする: {n}")


def _p_value(upper: int, lower: int, n: int, alternative: Alternative) -> float:
    """上側と下側の通り数から、向きに合う p 値を割り算1回で求める。

    Args:
        upper: 観測と同じかそれより大きい側の通り数。
        lower: 観測と同じかそれより小さい側の通り数。
        n: 対の数。全部の通り数は 2 の n 乗。
        alternative: 対立仮説の向き。

    Returns:
        通り数 ÷ 2 の n 乗を、正しく丸めた小数。両側は、小さいほうの裾の2倍を全部の
        通り数で抑えてから割る（中央の近くでは2倍が全部の通り数を超える）。
    """
    total = 1 << n
    if alternative == "greater":
        count = upper
    elif alternative == "less":
        count = lower
    else:
        count = min(2 * min(upper, lower), total)
    return count / total
