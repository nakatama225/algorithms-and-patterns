# Python 実装

**現在の状態（2026年12月）**：`src/algorithms_and_patterns/patterns/` に設計の型が4つあります。
残る2つの State と単位を型で分ける型は、標準ライブラリ（`typing.assert_never` と `match`、
`typing.NewType`）で足りるので、部品を置かず、書き方の見本を `tests/patterns/test_state.py`・
`test_state_traits.py`・`test_brand.py` に置いています。`lib/`（共通部品）には
決定的な擬似乱数（`rng.py`）と、状態の要約（`state_hash.py`）と、固定刻みの時間（`fixed_step.py`）と、
格子と幅優先の最短経路（`grid.py`）と、連鎖の一括処理と最も早い時刻（`cascade.py`）と、外から来た値の
読み取り（`strict_read.py` と、10 進の整数を書いた文字列を読む `decimal_text.py`）と、毎回読む値の判定
（`sampling.py`）と、輪の上の位置（`ring.py`）と、パーセンタイル（`percentile.py`）と、禁則つきの行詰め
（`line_break.py`）と、大円距離（`geo.py`）と、最小ベイズリスクによる選択（`mbr.py`）と、符号検定と符号付き順位検定（`paired.py`）があります。
固定刻みの時間の待つ部品（締め切りまで眠る関数とフレームの輪）は、Python だけに置いています。TypeScript 版が `lib/` に置いた二分探索は、
標準ライブラリの `bisect` で足りるので置いていません。`problems/` はまだありません。

```text
python/
  pyproject.toml     依存と、静的検査（ruff）・型検査（mypy）・テスト（pytest）の設定
  uv.lock            依存の版を固定したもの。手で編集しない
  src/
    algorithms_and_patterns/
      py.typed       型注釈つきのパッケージであることの印。これが無いと、ほかのプロジェクトから
                     import したときに型検査が型注釈を読まない
      lib/           共通部品。patterns/ と problems/ を読み込まない
      patterns/      設計の型（抽象定義）
  tests/             src と同じ構造。State と単位を型で分ける型は部品が無く、書き方の見本をテストに置いている
    test_layers.py   lib/ が patterns/ と problems/ を読み込んでいないことの検査。src には対応しない
    test_mypy_settings.py  テストの type: ignore が働く mypy の設定（strict と、使われていない注釈の
                     指摘）のままかの検査。pyproject.toml を読む。src には対応しない
    lib/
      test_rng_derive_seed.py  rng.py の種を導く関数（derive_seed）のテスト。test_rng.py から分けた
      test_cross_language.py   TypeScript のテストの固定値の表を読み、Python のテストの表と比べる。
                               python/ の外のファイルを読む、ただ1つのテスト。src には対応しない
      test_determinism_guard.py  lib/ が乱数・時刻・起動ごとに変わる値（hash・id）を使っていないことの
                                 検査。禁じる名前の一覧はここが正。src には対応しない
      test_fixed_step.py         fixed_step.py の経過時間を刻みの数に換える部品（StepAccumulator）のテスト
      test_fixed_step_rate.py    fixed_step.py の倍率の部品（RateScaler）のテスト
      test_fixed_step_frames.py  fixed_step.py の締め切りまで眠る関数とフレームの輪のテスト
      fake_time.py               上のテストが使う偽の時計と偽の待ち方。テストの補助で、src には対応しない
      test_grid.py               grid.py の格子の入れ物（Grid）のテスト
      test_grid_path.py          grid.py の幅優先の最短経路（find_path）の探し方のテスト
      test_grid_path_invalid.py  grid.py の幅優先の最短経路（find_path）が止める値のテスト
      test_cascade.py            cascade.py の一括処理（cascade）のたどり方のテスト
      test_cascade_earliest_times.py  cascade.py の最も早い時刻（earliest_times）のテスト
      test_cascade_invalid.py    cascade.py の2つの関数が止める値のテスト
      fake_reaches.py            上のテストが使う偽の届く関係。テストの補助で、src には対応しない
      test_strict_read.py        strict_read.py の項目を1つ取り出す関数（read_int・read_list など）のテスト
      test_strict_read_json.py   strict_read.py の JSON の文字列を読み込む関数（load_json_object）のテスト
      test_strict_read_enum.py   strict_read.py の閉じた種類への読み替え（read_enum）のテスト
      error_head.py              上のテストと test_decimal_text.py が使う、止めた文の頭の比べ方。
                                 テストの補助で、src には対応しない
      test_sampling.py           sampling.py の2つのしきい値（Hysteresis）と大きいほうの軸（dominant_axis）のテスト
      test_sampling_press.py     sampling.py の押し始め（EdgeDetector）と短い押し（PressLatch）のテスト。
                                 test_sampling.py から分けた
      test_percentile.py         percentile.py のパーセンタイル（percentile）のテスト
      test_line_break.py         line_break.py の単位の切り方（break_units）のテスト
      test_line_break_fill.py    line_break.py の行への詰め方（fill_lines・break_lines）と止める値のテスト。
                                 test_line_break.py から分けた
      test_geo.py                geo.py の緯度と経度の組（LatLon）と大円距離（great_circle_km）のテスト
      test_mbr.py                mbr.py の最小ベイズリスクによる選択（mbr_select）のテスト
      test_paired.py             paired.py の符号検定（sign_test）のテスト
      test_paired_signed_rank.py  paired.py の符号付き順位検定（signed_rank_test）の順位と通り数の数え方のテスト。
                                  test_paired.py から分けた
      test_paired_signed_rank_inputs.py  paired.py の符号付き順位検定が受ける差の値と止める値のテスト。
                                         test_paired_signed_rank.py から分けた
    patterns/
      test_command_arrival.py    command.py の届いた範囲を持つ記録（ArrivalLog）のテスト。
                                 test_command.py から分けた
      test_command_sources.py    command_sources.py の出どころを合わせる部品（CombinedSource）のテスト
      test_command_handover.py   command_sources.py の途中で替わる出どころ（Handover・HandoverSource）の
                                 テスト。test_command_sources.py から分けた
      test_command_handover_replay.py  command_sources.py の途中で替わる出どころを、届いた命令で進める側と
                                       保存したものを再生する側で比べるテスト。test_command_handover.py から分けた
      test_state.py              State の書き方の見本と、扱い忘れを見つける検査。src には対応しない
      test_state_traits.py       State で、種類ごとの性質を1つの関数にまとめる見本。test_state.py から分けた
      test_brand.py              単位を型で分ける型（typing.NewType）の書き方の見本。src には対応しない
      test_phased_update_invalid.py  phased_update.py の二段の更新（advance_in_phases）が、呼ぶ側の関数の
                                     例外をそのまま伝えることと、型検査が止めるもののテスト。
                                     test_phased_update.py から分けた
```

標準ライブラリだけで書いているので、実行に要る依存はありません。
開発用の依存（ruff・mypy・pytest）だけを入れています。

置いてある型の一覧と、TypeScript 版との違いは[リポジトリ全体の README](../README.md) にあります。

## 検査

```sh
uv sync --frozen
uv run ruff check .          # 静的検査
uv run ruff format --check . # 書式
uv run mypy                  # 型検査（--strict 相当に exhaustive-match を足したもの）
uv run pytest                # テスト
```

`requires-python` は 3.11 以降です。3.12 から入った型引数の書き方（`class CommandLog[C]:`）は
3.11 では構文エラーになるので、`TypeVar` で書いています。
