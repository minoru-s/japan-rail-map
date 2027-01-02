# JR 営業キロの収録根拠

地図基準日 2025-12-31、調査日 2026-12-31。対象はアプリにある JR 4,551 区間。営業キロを収録した 4,315 区間のうち、駅間単位で事業者・国交省の公表資料で確認したものは **26 区間**。補助資料を使った **4,289 区間は暫定値**（`edge.kmProvisional` が `true`）。残る 236 区間の距離は未収録。

- 系統分離後の常磐線は快速39.6 km、各駅停車29.7 km、取手〜岩沼306.3 km。下表の元データを駅間ごとに振り分け、上野〜日暮里は京浜東北線の同区間を使用。いずれも暫定値。
- 会社全体・線区別の営業キロと、乗車を記録する運行系統ごとの営業キロは集計対象が異なる。同じ線路上の異なる運行系統は別計上。休止区間について運行状況の判定はしていない。
- 駅間の累計営業キロを 0.1 km 単位の整数で保持し、同じ系統に同名駅が複数ない場合だけ既存の隣接関係を使って差を取る。駅順や地図上の距離からの補間、会社合計に合わせた比例配分はしない。
- 原典が示すのは会社別・路線別の総延長や主要駅間のみの場合がある。数値を照合できる範囲で比較した。支線、会社をまたぐ路線、直通運転、原典と案内上の区間が異なる系統を含め、全区間の総延長を個別に検証したものではない。
- 補助資料の駅名と累計キロを抽出し、アプリの駅名・隣接関係と照合した。表記の異なる飛驒・飛騨、ケ・ヶなどは同一視した。現行地図に存在しない駅や接続を作らず、2024年以前の地図には適用しない。函館本線五稜郭は併記の 3.4 km、仁山は信号場表記の 21.2 km を採用した。
- 未収録例は山陰線、長崎本線、日田彦山線、留萌線、おおさか東線。東海道線の荒尾を経由する一部、予讃線の五郎〜新谷など、駅間の接続自体に疑義のある箇所も保留。

## 駅間単位で使った一次資料

| 出典 | 採用区間 | 区間数 |
|---|---|---:|
| [国交省 北海道新幹線 開業時の運賃](https://www.mlit.go.jp/common/001114207.pdf#page=9) | 新青森〜新函館北斗 | 3 |
| [国交省 北陸新幹線 長野・金沢間](https://www.mlit.go.jp/common/001062049.pdf#page=34) | 長野〜上越妙高〜金沢 | 7 |
| [国交省 北陸新幹線 金沢・敦賀間](https://www.mlit.go.jp/common/001712636.pdf) | 金沢〜敦賀 | 6 |
| [国交省 西九州新幹線](https://www.mlit.go.jp/common/001482048.pdf#page=7) | 武雄温泉〜長崎 | 4 |
| [JR西日本 区間別平均通過人員および旅客運輸収入](https://www.westjr.co.jp/company/info/issue/data/pdf/data2025_08.pdf) | 博多〜博多南、兵庫〜和田岬、鳳〜東羽衣 | 3 |
| [JR四国 区間別平均通過人員](https://www.jr-shikoku.co.jp/04_company/disclose/pdf/average/2023.pdf) | 児島〜宇多津 | 1 |
| [九州運輸局 線路施設・運転の概要](https://wwwtb.mlit.go.jp/kyushu/content/000369764.pdf) | 門司〜下関、田吉〜宮崎空港 | 2 |

## 合計の参照資料と扱い

- [JR東日本 路線別ご利用状況](https://www.jreast.co.jp/rosen_avr/pdf/rosen02.pdf)、[JR東海 駅数・営業キロ](https://company.jr-central.co.jp/_assets_company/_pdf/ir/library/factsheets/factsheets2026-02-02.pdf)、[JR西日本 営業線区](https://www.westjr.co.jp/company/info/issue/data/pdf/data2026_07.pdf)、[JR北海道 営業エリア](https://www.jrhokkaido.co.jp/corporate/company/com_02.html)と上表の JR 西日本・四国・九州運輸局資料。例として JR京都線 42.8 km、JR神戸線 33.1 + 54.8 km、関西線の名古屋〜亀山 59.9 km、東海道新幹線 552.6 km は区間合計が一致。
- 北陸新幹線上越妙高〜敦賀は国交省の駅間営業キロ合計 293.6 km を優先。富山〜金沢は新高岡で分けた 18.9 + 39.6 = 58.5 km。JR西日本の集計表では同区間が 58.6 km、上越妙高〜敦賀が 293.7 km と 0.1 km 差がある。
- 山陽新幹線は JR西日本の新大阪〜岡山 180.3 km、岡山〜広島 161.3 km、広島〜博多 302.4 km、計 644.0 km を採用。[JR旅客営業規則 第69条](https://www.jreast.co.jp/ryokaku/02_hen/03_syo/01_setsu/03.html)で新岩国〜徳山の旅客運賃・料金は岩徳線経由の特例がある。このため新岩国〜徳山は、対応する山陽本線の岩国〜徳山間の累計キロ差 414.9 − 346.1 = 68.8 km を使用。特例の 47.1 km との差は 21.7 km。運賃計算には使用しない。
- 東海道・山陽・東北・上越・北陸（高崎〜長野）・九州新幹線の駅間は [セイコー WZ790 付属表](https://www.seikowatches.com/id-id/-/media/Files/Common/Seiko/instructions/Japanese/W/WZ790/WZ790.pdf#page=3) を照合。東海道は[駅間距離表](https://shinkansen-yoyaku.com/shinkansenqa/tickets/distance-validity-period.pdf)も参照。
- 相鉄線直通の[JR東日本公式資料](https://www.jreast.co.jp/press/2018/20190229.pdf)の鶴見〜羽沢横浜国大は 8.8 km。武蔵小杉〜羽沢横浜国大は横須賀線上の武蔵小杉〜鶴見 7.8 km を加えた 16.6 km の暫定値。

- 豊肥本線は補助資料の駅間欄と累計欄の差があったため、原水〜肥後大津は 3.7 km、緒方〜豊後清川は 5.1 km と駅間欄を優先し、[別資料](https://railway.sidearrow.net/line/detail/3258bcaf/)でも差を照合した。大糸線の簗場〜南神城は累計 52.8 − 46.3 = 6.5 km を採用。

## 暫定値の補助資料

暫定値4,289区間の内訳は在来線4,208区間と新幹線81区間。新幹線は上記の資料を参照。以下は在来線の暫定値に用いた日本語版ウィキペディアの記事と参照した版の一覧。1つの記事を複数区間で参照しているため、区間別の199行で169版を示している。各距離は表の区間ごとの小計であり、運行系統全体の距離と異なる場合がある。

- **原資料**　日本語版ウィキペディア各記事の執筆者。記事名のリンクは参照版の固定URLで、各記事の「履歴表示」から執筆者を確認できる。
- **加工**　シンプル路線図が駅名の表記を統一し、累計キロから駅間距離を算出。旅客案内上の系統・駅順に合わせて区間を組み替え、上記の資料と照合して一部を補正した。
- **利用条件**　日本語版ウィキペディアを基にした当該データとその加工部分を [クリエイティブ・コモンズ 表示–継承 4.0 国際（CC BY-SA 4.0）](https://creativecommons.org/licenses/by-sa/4.0/deed.ja) で提供する。対象は下表に対応する在来線の暫定営業キロのデータ部分に限る。シンプル路線図のプログラムと他の出典の資料にはそれぞれ別の権利がある。再利用時は、記事へのリンク、執筆者、加工の旨、ライセンスを明示し、変更した部分にも同じ条件を適用する。[ウィキメディア財団利用規約 第7条](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use/ja)も参照。

| 系統 ID | 収録区間 | km | 補助資料 |
|---|---|---:|---|
| jr-jy | 東京〜東京 | 34.5 | [山手線](https://ja.wikipedia.org/w/index.php?oldid=111774144) |
| jr-jk | 大船〜大宮 | 81.2 | [京浜東北線](https://ja.wikipedia.org/w/index.php?oldid=112092407) |
| jr-jt | 東京〜熱海 | 104.6 | [東海道線 (JR東日本)](https://ja.wikipedia.org/w/index.php?oldid=112157483) |
| jr-jo | 久里浜〜東京 | 73.3 | [横須賀・総武快速線](https://ja.wikipedia.org/w/index.php?oldid=111716873) |
| jr-jo-rapid | 東京〜千葉 | 39.2 | [横須賀・総武快速線](https://ja.wikipedia.org/w/index.php?oldid=111716873) |
| jr-jb | 三鷹〜千葉 | 60.2 | [中央・総武緩行線](https://ja.wikipedia.org/w/index.php?oldid=112353312) |
| jr-jc | 東京〜高尾 | 53.1 | [中央線快速](https://ja.wikipedia.org/w/index.php?oldid=112141373) |
| jr-tozai-direct | 三鷹〜中野 | 9.4 | [中央・総武緩行線](https://ja.wikipedia.org/w/index.php?oldid=112353312) |
| jr-ju | 東京〜大宮 | 30.5 | [宇都宮線](https://ja.wikipedia.org/w/index.php?oldid=111970050) |
| jr-ja | 大崎〜大宮 | 36.9 | [埼京線](https://ja.wikipedia.org/w/index.php?oldid=112309594) |
| jr-biwako | 長浜〜京都 | 75.4 | [琵琶湖線](https://ja.wikipedia.org/w/index.php?oldid=112124767) |
| jr-kyoto | 京都〜大阪 | 42.8 | [JR京都線](https://ja.wikipedia.org/w/index.php?oldid=112356894) |
| jr-kobe | 大阪〜姫路 | 87.9 | [JR神戸線](https://ja.wikipedia.org/w/index.php?oldid=111989772) |
| jr-osaka-loop | 天王寺〜天王寺 | 21.7 | [大阪環状線](https://ja.wikipedia.org/w/index.php?oldid=111466819) |
| jr-yamatoji | JR難波〜加茂 | 54.0 | [大和路線](https://ja.wikipedia.org/w/index.php?oldid=111021091) |
| jr-yumesaki | 西九条〜桜島 | 4.1 | [桜島線](https://ja.wikipedia.org/w/index.php?oldid=112011126) |
| jr-sagano | 京都〜園部 | 34.2 | [嵯峨野線](https://ja.wikipedia.org/w/index.php?oldid=111056075) |
| jr-takarazuka | 大阪〜篠山口 | 66.1 | [JR宝塚線](https://ja.wikipedia.org/w/index.php?oldid=112114891) |
| jr-kinokuni | 新宮〜和歌山 | 200.7 | [紀勢本線](https://ja.wikipedia.org/w/index.php?oldid=112265021) |
| l21f2a620 | 川崎〜立川 | 35.5 | [南武線](https://ja.wikipedia.org/w/index.php?oldid=111996001) |
| l21f2a620 | 尻手〜浜川崎 | 4.1 | [南武線](https://ja.wikipedia.org/w/index.php?oldid=111996001) |
| l4f3133a9 | 名古屋〜塩尻 | 174.8 | [中央線 (名古屋地区)](https://ja.wikipedia.org/w/index.php?oldid=111959136)・[中央本線](https://ja.wikipedia.org/w/index.php?oldid=112011513) |
| l863e4512 | 亀山〜新宮 | 180.2 | [紀勢本線](https://ja.wikipedia.org/w/index.php?oldid=112265021) |
| l166b37f8 | 岐阜〜猪谷 | 189.2 | [高山本線](https://ja.wikipedia.org/w/index.php?oldid=112007078) |
| l274d5255 | 猪谷〜富山 | 36.6 | [高山本線](https://ja.wikipedia.org/w/index.php?oldid=112007078) |
| lfcb7bb4a | 亀山〜加茂 | 61.0 | [関西本線](https://ja.wikipedia.org/w/index.php?oldid=112145414) |
| lb9872d56 | 高尾〜塩尻 | 169.0 | [中央本線](https://ja.wikipedia.org/w/index.php?oldid=112011513) |
| lb9872d56 | 岡谷〜塩尻 | 27.7 | [中央本線](https://ja.wikipedia.org/w/index.php?oldid=112011513) |
| l3ff951d3 | 長浜〜敦賀 | 38.2 | [北陸本線](https://ja.wikipedia.org/w/index.php?oldid=112339104) |
| l526e0c2a | あおば通〜石巻 | 49.0 | [仙石線](https://ja.wikipedia.org/w/index.php?oldid=111717720) |
| l565161be | 大宮〜高麗川 | 30.6 | [川越線](https://ja.wikipedia.org/w/index.php?oldid=111962616) |
| l3c883e87 | 郡山〜新津 | 175.6 | [磐越西線](https://ja.wikipedia.org/w/index.php?oldid=112233554) |
| lf336ba54 | 八王子〜倉賀野 | 92.0 | [八高線](https://ja.wikipedia.org/w/index.php?oldid=112232079) |
| lcd91dee7 | 名古屋〜亀山 | 59.9 | [関西線 (名古屋地区)](https://ja.wikipedia.org/w/index.php?oldid=109992002) |
| l97d3c718 | 天王寺〜和歌山 | 61.3 | [阪和線](https://ja.wikipedia.org/w/index.php?oldid=112322564) |
| l4d042b04 | 府中本町〜西船橋 | 71.8 | [武蔵野線](https://ja.wikipedia.org/w/index.php?oldid=111740883) |
| lcbe2a0e5 | 松本〜南小谷 | 70.1 | [大糸線](https://ja.wikipedia.org/w/index.php?oldid=111783132) |
| l0c72dbb7 | 南小谷〜糸魚川 | 35.3 | [大糸線](https://ja.wikipedia.org/w/index.php?oldid=111783132) |
| l1f173833 | 九頭竜湖〜越前花堂 | 52.5 | [越美北線](https://ja.wikipedia.org/w/index.php?oldid=112145418) |
| l5b703c97 | 岡山〜総社 | 20.4 | [吉備線](https://ja.wikipedia.org/w/index.php?oldid=112141164) |
| l0ea77f82 | 高田〜奈良 | 29.4 | [桜井線](https://ja.wikipedia.org/w/index.php?oldid=111898496) |
| le9e426a8 | 宇野〜岡山 | 32.8 | [宇野線](https://ja.wikipedia.org/w/index.php?oldid=111378845) |
| l6d2c3ac8 | 桑園〜北海道医療大学 | 28.9 | [札沼線](https://ja.wikipedia.org/w/index.php?oldid=112233688) |
| lb05f17b6 | 鵡川〜苫小牧 | 30.5 | [日高本線](https://ja.wikipedia.org/w/index.php?oldid=112191880) |
| l08911d00 | 旭川〜稚内 | 259.4 | [宗谷本線](https://ja.wikipedia.org/w/index.php?oldid=111881985) |
| l2c8f928d | 新旭川〜生田原 | 137.7 | [石北本線](https://ja.wikipedia.org/w/index.php?oldid=110395242) |
| le937857c | 網走〜東釧路 | 166.2 | [釧網本線](https://ja.wikipedia.org/w/index.php?oldid=112011415) |
| l4db8df70 | 原田〜若松 | 66.1 | [筑豊本線](https://ja.wikipedia.org/w/index.php?oldid=111885292) |
| lb71820bf | 和歌山〜和歌山市 | 3.3 | [紀勢本線](https://ja.wikipedia.org/w/index.php?oldid=112265021) |
| l01d22bb6 | 篠山口〜福知山 | 48.1 | [JR宝塚線](https://ja.wikipedia.org/w/index.php?oldid=112114891) |
| laf753565 | 熱海〜大垣 | 305.4 | [東海道線 (静岡地区)](https://ja.wikipedia.org/w/index.php?oldid=112153275)・[東海道線 (名古屋地区)](https://ja.wikipedia.org/w/index.php?oldid=111126597) |
| laf753565 | 垂井〜米原 | 27.8 | [東海道線 (名古屋地区)](https://ja.wikipedia.org/w/index.php?oldid=111126597) |
| laf753565 | 大垣〜美濃赤坂 | 5.0 | [美濃赤坂線](https://ja.wikipedia.org/w/index.php?oldid=111357132) |
| l2c8f928d | 西留辺蘂〜網走 | 77.8 | [石北本線](https://ja.wikipedia.org/w/index.php?oldid=110395242) |
| l495058c5 | 広島〜備中神代 | 159.1 | [芸備線](https://ja.wikipedia.org/w/index.php?oldid=111904652) |
| lc902802e | 東岡山〜相生 | 57.4 | [赤穂線](https://ja.wikipedia.org/w/index.php?oldid=112140945) |
| l8be9b92b | 窪川〜多度津 | 198.7 | [土讃線](https://ja.wikipedia.org/w/index.php?oldid=112342300) |
| l01f264f9 | 松山〜高松 | 194.4 | [予讃線](https://ja.wikipedia.org/w/index.php?oldid=112346440) |
| l01f264f9 | 向井原〜松山 | 14.1 | [予讃線](https://ja.wikipedia.org/w/index.php?oldid=112346440) |
| l01f264f9 | 伊予大洲〜向井原 | 41.0 | [予讃線](https://ja.wikipedia.org/w/index.php?oldid=112346440) |
| l01f264f9 | 宇和島〜伊予大洲 | 48.1 | [予讃線](https://ja.wikipedia.org/w/index.php?oldid=112346440) |
| l01f264f9 | 内子〜向井原 | 23.5 | [予讃線](https://ja.wikipedia.org/w/index.php?oldid=112346440) |
| l56a286b5 | 京橋〜木津 | 44.8 | [片町線](https://ja.wikipedia.org/w/index.php?oldid=111933307) |
| l951dd01c | 児島〜茶屋町 | 12.9 | [本四備讃線](https://ja.wikipedia.org/w/index.php?oldid=111003689) |
| l12e205c7 | 小倉〜鹿児島 | 462.6 | [日豊本線](https://ja.wikipedia.org/w/index.php?oldid=112267574) |
| lf112aef9 | 南千歳〜新得 | 132.4 | [石勝線](https://ja.wikipedia.org/w/index.php?oldid=112338928) |
| lfdd941d1 | 居能〜小野田 | 11.6 | [小野田線](https://ja.wikipedia.org/w/index.php?oldid=111799191) |
| lfdd941d1 | 雀田〜長門本山 | 2.3 | [小野田線](https://ja.wikipedia.org/w/index.php?oldid=111799191) |
| l4f3813ba | 千葉〜銚子 | 81.3 | [総武本線](https://ja.wikipedia.org/w/index.php?oldid=112308402) |
| l3a73c511 | 高崎〜宮内 | 162.6 | [上越線](https://ja.wikipedia.org/w/index.php?oldid=112134382) |
| l740678f5 | 日暮里〜岩沼 | 343.7 | [常磐線](https://ja.wikipedia.org/w/index.php?oldid=112230637) |
| lb819ee48 | 門司港〜八代 | 232.3 | [鹿児島本線](https://ja.wikipedia.org/w/index.php?oldid=112153204) |
| lb819ee48 | 鹿児島〜川内 | 49.3 | [鹿児島本線](https://ja.wikipedia.org/w/index.php?oldid=112153204) |
| lb56f9230 | 東京〜蘇我 | 43.0 | [京葉線](https://ja.wikipedia.org/w/index.php?oldid=112063963) |
| lc1e1657c | 沼ノ端〜白石 | 56.6 | [千歳線](https://ja.wikipedia.org/w/index.php?oldid=111061740) |
| lba82ebeb | 姫路〜下関 | 473.3 | [山陽本線](https://ja.wikipedia.org/w/index.php?oldid=111054473) |
| l5f9985d1 | 青森〜福島 | 484.5 | [山形線](https://ja.wikipedia.org/w/index.php?oldid=111463087)・[奥羽本線](https://ja.wikipedia.org/w/index.php?oldid=112134333) |
| lfa0b4cb6 | 大宮〜盛岡 | 505.0 | [宇都宮線](https://ja.wikipedia.org/w/index.php?oldid=111970050)・[東北本線](https://ja.wikipedia.org/w/index.php?oldid=112351427) |
| ld323a781 | 函館〜大沼 | 27.0 | [函館本線](https://ja.wikipedia.org/w/index.php?oldid=112289166) |
| ld323a781 | 大沼〜森 | 35.3 | [函館本線](https://ja.wikipedia.org/w/index.php?oldid=112289166) |
| ld323a781 | 森〜長万部 | 62.8 | [函館本線](https://ja.wikipedia.org/w/index.php?oldid=112289166) |
| ld323a781 | 大沼〜駒ヶ岳 | 9.5 | [函館本線](https://ja.wikipedia.org/w/index.php?oldid=112289166) |
| l9af6b37a | 富良野〜滝川 | 54.6 | [根室本線](https://ja.wikipedia.org/w/index.php?oldid=111795994) |
| l9af6b37a | 新得〜根室 | 307.5 | [根室本線](https://ja.wikipedia.org/w/index.php?oldid=111795994) |
| l5f0f71f1 | 長万部〜岩見沢 | 211.0 | [室蘭本線](https://ja.wikipedia.org/w/index.php?oldid=111600551) |
| l5f0f71f1 | 室蘭〜東室蘭 | 7.0 | [室蘭本線](https://ja.wikipedia.org/w/index.php?oldid=111600551) |
| lfeb61e9c | 鶴見〜扇町 | 7.0 | [鶴見線](https://ja.wikipedia.org/w/index.php?oldid=112150190) |
| lfeb61e9c | 浅野〜海芝浦 | 1.7 | [鶴見線](https://ja.wikipedia.org/w/index.php?oldid=112150190) |
| lfeb61e9c | 武蔵白石〜大川 | 1.0 | [鶴見線](https://ja.wikipedia.org/w/index.php?oldid=112150190) |
| lea92e441 | 水戸〜安積永盛 | 137.5 | [水郡線](https://ja.wikipedia.org/w/index.php?oldid=111454451) |
| lea92e441 | 上菅谷〜常陸太田 | 9.5 | [水郡線](https://ja.wikipedia.org/w/index.php?oldid=111454451) |
| lfd0ca16e | 直江津〜新潟 | 136.3 | [信越本線](https://ja.wikipedia.org/w/index.php?oldid=112134508) |
| lfd0ca16e | 篠ノ井〜長野 | 9.3 | [信越本線](https://ja.wikipedia.org/w/index.php?oldid=112134508) |
| lfd0ca16e | 横川〜高崎 | 29.7 | [信越本線](https://ja.wikipedia.org/w/index.php?oldid=112134508) |
| l5368a24e | 唐津〜姪浜 | 42.6 | [筑肥線](https://ja.wikipedia.org/w/index.php?oldid=112252041) |
| l5368a24e | 伊万里〜山本 | 25.7 | [筑肥線](https://ja.wikipedia.org/w/index.php?oldid=112252041) |
| l8727ab1e | 佐倉〜松岸 | 75.4 | [成田線](https://ja.wikipedia.org/w/index.php?oldid=112308479) |
| l8727ab1e | 成田〜我孫子 | 32.9 | [成田線](https://ja.wikipedia.org/w/index.php?oldid=112308479) |
| l8727ab1e | 成田〜成田空港 | 10.8 | [成田線](https://ja.wikipedia.org/w/index.php?oldid=112308479) |
| ld323a781 | 黒松内〜旭川 | 290.8 | [函館本線](https://ja.wikipedia.org/w/index.php?oldid=112289166) |
| l6e521301 | 三角〜宇土 | 25.6 | [三角線](https://ja.wikipedia.org/w/index.php?oldid=111000610) |
| l59931876 | 大分〜久留米 | 141.5 | [久大本線](https://ja.wikipedia.org/w/index.php?oldid=112297001) |
| l3bc5b537 | 佐世保〜江北 | 48.8 | [佐世保線](https://ja.wikipedia.org/w/index.php?oldid=111001772) |
| l54f69ba8 | 吉松〜都城 | 61.6 | [吉都線](https://ja.wikipedia.org/w/index.php?oldid=111001666) |
| l5500e57c | 久保田〜西唐津 | 42.5 | [唐津線](https://ja.wikipedia.org/w/index.php?oldid=110998636) |
| l0e910f5e | 早岐〜諫早 | 47.6 | [大村線](https://ja.wikipedia.org/w/index.php?oldid=111001749) |
| l6bd71a0a | 田川後藤寺〜新飯塚 | 13.3 | [後藤寺線](https://ja.wikipedia.org/w/index.php?oldid=111000479) |
| l7f7903e8 | 枕崎〜鹿児島中央 | 87.8 | [指宿枕崎線](https://ja.wikipedia.org/w/index.php?oldid=111001528) |
| l68deccdc | 志布志〜南宮崎 | 88.9 | [日南線](https://ja.wikipedia.org/w/index.php?oldid=111131181) |
| lc47026eb | 吉塚〜桂川 | 25.1 | [篠栗線](https://ja.wikipedia.org/w/index.php?oldid=110196809) |
| l2f1d12de | 八代〜隼人 | 124.2 | [肥薩線](https://ja.wikipedia.org/w/index.php?oldid=112043398) |
| lc21c81cf | 熊本〜大分 | 148.0 | [豊肥本線](https://ja.wikipedia.org/w/index.php?oldid=111896803) |
| lf697b806 | 宇美〜西戸崎 | 25.4 | [香椎線](https://ja.wikipedia.org/w/index.php?oldid=111001445) |
| l04f5b4ca | 富良野〜旭川 | 54.8 | [富良野線](https://ja.wikipedia.org/w/index.php?oldid=111158292) |
| l7c4274e6 | 若井〜北宇和島 | 76.3 | [予土線](https://ja.wikipedia.org/w/index.php?oldid=112134218) |
| l1caec637 | 新谷〜内子 | 5.3 | [内子線](https://ja.wikipedia.org/w/index.php?oldid=111796730) |
| ldbbcc796 | 佃〜佐古 | 67.5 | [徳島線](https://ja.wikipedia.org/w/index.php?oldid=112334677) |
| lca663fce | 阿波海南〜徳島 | 77.8 | [牟岐線](https://ja.wikipedia.org/w/index.php?oldid=112230361) |
| l0b275228 | 徳島〜高松 | 74.5 | [高徳線](https://ja.wikipedia.org/w/index.php?oldid=112334660) |
| lc889d8af | 池谷〜鳴門 | 8.5 | [鳴門線](https://ja.wikipedia.org/w/index.php?oldid=112221799) |
| l48960c0e | 小山〜新前橋 | 84.4 | [両毛線](https://ja.wikipedia.org/w/index.php?oldid=112327037) |
| laa7dee2d | 上総亀山〜木更津 | 32.2 | [久留里線](https://ja.wikipedia.org/w/index.php?oldid=112134485) |
| l750226fd | 拝島〜武蔵五日市 | 11.1 | [五日市線](https://ja.wikipedia.org/w/index.php?oldid=111995998) |
| l4b8ad211 | 東能代〜川部 | 147.2 | [五能線](https://ja.wikipedia.org/w/index.php?oldid=111904549) |
| lcb5ef4cf | 仙台〜羽前千歳 | 58.0 | [仙山線](https://ja.wikipedia.org/w/index.php?oldid=111463606) |
| l1508cb2e | 伊東〜熱海 | 16.9 | [伊東線](https://ja.wikipedia.org/w/index.php?oldid=111445409) |
| l2433f26b | 久慈〜八戸 | 64.9 | [八戸線](https://ja.wikipedia.org/w/index.php?oldid=111465986) |
| la8e98ff0 | 蘇我〜安房鴨川 | 119.4 | [内房線](https://ja.wikipedia.org/w/index.php?oldid=112217581) |
| le2740fc1 | 北上〜横手 | 61.1 | [北上線](https://ja.wikipedia.org/w/index.php?oldid=112288493) |
| lb5e1424d | 小出〜会津若松 | 135.2 | [只見線](https://ja.wikipedia.org/w/index.php?oldid=111454822) |
| lcf5e3268 | 大前〜渋川 | 55.3 | [吾妻線](https://ja.wikipedia.org/w/index.php?oldid=112165351) |
| l458c6c88 | 千葉〜安房鴨川 | 93.3 | [外房線](https://ja.wikipedia.org/w/index.php?oldid=111741390) |
| l102c5bcb | 野辺地〜大湊 | 58.4 | [大湊線](https://ja.wikipedia.org/w/index.php?oldid=111466007) |
| l68d7c0b5 | 気仙沼〜一ノ関 | 62.0 | [大船渡線](https://ja.wikipedia.org/w/index.php?oldid=112134434) |
| ld33ede9c | 小淵沢〜小諸 | 78.9 | [小海線](https://ja.wikipedia.org/w/index.php?oldid=112225700) |
| l4de2eda5 | 宮古〜盛岡 | 102.1 | [山田線](https://ja.wikipedia.org/w/index.php?oldid=111984455) |
| l5639d077 | 北山形〜左沢 | 24.3 | [左沢線](https://ja.wikipedia.org/w/index.php?oldid=111532459) |
| lb11da494 | 東三条〜弥彦 | 17.4 | [弥彦線](https://ja.wikipedia.org/w/index.php?oldid=111454883) |
| l458caa7e | 宇都宮〜日光 | 40.5 | [日光線](https://ja.wikipedia.org/w/index.php?oldid=111742006) |
| ldf72e200 | 大網〜成東 | 13.8 | [東金線](https://ja.wikipedia.org/w/index.php?oldid=112134816) |
| laf5bf6c3 | 東神奈川〜八王子 | 42.6 | [横浜線](https://ja.wikipedia.org/w/index.php?oldid=111730805) |
| la39d2ec1 | 前谷地〜柳津 | 17.5 | [気仙沼線](https://ja.wikipedia.org/w/index.php?oldid=111643909) |
| l41057f90 | 小山〜友部 | 50.2 | [水戸線](https://ja.wikipedia.org/w/index.php?oldid=111741973) |
| lefb3b504 | 青森〜三厩 | 55.8 | [津軽線](https://ja.wikipedia.org/w/index.php?oldid=111998619) |
| la0f52936 | 烏山〜宝積寺 | 20.4 | [烏山線](https://ja.wikipedia.org/w/index.php?oldid=111454331) |
| l807e3a1c | 大曲〜盛岡 | 75.6 | [田沢湖線](https://ja.wikipedia.org/w/index.php?oldid=111934530) |
| lea6a06b8 | 追分〜男鹿 | 26.4 | [男鹿線](https://ja.wikipedia.org/w/index.php?oldid=111472987) |
| l3fbb5671 | 新潟〜新発田 | 27.3 | [白新線](https://ja.wikipedia.org/w/index.php?oldid=111744024) |
| ld91248b6 | 茅ヶ崎〜橋本 | 33.3 | [相模線](https://ja.wikipedia.org/w/index.php?oldid=112077502) |
| l04dfd7b0 | 女川〜小牛田 | 44.7 | [石巻線](https://ja.wikipedia.org/w/index.php?oldid=112153178) |
| l770cdb83 | いわき〜郡山 | 85.6 | [磐越東線](https://ja.wikipedia.org/w/index.php?oldid=111569532) |
| lbfab46dd | 塩尻〜篠ノ井 | 66.7 | [篠ノ井線](https://ja.wikipedia.org/w/index.php?oldid=112351034) |
| lee71275a | 米沢〜坂町 | 90.7 | [米坂線](https://ja.wikipedia.org/w/index.php?oldid=111580713) |
| la8556b8f | 新津〜秋田 | 271.7 | [羽越本線](https://ja.wikipedia.org/w/index.php?oldid=112134375) |
| l5b492432 | 好摩〜大館 | 106.9 | [花輪線](https://ja.wikipedia.org/w/index.php?oldid=112236522) |
| l604823f4 | 柏崎〜新潟 | 83.8 | [越後線](https://ja.wikipedia.org/w/index.php?oldid=112309034) |
| l237b82e8 | 釜石〜花巻 | 90.2 | [釜石線](https://ja.wikipedia.org/w/index.php?oldid=112224345) |
| l69ea1799 | 小牛田〜新庄 | 94.1 | [陸羽東線](https://ja.wikipedia.org/w/index.php?oldid=112301284) |
| l226ef29d | 余目〜新庄 | 43.0 | [陸羽西線](https://ja.wikipedia.org/w/index.php?oldid=111838687) |
| ld992dcb9 | 立川〜奥多摩 | 37.2 | [青梅線](https://ja.wikipedia.org/w/index.php?oldid=112236390) |
| l5efca96e | 豊野〜越後川口 | 96.7 | [飯山線](https://ja.wikipedia.org/w/index.php?oldid=111744007) |
| l80754e80 | 大宮〜高崎 | 74.7 | [高崎線](https://ja.wikipedia.org/w/index.php?oldid=111787081) |
| l334e739a | 香取〜鹿島サッカースタジアム | 17.4 | [鹿島線](https://ja.wikipedia.org/w/index.php?oldid=112134700) |
| la4072c5a | 多気〜鳥羽 | 29.1 | [参宮線](https://ja.wikipedia.org/w/index.php?oldid=112315874) |
| lc7d89853 | 伊勢奥津〜松阪 | 43.5 | [名松線](https://ja.wikipedia.org/w/index.php?oldid=111712026) |
| lc9b052f6 | 多治見〜美濃太田 | 17.8 | [太多線](https://ja.wikipedia.org/w/index.php?oldid=111605910) |
| l4483bdf9 | 国府津〜沼津 | 60.2 | [御殿場線](https://ja.wikipedia.org/w/index.php?oldid=112108268) |
| l6c5543df | 大府〜武豊 | 19.3 | [武豊線](https://ja.wikipedia.org/w/index.php?oldid=111984827) |
| lffed8dd9 | 富士〜甲府 | 88.4 | [身延線](https://ja.wikipedia.org/w/index.php?oldid=112274056) |
| l541fd18b | 豊橋〜辰野 | 195.7 | [飯田線](https://ja.wikipedia.org/w/index.php?oldid=111913462) |
| leb1386dc | 京橋〜尼崎 | 12.5 | [JR東西線](https://ja.wikipedia.org/w/index.php?oldid=112051468) |
| l24ec7218 | 津幡〜和倉温泉 | 59.5 | [七尾線](https://ja.wikipedia.org/w/index.php?oldid=112351642) |
| l4ebf536b | 倉敷〜伯耆大山 | 138.4 | [伯備線](https://ja.wikipedia.org/w/index.php?oldid=111892975) |
| l4ea7075b | 加古川〜谷川 | 48.5 | [加古川線](https://ja.wikipedia.org/w/index.php?oldid=112167330) |
| l50b365b9 | 横川〜あき亀山 | 15.6 | [可部線](https://ja.wikipedia.org/w/index.php?oldid=112265265) |
| ld08b8223 | 海田市〜三原 | 87.0 | [呉線](https://ja.wikipedia.org/w/index.php?oldid=112185639) |
| l14db0ab8 | 和歌山〜王寺 | 87.5 | [和歌山線](https://ja.wikipedia.org/w/index.php?oldid=111780335) |
| lb8e8c724 | 東津山〜鳥取 | 70.8 | [因美線](https://ja.wikipedia.org/w/index.php?oldid=112201296) |
| l13ae5bb6 | 城端〜高岡 | 29.9 | [城端線](https://ja.wikipedia.org/w/index.php?oldid=111452229) |
| l59b7a011 | 米子〜境港 | 17.9 | [境線](https://ja.wikipedia.org/w/index.php?oldid=110980094) |
| l2e24ef88 | 京都〜木津 | 34.7 | [奈良線](https://ja.wikipedia.org/w/index.php?oldid=112090302) |
| l4294ed1e | 姫路〜新見 | 158.1 | [姫新線](https://ja.wikipedia.org/w/index.php?oldid=112201308) |
| l993d708a | 宇部〜新山口 | 33.2 | [宇部線](https://ja.wikipedia.org/w/index.php?oldid=110993921) |
| l639d8df1 | 東舞鶴〜敦賀 | 84.3 | [小浜線](https://ja.wikipedia.org/w/index.php?oldid=112037838) |
| l9226691e | 新山口〜益田 | 93.9 | [山口線](https://ja.wikipedia.org/w/index.php?oldid=112125915) |
| l84c07afd | 櫛ヶ浜〜岩国 | 43.7 | [岩徳線](https://ja.wikipedia.org/w/index.php?oldid=112145469) |
| lfb7da19b | 姫路〜和田山 | 65.7 | [播但線](https://ja.wikipedia.org/w/index.php?oldid=112224609) |
| l916214b0 | 備後落合〜宍道 | 81.9 | [木次線](https://ja.wikipedia.org/w/index.php?oldid=112149588) |
| l1118b905 | 高岡〜氷見 | 16.5 | [氷見線](https://ja.wikipedia.org/w/index.php?oldid=112025459) |
| l94db7a91 | 岡山〜津山 | 58.7 | [津山線](https://ja.wikipedia.org/w/index.php?oldid=112137056) |
| l5f748520 | 山科〜近江塩津 | 74.1 | [湖西線](https://ja.wikipedia.org/w/index.php?oldid=112338606) |
| l23bed6a4 | 福山〜塩町 | 78.0 | [福塩線](https://ja.wikipedia.org/w/index.php?oldid=112145439) |
| l45de7744 | 厚狭〜長門市 | 46.0 | [美祢線](https://ja.wikipedia.org/w/index.php?oldid=112145427) |
| ld623fac0 | 綾部〜東舞鶴 | 26.4 | [舞鶴線](https://ja.wikipedia.org/w/index.php?oldid=110989829) |
| l5f8987ab | 柘植〜草津 | 36.7 | [草津線](https://ja.wikipedia.org/w/index.php?oldid=112277311) |
| l00b061a7 | 日根野〜関西空港 | 11.1 | [関西空港線](https://ja.wikipedia.org/w/index.php?oldid=111320303) |
| jr-sotetsu-direct | 武蔵小杉〜羽沢横浜国大 | 16.6 | [相鉄・JR直通線](https://ja.wikipedia.org/w/index.php?oldid=111741009) |
| l3a73c511 | 越後湯沢〜ガーラ湯沢 | 1.8 | [上越新幹線](https://ja.wikipedia.org/w/index.php?oldid=112242004) |
| lc1e1657c | 南千歳〜新千歳空港 | 2.6 | [千歳線](https://ja.wikipedia.org/w/index.php?oldid=111061740) |
