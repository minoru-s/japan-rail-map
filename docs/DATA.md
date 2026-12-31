# データの構成と更新手順

## 配布データ

2025年12月31日時点の国土数値情報 N02 をベースに、統合後の9,043駅と、案内名の補正を含む605路線・系統を収録。集計できる駅間は9,611組。同じ系統内の重複線形を除去し、別の系統には別の記録を付ける。案内と原典の違いは全路線について検証したものではない。表示色や駅マークは独自描画。英字、駅の読み、駅番号を含め、各社の公式表示と異なる場合がある。

- [鉄道と過年度の差分](rail-data.md) は国土交通省の2020〜2025年度版。線形が旧版と異なる理由は未判定。2020〜2024年の地図は旅客案内への補正前の路線名を用いる。
- [背景](base-data.md) は国土交通省と国土地理院の地理データを加工。都道府県の目安には [Natural Earth Admin 1](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) の外周を使用。簡略化の影響で9,043駅のうち83駅は都道府県未割当。県境区間や判定できない区間は「県境・未配分」に集約する。
- [駅名の英字と読み](reading.md) は Wikidata 等を照合。公式の駅ページへのリンクは JR東日本の東京・上野・中野・御茶ノ水・水道橋・三鷹、近鉄の桑名など一部のみ。
- [JRの旅客案内と私鉄9社の営業キロ](passenger.md) は、2025年度の線形に各社公式資料の照合結果を適用する。原典路線名と旅客向けの案内名を分ける。資料の基準日が異なる場合がある。

## 地下鉄の追加処理

- [東京メトロ 旅客営業規程](https://www.tokyometro.jp/ticket/terms/pdf/ryokyaku_eigyo_260119.pdf) の営業キロ表を使用。丸ノ内線分岐線を分けた10路線、171駅間で195.0 km。副都心線は小竹向原〜渋谷を収録し、和光市〜小竹向原は有楽町線に集計している。直通区間の系統別の扱いは未完。
- [横浜市交通局 地下鉄の営業キロ](https://www.city.yokohama.lg.jp/kotsu/sub/unchin/sub_unchin.files/0011_20220207.pdf) を使用。ブルーラインの1号線と3号線を関内でつなぎ、湘南台〜あざみ野を一系統として扱う。グリーンラインと合わせ40駅間で53.4 km。
- `scripts/km.mjs` が公表累計値の差を0.1 km単位で求め、隣接駅の一致を検証して付与する。既知の営業キロは私鉄9社を合わせ1,096区間、1,590.8 km。残る8,515区間は距離の分母と分子の両方から除く。JRの距離は未収録。乗った区間と日付の記録は距離の有無にかかわらず保持する。

## 更新手順

通常の開発では同梱の `packs/` だけを使用する。データ自体を更新するときだけ各資料の再生成手順を確認して次を実行する。Python 3.12 の仮想環境を推奨。背景用パッケージは [背景の手順](base-data.md) を参照。取得元が変わると件数も変わり得るため、生成後に検証する。

```sh
python3 scripts/rail.py --years 2020 2021 2022 2023 2024
python3 scripts/rail_diff.py
python3 scripts/rail_check.py
python3 scripts/passenger.py public/data/rail.json public/data/network.json
python3 scripts/mileage.py public/data/network.json
python3 scripts/reading.py
python3 scripts/prefs.py
python3 scripts/base.py
npm run refresh
npm test
```

`refresh` は `public/data/` 内の入力が揃ったときにのみ使う。配布用のファイルを再作成し、`packs/catalog.json` と `packs/data/` を更新する。過年度ごとのデータ、現行の索引・背景、2度角の詳細線形をそれぞれJSONからgzipに変換し、内容ハッシュをファイル名に含めている。Web配信では `.bin` の中身を変換せずバイナリのまま返す。サービスワーカーはアプリ本体を更新し、地図データは明示的な保存操作で更新する。
