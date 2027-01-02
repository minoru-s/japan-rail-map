// 2026-12-31 確認。始終着・停車駅を照合した代表的な列車を掲載。
// JR東日本の列車別時刻表は公開期間が限られるため、改正時に再照合する。
const jr = (id) => 'https://timetables.jreast.co.jp/2701/train/' + id + '.html'
const metro = (line) => 'https://www.tokyometro.jp/station/line_' + line + '/index.html'
const tokyu = 'https://www.tokyu.co.jp/railway/map/pdf/rosen-japanese.pdf'
const tojo = 'https://www.tobu.co.jp/pdf/guide/tobuTJstation.pdf?20230320='
const keisei = 'https://www.keisei.co.jp/keisei/tetudou/railmap/railmap_250401.pdf'
const keikyu = 'https://www.keikyu.co.jp/visit/haneda-airport/access/pdf/access_guide.pdf'
const tx = 'https://www.mir.co.jp/route_map/'

const th = 'https://www.tobu.co.jp/railway/th/timetable/index.html'
const sotetsu = 'https://cdn.sotetsu.co.jp/media/2023/train/stations/download/route-map-download-230318detail.pdf'
const keio = 'https://www.keio.co.jp/assets/pdf/train/station/rosenzu_sp.pdf'
const denentoshi = [['l0ae5448c', '押上', '渋谷'], ['lb3ba4d30', '渋谷', '中央林間']]
const hanzomon = '押上 錦糸町 住吉 清澄白河 水天宮前 三越前 大手町 神保町 九段下 半蔵門 永田町 青山一丁目 表参道 渋谷'
const ebina = [['l11c3027d', '横浜', '海老名']]
const shonandai = [['l11c3027d', '横浜', '二俣川'], ['l3a3bd79e', '二俣川', '湘南台']]
const ogawamachi = [['l94ca2a68', '池袋', '小川町']]
const chuo = [['jr-jc', '東京', '高尾']]
const south = [['jr-ju', '大宮', '東京'], ['jr-jt', '東京', '熱海']]
const saikyo = [
  ['lc58d3ab4', '新木場', '大崎'],
  ['jr-ja', '大崎', '大宮'],
  ['l565161be', '大宮', '川越'],
]
const rinkai = '新木場 東雲 国際展示場 東京テレポート 天王洲アイル 品川シーサイド 大井町 大崎 恵比寿 渋谷 新宿 池袋 板橋 十条 赤羽'
const kawagoe = '大宮 日進 西大宮 指扇 南古谷 川越'
const tozai = '中野 落合 高田馬場 早稲田 神楽坂 飯田橋 九段下 竹橋 大手町 日本橋 茅場町 門前仲町 木場 東陽町'
const toyoko = [['l38e6e5e3', '渋谷', '横浜'], ['l200b0c04', '横浜', '元町・中華街']]
const tyLimited = '渋谷 中目黒 自由が丘 武蔵小杉 菊名 横浜 みなとみらい 元町・中華街'
const airport = ['l4c271322', '京成高砂', '成田空港']
const ueno = [['l3de85e1c', '京成上野', '京成高砂'], airport]
const access = '青砥 京成高砂 東松戸 新鎌ヶ谷 千葉ニュータウン中央 印旛日本医大 成田湯川 空港第2ビル 成田空港'
const narita = [['l3de85e1c', '京成上野', '成田空港']]
const tsukuba = [['l58231a2e', '秋葉原', 'つくば']]

export const eastServices = [
  {
    name: '常磐線各駅停車（千代田線直通）',
    parts: [['lbba340f7', '代々木上原', '綾瀬'], ['jr-jl', '綾瀬', '我孫子']],
    stops: '*', sources: [jr('175/179621'), metro('chiyoda')],
  },
  {
    name: '常磐線普通（上野東京ライン）',
    parts: [['jr-jt', '品川', '東京'], ['jr-ju', '東京', '上野'],
      ['jr-jj', '上野', '取手'], ['l740678f5', '取手', '土浦']],
    stops: '*', sources: [jr('085/087541')],
    note: '上野〜取手では常磐線快速と同じ駅に停車します。',
  },
  {
    name: '快速（平日）', parts: chuo, stops: '*',
    note: '中央線快速の駅を表示。平日は高円寺・阿佐ヶ谷・西荻窪にも停車します。',
    sources: [jr('150/154981')],
  },
  {
    name: '快速（土休日）', parts: chuo,
    stops: '東京 神田 御茶ノ水 四ツ谷 新宿 中野 荻窪 吉祥寺 三鷹 武蔵境 東小金井 武蔵小金井 国分寺 西国分寺 国立 立川 日野 豊田 八王子 西八王子 高尾',
    sources: [jr('150/154881')],
  },
  {
    name: '中央特快', parts: chuo,
    stops: '東京 神田 御茶ノ水 四ツ谷 新宿 中野 三鷹 国分寺 立川 日野 豊田 八王子 西八王子 高尾',
    sources: [jr('160/160031')],
  },
  {
    name: '青梅特快', parts: [['jr-jc', '東京', '立川'], ['ld992dcb9', '立川', '青梅']],
    stops: '東京 神田 御茶ノ水 四ツ谷 新宿 中野 三鷹 国分寺 立川 西立川 東中神 中神 昭島 拝島 牛浜 福生 羽村 小作 河辺 東青梅 青梅',
    note: '立川から青梅線の各駅に停車します。', sources: [jr('120/123511')],
  },
  {
    name: '通勤快速', oneWay: true, parts: chuo,
    stops: '東京 神田 御茶ノ水 四ツ谷 新宿 中野 荻窪 吉祥寺 三鷹 国分寺 立川 日野 豊田 八王子 西八王子 高尾',
    note: '平日下りの高尾行き。', sources: [jr('155/156641')],
  },
  {
    name: '通勤特快', oneWay: true, parts: [['jr-jc', '高尾', '東京']],
    stops: '高尾 八王子 立川 国分寺 新宿 四ツ谷 御茶ノ水 神田 東京',
    note: '平日朝の上り。', sources: [jr('120/123971')],
  },
  {
    name: '普通（上野東京ライン・宇都宮線）',
    parts: [['lfa0b4cb6', '宇都宮', '大宮'], ...south], stops: '*',
    note: '大宮から上野・東京を経て東海道線へ直通します。', sources: [jr('065/069831')],
  },
  {
    name: '普通（上野東京ライン・高崎線）',
    parts: [['l80754e80', '高崎', '大宮'], ...south], stops: '*',
    note: '大宮から上野・東京を経て東海道線へ直通します。', sources: [jr('040/040151')],
  },
  {
    name: '普通・総武線快速', parts: [['jr-jo', '久里浜', '東京'], ['jr-jo-rapid', '東京', '千葉']],
    stops: '*', note: '東京で横須賀線から総武線快速に直通します。', sources: [jr('110/114961')],
  },
  {
    name: '快速', parts: saikyo,
    stops: rinkai + ' 戸田公園 武蔵浦和 中浦和 南与野 与野本町 北与野 ' + kawagoe,
    note: 'りんかい線と川越線は各駅に停車します。', sources: [jr('025/028381')],
  },
  {
    name: '通勤快速', parts: saikyo, stops: rinkai + ' 武蔵浦和 ' + kawagoe,
    note: '平日の運転。りんかい線と川越線は各駅に停車します。', sources: [jr('055/059991')],
  },
  {
    name: '快速', parts: [['lb56f9230', '蘇我', '東京']],
    stops: '蘇我 千葉みなと 稲毛海岸 検見川浜 海浜幕張 南船橋 新浦安 舞浜 新木場 八丁堀 東京',
    sources: [jr('165/165621')],
  },
  {
    name: '快速', parts: [['jr-jk', '大宮', '大船']],
    stops: '大宮 さいたま新都心 与野 北浦和 浦和 南浦和 蕨 西川口 川口 赤羽 東十条 王子 上中里 田端 上野 秋葉原 神田 東京 浜松町 田町 高輪ゲートウェイ 品川 大井町 大森 蒲田 川崎 鶴見 新子安 東神奈川 横浜 桜木町 関内 石川町 山手 根岸 磯子 新杉田 洋光台 港南台 本郷台 大船',
    some: '御徒町', note: '御徒町は土休日の快速のみ停車します。',
    sources: [jr('100/103711'), jr('050/052761')],
  },
  {
    name: '快速（東西線直通）',
    parts: [['jr-tozai-direct', '三鷹', '中野'], ['lcd02c353', '中野', '西船橋'], ['l7e20c357', '西船橋', '東葉勝田台']],
    stops: '三鷹 吉祥寺 西荻窪 荻窪 阿佐ヶ谷 高円寺 ' + tozai + ' 浦安 西船橋 東海神 飯山満 北習志野 船橋日大前 八千代緑が丘 八千代中央 村上 東葉勝田台',
    note: 'JR中央線と東葉高速線は各駅に停車します。',
    sources: [metro('tozai'), jr('180/180171')],
  },
  {
    name: '通勤快速', parts: [['lcd02c353', '西船橋', '中野']],
    stops: '西船橋 浦安 葛西 西葛西 南砂町 ' + tozai.split(' ').reverse().join(' '),
    note: '中野方面。浦安から先は各駅に停車します。', sources: [metro('tozai')],
  },
  {
    name: '各駅停車', parts: [['lcd02c353', '中野', '西船橋']], stops: '*', sources: [metro('tozai')],
  },
  {
    name: '特急', parts: toyoko, stops: tyLimited, sources: [tokyu],
  },
  {
    name: '通勤特急', parts: toyoko,
    stops: '渋谷 中目黒 自由が丘 武蔵小杉 日吉 菊名 横浜 みなとみらい 馬車道 日本大通り 元町・中華街',
    sources: [tokyu],
  },
  {
    name: '急行', parts: toyoko,
    stops: '渋谷 中目黒 学芸大学 自由が丘 田園調布 多摩川 武蔵小杉 日吉 綱島 菊名 横浜 みなとみらい 馬車道 日本大通り 元町・中華街',
    sources: [tokyu],
  },
  {
    name: '各駅停車', parts: toyoko, stops: '*', sources: [tokyu],
  },
  {
    name: 'Fライナー',
    parts: [['l94ca2a68', '森林公園', '和光市'], ['l9cb0b99d', '和光市', '渋谷'], ...toyoko],
    stops: '森林公園 東松山 高坂 北坂戸 坂戸 若葉 鶴ヶ島 霞ヶ関 川越市 川越 朝霞台 和光市 小竹向原 池袋 新宿三丁目 明治神宮前 ' + tyLimited,
    note: '東上線は快速急行、副都心線は急行、東横線・みなとみらい線は特急です。',
    sources: [tojo, metro('fukutoshin'), tokyu],
  },
  {
    name: '通勤急行', parts: [['l9cb0b99d', '和光市', '渋谷']],
    stops: '和光市 地下鉄成増 地下鉄赤塚 平和台 氷川台 小竹向原 池袋 新宿三丁目 明治神宮前 渋谷',
    sources: [metro('fukutoshin')],
  },
  {
    name: 'S-TRAIN（土休日）', oneWay: true, exitOnly: '池袋 みなとみらい 元町・中華街',
    parts: [
      ['l45c70d57', '西武秩父', '吾野'], ['l7926e8da', '吾野', '練馬'],
      ['lbf00020f', '練馬', '小竹向原'], ['l9cb0b99d', '小竹向原', '渋谷'], ...toyoko,
    ],
    stops: '西武秩父 飯能 入間市 所沢 石神井公園 池袋 新宿三丁目 渋谷 自由が丘 横浜 みなとみらい 元町・中華街',
    note: '元町・中華街行きの例です。池袋・みなとみらい・元町・中華街は降車専用です。',
    sources: ['https://www.seiburailway.jp/railway/reservedtrain/s-train/', 'https://www.tokyu.co.jp/railway/ticket/s-train/', tokyu],
  },
  {
    name: '急行', parts: [['l4f6f1470', '大井町', '溝の口']],
    stops: '大井町 旗の台 大岡山 自由が丘 二子玉川 溝の口', sources: [tokyu],
  },
  {
    name: '急行', parts: [['l9bed9bc9', '目黒', '日吉']],
    stops: '目黒 武蔵小山 大岡山 田園調布 多摩川 武蔵小杉 日吉', sources: [tokyu],
  },
  {
    name: '快速', parts: tsukuba,
    stops: '秋葉原 新御徒町 浅草 南千住 北千住 八潮 南流山 流山おおたかの森 守谷 つくば', sources: [tx],
  },
  {
    name: '通勤快速', parts: tsukuba,
    stops: '秋葉原 新御徒町 浅草 南千住 北千住 六町 八潮 南流山 流山おおたかの森 柏の葉キャンパス 守谷 研究学園 つくば', sources: [tx],
  },
  {
    name: '区間快速', parts: tsukuba,
    stops: '秋葉原 新御徒町 浅草 南千住 北千住 八潮 三郷中央 南流山 流山おおたかの森 柏の葉キャンパス 守谷 みらい平 みどりの 万博記念公園 研究学園 つくば',
    some: '六町', note: '六町は平日上りの一部列車のみ停車します。', sources: [tx],
  },
  { name: '普通', parts: tsukuba, stops: '*', sources: [tx] },
  {
    name: 'スカイライナー', parts: ueno,
    stops: '京成上野 日暮里 空港第2ビル 成田空港', some: '青砥 新鎌ヶ谷',
    note: '全席指定。青砥・新鎌ヶ谷は一部列車のみ停車します。', sources: [keisei],
  },
  {
    name: 'アクセス特急', parts: ueno, stops: '京成上野 日暮里 ' + access, sources: [keisei],
  },
  {
    name: 'エアポート快特・アクセス特急',
    parts: [
      ['ld2bb6a67', '羽田空港第1・第2ターミナル', '京急蒲田'], ['l3f7defcb', '京急蒲田', '泉岳寺'],
      ['ladf81eea', '泉岳寺', '押上'], ['lfeb00b29', '押上', '青砥'], ['l3de85e1c', '青砥', '京成高砂'], airport,
    ],
    stops: '羽田空港第1・第2ターミナル 羽田空港第3ターミナル 品川 泉岳寺 三田 大門 新橋 日本橋 東日本橋 浅草 押上 ' + access,
    note: '京急・都営浅草線はエアポート快特、京成線はアクセス特急です。',
    sources: [keikyu, keisei, 'https://www.keisei.co.jp/keisei/faq/faq_list_top.htm'],
  },
  {
    name: '快速特急', parts: narita,
    stops: '京成上野 日暮里 青砥 京成高砂 京成八幡 京成船橋 京成津田沼 八千代台 勝田台 京成佐倉 京成成田 空港第2ビル 成田空港',
    sources: [keisei],
  },
  {
    name: '特急', parts: narita,
    stops: '京成上野 日暮里 青砥 京成高砂 京成八幡 京成船橋 京成津田沼 八千代台 勝田台 京成佐倉 大佐倉 京成酒々井 宗吾参道 公津の杜 京成成田 空港第2ビル 成田空港',
    sources: [keisei],
  },
  {
    name: '通勤特急', parts: [['l3de85e1c', '京成成田', '京成上野']],
    stops: '京成成田 公津の杜 宗吾参道 京成酒々井 大佐倉 京成佐倉 京成臼井 ユーカリが丘 志津 勝田台 八千代台 京成津田沼 京成船橋 京成八幡 京成高砂 青砥 日暮里 京成上野',
    sources: [keisei],
  },
  {
    name: '快速', parts: narita,
    stops: '京成上野 日暮里 千住大橋 青砥 京成高砂 京成小岩 京成八幡 東中山 京成船橋 船橋競馬場 京成津田沼 京成大久保 実籾 八千代台 京成大和田 勝田台 志津 ユーカリが丘 京成臼井 京成佐倉 大佐倉 京成酒々井 宗吾参道 公津の杜 京成成田 空港第2ビル 成田空港',
    sources: [keisei],
  },
  {
    name: '特急', parts: [['l194f63be', '印旛日本医大', '京成高砂']],
    stops: '印旛日本医大 印西牧の原 千葉ニュータウン中央 小室 白井 西白井 新鎌ヶ谷 東松戸 京成高砂',
    note: '北総線内の停車駅です。', sources: [keisei],
  },
  {
    name: '急行', parts: [['ld2bb6a67', '羽田空港第1・第2ターミナル', '京急蒲田'], ['l3f7defcb', '京急蒲田', '金沢八景'], ['ld4f6127f', '金沢八景', '逗子・葉山']],
    stops: '羽田空港第1・第2ターミナル 羽田空港第3ターミナル 天空橋 穴守稲荷 大鳥居 糀谷 京急蒲田 京急川崎 京急鶴見 神奈川新町 京急東神奈川 横浜 日ノ出町 井土ヶ谷 弘明寺 上大岡 杉田 能見台 金沢文庫 金沢八景 六浦 神武寺 逗子・葉山',
    sources: [keikyu, keisei],
  },
  {
    name: '急行（半蔵門線直通）', parts: denentoshi,
    stops: hanzomon + ' 三軒茶屋 二子玉川 溝の口 鷺沼 たまプラーザ あざみ野 青葉台 長津田 南町田グランベリーパーク 中央林間',
    note: '半蔵門線は各駅に停車し、渋谷から田園都市線の急行となります。',
    sources: [tokyu, metro('hanzomon')],
  },
  {
    name: '準急（半蔵門線直通）', parts: denentoshi,
    stops: hanzomon + ' 池尻大橋 三軒茶屋 駒沢大学 桜新町 用賀 二子玉川 溝の口 鷺沼 たまプラーザ あざみ野 青葉台 長津田 つくし野 すずかけ台 南町田グランベリーパーク つきみ野 中央林間',
    note: '半蔵門線は各駅に停車し、渋谷から田園都市線の準急となります。',
    sources: [tokyu, metro('hanzomon')],
  },
  {
    name: '各駅停車（半蔵門線直通）', parts: denentoshi, stops: '*',
    sources: [tokyu, metro('hanzomon')],
  },
  {
    name: 'THライナー（恵比寿行き）', oneWay: true,
    boardOnly: '久喜 東武動物公園 春日部 せんげん台 新越谷', exitOnly: '上野 秋葉原 茅場町 銀座',
    parts: [['l3285dbd7', '久喜', '北千住'], ['l8bd369d0', '北千住', '恵比寿']],
    stops: '久喜 東武動物公園 春日部 せんげん台 新越谷 上野 秋葉原 茅場町 銀座 霞ヶ関 虎ノ門ヒルズ 神谷町 六本木 広尾 恵比寿',
    note: '東武線は乗車専用、上野〜銀座は降車専用。霞ヶ関からは自由に乗降できます。',
    sources: [th, 'https://www.tobu.co.jp/railway/th/stop_station/'],
  },
  {
    name: 'THライナー（久喜行き）', oneWay: true,
    boardOnly: '霞ヶ関 銀座 茅場町 秋葉原 上野', exitOnly: '新越谷 せんげん台 春日部 東武動物公園 久喜',
    parts: [['l8bd369d0', '霞ヶ関', '北千住'], ['l3285dbd7', '北千住', '久喜']],
    stops: '霞ヶ関 銀座 茅場町 秋葉原 上野 新越谷 せんげん台 春日部 東武動物公園 久喜',
    note: '日比谷線は乗車専用、東武線は降車専用です。',
    sources: [th, 'https://www.tobu.co.jp/railway/th/stop_station/'],
  },
  {
    name: '各駅停車（南北線直通）',
    parts: [['l9bed9bc9', '日吉', '目黒'], ['lb6303e02', '目黒', '赤羽岩淵'], ['lc86b8620', '赤羽岩淵', '浦和美園']],
    stops: '*', note: '東急目黒線から東京メトロ南北線を経由し、埼玉高速鉄道に直通します。',
    sources: [tokyu, metro('namboku'), sotetsu],
  },
  {
    name: '各駅停車（三田線直通）',
    parts: [['l9bed9bc9', '日吉', '目黒'], ['l33d741b1', '目黒', '西高島平']],
    stops: '*', sources: [tokyu, sotetsu],
  },
  {
    name: '特急', parts: ebina, stops: '横浜 西谷 二俣川 大和 海老名', sources: [sotetsu],
  },
  {
    name: '快速', parts: ebina,
    stops: '横浜 星川 西谷 鶴ヶ峰 二俣川 希望ヶ丘 三ツ境 瀬谷 大和 相模大塚 さがみ野 かしわ台 海老名',
    sources: [sotetsu],
  },
  {
    name: '通勤特急', parts: [['l3a3bd79e', '湘南台', '二俣川'], ['l11c3027d', '二俣川', '横浜']],
    stops: '湘南台 いずみ野 二俣川 鶴ヶ峰 西谷 横浜', sources: [sotetsu],
  },
  {
    name: '快速（いずみ野線）', parts: shonandai,
    stops: '横浜 星川 西谷 鶴ヶ峰 二俣川 南万騎が原 緑園都市 弥生台 いずみ野 いずみ中央 ゆめが丘 湘南台',
    sources: [sotetsu],
  },
  {
    name: '急行', parts: [['lf32434ec', '渋谷', '吉祥寺']],
    stops: '渋谷 下北沢 明大前 永福町 久我山 吉祥寺', sources: [keio],
  },
  {
    name: '川越特急', parts: ogawamachi,
    stops: '池袋 朝霞台 川越 川越市 坂戸 東松山 森林公園 つきのわ 武蔵嵐山 小川町', sources: [tojo],
  },
  {
    name: '快速急行', parts: ogawamachi,
    stops: '池袋 和光市 朝霞台 川越 川越市 霞ヶ関 鶴ヶ島 若葉 坂戸 北坂戸 高坂 東松山 森林公園 つきのわ 武蔵嵐山 小川町',
    sources: [tojo],
  },
  {
    name: '急行', parts: ogawamachi,
    stops: '池袋 成増 和光市 朝霞 朝霞台 志木 ふじみ野 川越 川越市 霞ヶ関 鶴ヶ島 若葉 坂戸 北坂戸 高坂 東松山 森林公園 つきのわ 武蔵嵐山 小川町',
    sources: [tojo],
  },
]
