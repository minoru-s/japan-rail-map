# 駅名の読みと英字表記

2025年度の鉄道データに対応する辞書。統合後の9,043駅に英字表記、うち7,441駅にひらがなの読みを収録した。読みのない1,602駅は漢字・英字で検索できる。手元での機械的な照合と一部の個別補正を行った。鉄道各社の公式表記との全件照合は行っていない。

## 出典とライセンス

- [Wikidata の構造化データ](https://www.wikidata.org/wiki/Wikidata:Data_access)の日本語ラベル、英語ラベル、座標（P625）、[読み仮名（P1814）](https://www.wikidata.org/wiki/Property:P1814)を使用。[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.ja)。2026年12月31日にWikidata Query Serviceから取得した。Wikipediaの本文・画像は使用していない。
- 駅IDと地理的な照合には国土交通省「[国土数値情報（鉄道）2025年度版](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html)」を加工して使用。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)。駅の統合条件は[鉄道データ](rail-data.md)を参照。

## 加工と限界

Wikidataから国内の駅・停留場を取得し、異体字や「ヶ」「ケ」等を正規化した駅名が一致し、代表点が500 m未満にある候補のうち最も近いものを採用した。英字表記は末尾の Station 等を整理し、かなはカタカナをひらがなに変換し、駅、停留場に当たる接尾辞を取り除いた。駅名だけで読みが決まらない場合があるため、漢字からの機械的な推読は行っていない。

座標が一致しない駅、英字ラベルが不完全な駅等は駅IDごとに一部を個別補正した。西院は[嵐電で「さい」、阪急で「さいいん」](https://www.keifuku.co.jp/cms/randen_howto/)と読み分ける。統合駅では英字を Saiin / Sai と併記し、かなに「さいいん」を収録した。近接する同名駅、駅名変更、長音、英語訳、ローマ字の分かち書きは事業者の表記と異なることがある。

## 再生成

`public/data/rail.json` を作成後、リポジトリのルートで以下を実行する。Python 3.10 以上の標準ライブラリで動作する。

```sh
python3 scripts/reading.py
```

初回は公開データを1回取得する。生成時に端末の位置情報やユーザーの検索語を送信する処理はない。取得した応答の保存先は既定でOSの一時ディレクトリの `railall.json`。保存した応答を指定して再現する場合は `--cache ファイル名` を使う。問い合わせ先のデータが更新されると件数や表記が変わる場合がある。出力は `public/data/readings.json`。キーは駅ID、値は `en` と、取得できた場合のみ `kana` を持つオブジェクト。
