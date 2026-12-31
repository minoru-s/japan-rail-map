// Passenger service patterns checked with operator stop diagrams and train timetables.
// A join is a boundary of map lines, not necessarily a station where the train stops.
// Each source describes the pattern concerned, not all departures on the route.
const kintetsu = 'https://www.kintetsu.co.jp/railway/rosen/stop.pdf'
const ktTrain = 'https://eki.kintetsu.co.jp/norikae/T7?'
const shimakaze = 'https://www.kintetsu.co.jp/senden/shimakaze/index.html'
const hanshin = 'https://www.hanshin.co.jp/station/pdf/stopstation.pdf'
const hkKyoto = 'https://www.hankyu.co.jp/station/pdf/map_railway_kyoto.pdf'
const hkKobe = 'https://www.hankyu.co.jp/station/pdf/map_railway_kobe.pdf'
const hkTakarazuka = 'https://www.hankyu.co.jp/station/pdf/map_railway_takarazuka.pdf'
const keihan = 'https://www.keihan.co.jp/traffic/station/pdf/rosenzu.pdf'
const nankai = 'https://www.nankai.co.jp/sites/default/files/imce/pdf/lib/traffic/railmap/pdf/routemap_nankailine_260401.pdf'
const meitetsu = 'https://www.meitetsu.co.jp/train/timetable/__icsFiles/afieldfile/2026/02/25/20260314_'

// The first source is the operator stop chart or a representative train timetable.
function pattern(sources, name, parts, stops, note = '', some) {
  return { name, parts, stops, note, some, sources: Array.isArray(sources) ? sources : [sources] }
}
const namba = ['lb456f660', '大阪難波', '大阪上本町']
const nara = ['l2c6e30d7', '大阪上本町', '近鉄奈良']
const hanshinNamba = ['l9b5590d8', '尼崎', '大阪難波']
const amagasakiNara = [hanshinNamba, namba, nara]
const nagoya = ['lb526f646', '近鉄名古屋', '伊勢中川']
const osaka = ['l7833e499', '大阪上本町', '伊勢中川']
const toToba = [['l883849a8', '伊勢中川', '宇治山田'], ['lc6a3ea64', '宇治山田', '鳥羽']]
const toKashikojima = [...toToba, ['l1f7213fc', '鳥羽', '賢島']]
const iseExpress = '伊勢中川 松阪 伊勢市 宇治山田 五十鈴川 朝熊 池の浦 鳥羽'
const kyoto = ['lde804e8c', '京都', '大和西大寺']
const kyotoExpress = '京都 東寺 竹田 近鉄丹波橋 桃山御陵前 大久保 新田辺 新祝園 高の原 大和西大寺'
const toYagi = ['ld11db5ee', '大和西大寺', '大和八木']
const kashihara = ['ld11db5ee', '大和八木', '橿原神宮前']
const southOsaka = ['ld6a14f63', '大阪阿部野橋', '橿原神宮前']
const yoshino = ['l2bd6c3e5', '橿原神宮前', '吉野']
const nagano = [['ld6a14f63', '大阪阿部野橋', '古市'], ['l7d5ee09a', '古市', '河内長野']]
const toNagano = '古市 喜志 富田林 富田林西口 川西 滝谷不動 汐ノ宮 河内長野'

const kintetsuServices = [
  pattern(
    [kintetsu, ktTrain + 'dw=0&sf=3853&time=0800&tx=1-4091'],
    '急行',
    [nagoya, ...toToba],
    '近鉄名古屋 近鉄蟹江 近鉄弥富 桑名 近鉄富田 近鉄四日市 塩浜 伊勢若松 白子 江戸橋 津 津新町 南が丘 久居 桃園 ' + iseExpress,
    '宮町は一部停車。松阪・五十鈴川などで折り返す列車もあります。',
    '宮町',
  ),
  pattern(kintetsu, '準急', [['lb526f646', '近鉄名古屋', '近鉄四日市']],
    '近鉄名古屋 近鉄蟹江 富吉 佐古木 近鉄弥富 近鉄長島 桑名 益生 伊勢朝日 川越富洲原 近鉄富田 霞ヶ浦 阿倉川 川原町 近鉄四日市'),
  pattern(kintetsu, '普通', [nagoya], '*'),
  pattern(
    'https://www.kintetsu.co.jp/senden/hinotori/imgs/pdf/leaflet.pdf',
    '特急ひのとり',
    [namba, osaka, ['lb526f646', '伊勢中川', '近鉄名古屋']],
    '大阪難波 大阪上本町 鶴橋 津 近鉄名古屋',
    '名阪特急は伊勢中川の短絡線を通ります。地図上では駅付近の経路を簡略化しています。',
    '大和八木 白子 近鉄四日市 桑名',
  ),
  pattern(ktTrain + 'dw=1&sf=4104&tx=1-8996', '特急伊勢志摩ライナー', [nagoya, ...toKashikojima],
    '近鉄名古屋 桑名 近鉄四日市 白子 津 伊勢中川 松阪 伊勢市 宇治山田 五十鈴川 鳥羽 志摩磯部 鵜方 賢島',
    '名古屋発の代表例。列車によって停車駅が異なります。'),
  pattern(shimakaze, '観光特急しまかぜ', [nagoya, ...toKashikojima],
    '近鉄名古屋 近鉄四日市 伊勢市 宇治山田 鳥羽 鵜方 賢島', '名古屋発着。運転日をご確認ください。'),
  pattern(shimakaze, '観光特急しまかぜ', [namba, osaka, ...toKashikojima],
    '大阪難波 大阪上本町 鶴橋 大和八木 伊勢市 宇治山田 鳥羽 鵜方 賢島', '大阪発着。運転日をご確認ください。'),
  pattern(shimakaze, '観光特急しまかぜ', [kyoto, toYagi,
    ['l7833e499', '大和八木', '伊勢中川'], ...toKashikojima],
    '京都 近鉄丹波橋 大和西大寺 大和八木 伊勢市 宇治山田 鳥羽 鵜方 賢島', '京都発着。運転日をご確認ください。'),
  pattern([kintetsu, ktTrain + 'dw=1&sf=4937&time=1830&tx=1-6297'], '快速急行', [osaka, ...toToba],
    '大阪上本町 鶴橋 五位堂 大和高田 大和八木 桜井 榛原 室生口大野 赤目口 名張 桔梗が丘 美旗 伊賀神戸 青山町 榊原温泉口 ' + iseExpress),
  pattern([kintetsu, ktTrain + 'dw=1&sf=4404&time=0610&tx=1-10208'], '急行', [osaka, ...toToba],
    '大阪上本町 鶴橋 布施 河内国分 五位堂 大和高田 大和八木 桜井 大和朝倉 長谷寺 榛原 室生口大野 三本松 赤目口 名張 桔梗が丘 美旗 伊賀神戸 青山町 伊賀上津 西青山 東青山 榊原温泉口 ' + iseExpress),
  pattern(kintetsu, '区間急行', [['l7833e499', '大阪上本町', '青山町']],
    '大阪上本町 鶴橋 布施 近鉄八尾 河内山本 高安 河内国分 五位堂 大和高田 大和八木 桜井 大和朝倉 長谷寺 榛原 室生口大野 三本松 赤目口 名張 桔梗が丘 美旗 伊賀神戸 青山町'),
  pattern(kintetsu, '準急', [['l7833e499', '大阪上本町', '名張']],
    '大阪上本町 鶴橋 布施 近鉄八尾 河内山本 高安 河内国分 大阪教育大前 関屋 二上 近鉄下田 五位堂 築山 大和高田 松塚 真菅 大和八木 耳成 大福 桜井 大和朝倉 長谷寺 榛原 室生口大野 三本松 赤目口 名張'),
  pattern(kintetsu, '区間準急', [['l7833e499', '大阪上本町', '名張']],
    '大阪上本町 鶴橋 布施 近鉄八尾 河内山本 高安 恩智 法善寺 堅下 安堂 河内国分 大阪教育大前 関屋 二上 近鉄下田 五位堂 築山 大和高田 松塚 真菅 大和八木 耳成 大福 桜井 大和朝倉 長谷寺 榛原 室生口大野 三本松 赤目口 名張'),
  pattern(kintetsu, '普通', [osaka], '*', '大阪線の停車駅。列車ごとに運転区間が異なります。'),
  pattern(
    [hanshin, kintetsu],
    '快速急行',
    [['lb57ddd6b', '神戸三宮', '尼崎'], ...amagasakiNara],
    '神戸三宮 魚崎 西宮 甲子園 尼崎 西九条 九条 ドーム前 桜川 大阪難波 近鉄日本橋 大阪上本町 鶴橋 生駒 学園前 大和西大寺 新大宮 近鉄奈良',
    '土休日は芦屋を通過し、今津・武庫川に停車。平日は時間帯により変わります。',
    '芦屋 今津 武庫川',
  ),
  pattern(kintetsu, '急行', [namba, nara],
    '大阪難波 近鉄日本橋 大阪上本町 鶴橋 布施 石切 生駒 学園前 大和西大寺 新大宮 近鉄奈良'),
  pattern([kintetsu, hanshin], '準急', amagasakiNara,
    '尼崎 大物 出来島 福 伝法 千鳥橋 西九条 九条 ドーム前 桜川 大阪難波 近鉄日本橋 大阪上本町 鶴橋 布施 河内小阪 東花園 石切 生駒 東生駒 富雄 学園前 菖蒲池 大和西大寺 新大宮 近鉄奈良',
    '阪神なんば線内は各駅に停車します。'),
  pattern([kintetsu, hanshin], '区間準急', amagasakiNara,
    '尼崎 大物 出来島 福 伝法 千鳥橋 西九条 九条 ドーム前 桜川 大阪難波 近鉄日本橋 大阪上本町 鶴橋 布施 河内小阪 東花園 瓢箪山 枚岡 額田 石切 生駒 東生駒 富雄 学園前 菖蒲池 大和西大寺 新大宮 近鉄奈良',
    '阪神なんば線内は各駅に停車します。'),
  pattern([kintetsu, hanshin], '普通', amagasakiNara, '*'),
  pattern(kintetsu, '急行', [kyoto, toYagi, kashihara],
    kyotoExpress + ' 近鉄郡山 平端 田原本 大和八木 八木西口 畝傍御陵前 橿原神宮前',
    '近鉄京都線・橿原線の停車駅。一部停車は時間帯・行先によって異なります。', '興戸 三山木 近鉄宮津 西ノ京'),
  pattern(kintetsu, '準急', [['lde804e8c', '京都', '新田辺']],
    '京都 東寺 竹田 近鉄丹波橋 桃山御陵前 向島 小倉 伊勢田 大久保 久津川 寺田 富野荘 新田辺'),
  pattern([ktTrain + 'dw=0&sf=5212&tx=1-298', kintetsu], '急行',
    [['l2c6e30d7', '近鉄奈良', '大和西大寺'], ['lde804e8c', '大和西大寺', '竹田'], ['lbbc64491', '竹田', '国際会館']],
    '近鉄奈良 新大宮 大和西大寺 高の原 新祝園 新田辺 大久保 桃山御陵前 近鉄丹波橋 竹田 くいな橋 十条 九条 京都 五条 四条 烏丸御池 丸太町 今出川 鞍馬口 北大路 北山 松ヶ崎 国際会館',
    '国際会館行きの代表例。京都市営地下鉄烏丸線内は各駅に停車します。'),
  pattern(kintetsu, '普通', [['l015c22ab', '夢洲', '長田'], ['lc12161a3', '長田', '学研奈良登美ヶ丘']], '*'),
  pattern(kintetsu, '急行', [southOsaka, yoshino],
    '大阪阿部野橋 古市 尺土 高田市 橿原神宮前 岡寺 飛鳥 壺阪山 市尾 葛 吉野口 薬水 福神 大阿太 下市口 越部 六田 大和上市 吉野神宮 吉野'),
  pattern(kintetsu, '区間急行', [southOsaka], '大阪阿部野橋 古市 尺土 高田市 浮孔 坊城 橿原神宮西口 橿原神宮前'),
  pattern(kintetsu, '急行', nagano, '大阪阿部野橋 ' + toNagano),
  pattern(kintetsu, '準急', nagano, '大阪阿部野橋 河内松原 藤井寺 土師ノ里 道明寺 ' + toNagano),
]

const hankyuKyoto = [['lea2e37fa', '大阪梅田', '京都河原町']]
const hankyuKobe = [['lf89cef35', '大阪梅田', '神戸三宮'], ['l05847a32', '神戸三宮', '新開地']]
const hankyuTakarazuka = [['lfa969916', '大阪梅田', '宝塚']]
const sakaisuji = ['l339d1ad8', '天下茶屋', '天神橋筋六丁目']
const semiKyoto = '淡路 上新庄 南茨木 茨木市 高槻市 上牧 水無瀬 大山崎 西山天王山 長岡天神 西向日 東向日 洛西口 桂 西京極 西院 大宮 烏丸 京都河原町'
const hankyuServices = [
  pattern(hkKyoto, '快速特急 京とれいん雅洛', hankyuKyoto, '大阪梅田 十三 淡路 桂 烏丸 京都河原町', '運転日をご確認ください。'),
  pattern(hkKyoto, '特急', hankyuKyoto, '大阪梅田 十三 淡路 茨木市 高槻市 長岡天神 桂 烏丸 京都河原町'),
  pattern(hkKyoto, '通勤特急', hankyuKyoto, '大阪梅田 十三 茨木市 高槻市 長岡天神 桂 西院 大宮 烏丸 京都河原町'),
  pattern(hkKyoto, '準特急', hankyuKyoto, '大阪梅田 十三 淡路 茨木市 高槻市 長岡天神 桂 西院 大宮 烏丸 京都河原町'),
  pattern(hkKyoto, '急行', hankyuKyoto, '大阪梅田 十三 南方 淡路 上新庄 南茨木 茨木市 高槻市 長岡天神 桂 西京極 西院 大宮 烏丸 京都河原町'),
  pattern(hkKyoto, '準急', hankyuKyoto, '大阪梅田 十三 南方 ' + semiKyoto),
  pattern(hkKyoto, '普通', hankyuKyoto, '*', '中津には京都線のホームがありません。'),
  pattern(hkKyoto, '準急', [sakaisuji, ['lf6bf09ac', '天神橋筋六丁目', '淡路'], ['lea2e37fa', '淡路', '京都河原町']],
    '天下茶屋 動物園前 恵美須町 日本橋 長堀橋 堺筋本町 北浜 南森町 扇町 天神橋筋六丁目 ' + semiKyoto,
    '堺筋線内は各駅に停車し、阪急千里線の柴島を通過します。'),
  pattern(hkKyoto, '普通', [sakaisuji, ['lf6bf09ac', '天神橋筋六丁目', '北千里']], '*'),
  pattern(hkKobe, '特急', hankyuKobe, '大阪梅田 十三 西宮北口 夙川 岡本 神戸三宮 花隈 高速神戸 新開地'),
  pattern(hkKobe, '通勤特急', hankyuKobe, '大阪梅田 十三 塚口 西宮北口 夙川 岡本 神戸三宮 花隈 高速神戸 新開地'),
  pattern(hkKobe, '準特急', hankyuKobe, '大阪梅田 十三 塚口 西宮北口 夙川 岡本 六甲 神戸三宮 花隈 高速神戸 新開地'),
  pattern(hkKobe, '快速', hankyuKobe, '大阪梅田 十三 武庫之荘 西宮北口 夙川 芦屋川 岡本 御影 六甲 王子公園 春日野道 神戸三宮 花隈 高速神戸 新開地'),
  pattern(hkKobe, '急行', hankyuKobe, '大阪梅田 十三 塚口 西宮北口 夙川 芦屋川 岡本 御影 六甲 王子公園 春日野道 神戸三宮 花隈 高速神戸 新開地'),
  pattern(hkKobe, '普通', hankyuKobe, '*'),
  pattern(hkTakarazuka, '特急日生エクスプレス', [
    ['lfa969916', '大阪梅田', '川西能勢口'], ['l46962007', '川西能勢口', '山下'], ['lac7319fc', '山下', '日生中央']
  ], '大阪梅田 十三 石橋阪大前 池田 川西能勢口 平野 畦野 山下 日生中央'),
  pattern(hkTakarazuka, '通勤特急', [['lfa969916', '川西能勢口', '大阪梅田']],
    '川西能勢口 池田 石橋阪大前 豊中 十三 大阪梅田', '大阪梅田方面のみ。'),
  pattern(hkTakarazuka, '急行', hankyuTakarazuka, '大阪梅田 十三 豊中 蛍池 石橋阪大前 池田 川西能勢口 雲雀丘花屋敷 山本 中山観音 売布神社 清荒神 宝塚'),
  pattern(hkTakarazuka, '通勤急行', hankyuTakarazuka, '大阪梅田 十三 曽根 岡町 豊中 蛍池 石橋阪大前 池田 川西能勢口 雲雀丘花屋敷 山本 中山観音 売布神社 清荒神 宝塚', '宝塚方面のみ。'),
  pattern(hkTakarazuka, '準急', [['lfa969916', '宝塚', '大阪梅田']],
    '宝塚 清荒神 売布神社 中山観音 山本 雲雀丘花屋敷 川西能勢口 池田 石橋阪大前 蛍池 豊中 岡町 曽根 十三 中津 大阪梅田', '大阪梅田方面のみ。'),
  pattern(hkTakarazuka, '普通', hankyuTakarazuka, '*'),
]

const meitetsuMain = meitetsu + 'NH_W2_1.pdf'
const meitetsuAirport = meitetsu + 'TA_H1.pdf'
const meitetsuInuyama = meitetsu + 'IY_W1.pdf'
const meitetsuSeto = meitetsu + 'ST_W2.pdf'
const toAirport = [['lc1ebe155', '名鉄名古屋', '神宮前'], ['la333f1a2', '神宮前', '常滑'], ['lfd1f0cfa', '常滑', '中部国際空港']]
const toUnuma = [['lc1ebe155', '神宮前', '名鉄名古屋'], ['lb5aaf0c8', '名鉄名古屋', '新鵜沼']]
const toSakae = [['l73c70bd3', '尾張瀬戸', '栄町']]
const meitetsuServices = [
  pattern(meitetsuMain, '快速特急', [['lc1ebe155', '名鉄岐阜', '豊橋']],
    '名鉄岐阜 笠松 新木曽川 名鉄一宮 国府宮 名鉄名古屋 金山 神宮前 知立 東岡崎 豊橋',
    '平日昼間の豊橋行きの例。特別停車する列車があります。'),
  pattern(meitetsuMain, '急行', [['lc1ebe155', '名鉄一宮', '豊橋']],
    '名鉄一宮 国府宮 新清洲 須ヶ口 栄生 名鉄名古屋 金山 神宮前 堀田 鳴海 前後 知立 新安城 東岡崎 美合 本宿 国府 伊奈 豊橋',
    '平日昼間の豊橋行きの例。特別停車する列車があります。'),
  pattern(meitetsuAirport, 'ミュースカイ', toAirport,
    '名鉄名古屋 金山 神宮前 中部国際空港', '土休日昼間の空港行きの例。列車によって始発駅・停車駅が異なります。'),
  pattern([meitetsuMain, meitetsuAirport], '特急',
    [['lc1ebe155', '名鉄岐阜', '神宮前'], ...toAirport.slice(1)],
    '名鉄岐阜 笠松 新木曽川 名鉄一宮 国府宮 名鉄名古屋 金山 神宮前 太田川 尾張横須賀 朝倉 新舞子 常滑 中部国際空港',
    '中部国際空港行きの代表例。特別停車する列車があります。'),
  pattern(meitetsuAirport, '準急', toAirport,
    '名鉄名古屋 金山 神宮前 大江 大同町 聚楽園 太田川 尾張横須賀 朝倉 古見 新舞子 大野町 常滑 りんくう常滑 中部国際空港',
    '土休日昼間の中部国際空港行きの例。名鉄名古屋からの区間を表示します。'),
  pattern(meitetsuInuyama, '快速特急', toUnuma,
    '神宮前 金山 名鉄名古屋 岩倉 江南 柏森 犬山 犬山遊園 新鵜沼', '平日昼間の新鵜沼行きの例。神宮前からの区間を表示します。'),
  pattern(meitetsuInuyama, '準急', toUnuma,
    '神宮前 金山 名鉄名古屋 栄生 上小田井 西春 岩倉 石仏 布袋 江南 柏森 扶桑 木津用水 犬山口 犬山 犬山遊園 新鵜沼',
    '平日昼間の新鵜沼行きの例。神宮前からの区間を表示します。'),
  pattern(meitetsuSeto, '急行', toSakae, '尾張瀬戸 瀬戸市役所前 新瀬戸 水野 三郷 尾張旭 大森・金城学院前 喜多山 小幡 大曽根 東大手 栄町'),
  pattern(meitetsuSeto, '準急', toSakae, '尾張瀬戸 瀬戸市役所前 新瀬戸 水野 三郷 尾張旭 旭前 印場 大森・金城学院前 喜多山 小幡 大曽根 東大手 栄町'),
  pattern(meitetsuSeto, '普通', toSakae, '*'),
  pattern([meitetsu + 'TT_H1.pdf', meitetsuInuyama], '普通',
    [['lb5aaf0c8', '犬山', '上小田井'], ['lbefa8a6e', '上小田井', '赤池'], ['le28c1a8e', '赤池', '豊田市']],
    '*', '名鉄犬山線と豊田線を地下鉄鶴舞線経由で結ぶ列車。岩倉・上小田井・赤池などで折り返す列車もあります。'),
  pattern('https://kotsu.city.nagoya.jp/rp/subway/timetable_dtl.html?code=K02&direction=1', '普通',
    [['l9b6f7598', '平安通', '上飯田'], ['ld8efeef5', '上飯田', '犬山']], '*', '小牧止まりの列車もあります。'),
]

const demachi = ['l2b035f64', '三条', '出町柳']
const keihanMain = [['l9cf9c73a', '淀屋橋', '三条'], demachi]
const toKyobashi = '淀屋橋 北浜 天満橋 京橋 '
const toDemachi = '七条 祇園四条 三条 出町柳'
const keihanServices = [
  pattern(keihan, '快速特急 洛楽', keihanMain, toKyobashi + toDemachi),
  pattern(keihan, '特急', keihanMain, toKyobashi + '枚方市 樟葉 中書島 丹波橋 ' + toDemachi),
  pattern(keihan, '快速急行', keihanMain, toKyobashi + '守口市 寝屋川市 香里園 枚方市 樟葉 中書島 丹波橋 ' + toDemachi),
  pattern(keihan, '急行', keihanMain, toKyobashi + '守口市 寝屋川市 香里園 枚方公園 枚方市 樟葉 石清水八幡宮 中書島 丹波橋 伏見稲荷 七条 清水五条 祇園四条 三条 神宮丸太町 出町柳',
    '淀には同駅始発・終着の急行が停車します。'),
  pattern(keihan, '準急', keihanMain, toKyobashi + '守口市 萱島 寝屋川市 香里園 光善寺 枚方公園 枚方市 御殿山 牧野 樟葉 橋本 石清水八幡宮 淀 中書島 伏見桃山 丹波橋 墨染 藤森 龍谷大前深草 伏見稲荷 鳥羽街道 東福寺 七条 清水五条 祇園四条 三条 神宮丸太町 出町柳'),
  pattern(keihan, '区間急行', [['l9cf9c73a', '淀屋橋', '樟葉']], toKyobashi + '守口市 西三荘 門真市 古川橋 大和田 萱島 寝屋川市 香里園 光善寺 枚方公園 枚方市 御殿山 牧野 樟葉'),
  pattern(keihan, '普通', keihanMain, '*'),
  pattern(keihan, '普通', [['l282303af', 'びわ湖浜大津', '御陵'], ['l4fb50635', '御陵', '太秦天神川']], '*'),
]

const koya = 'https://www.nankai.co.jp/sites/default/files/imce/pdf/lib/traffic/railmap/pdf/routemap_koyaline_260330.pdf'
const toKansai = [['l16227e20', '難波', '泉佐野'], ['l429a1854', '泉佐野', '関西空港']]
const toWakayama = [['l16227e20', '難波', '和歌山市']]
const toKoya = [['l5af6b9d7', '難波', '極楽橋']]
const semboku = [['l5af6b9d7', '難波', '中百舌鳥'], ['lc6bb229d', '中百舌鳥', '和泉中央']]
const nankaiServices = [
  pattern(nankai, '特急ラピートα', toKansai, '難波 新今宮 天下茶屋 泉佐野 りんくうタウン 関西空港'),
  pattern(nankai, '特急ラピートβ', toKansai, '難波 新今宮 天下茶屋 堺 岸和田 泉佐野 りんくうタウン 関西空港'),
  pattern(nankai, '空港急行', toKansai, '難波 新今宮 天下茶屋 堺 羽衣 泉大津 春木 岸和田 貝塚 泉佐野 りんくうタウン 関西空港'),
  pattern(nankai, '特急サザン', toWakayama, '難波 新今宮 天下茶屋 堺 岸和田 泉佐野 尾崎 みさき公園 和歌山大学前 和歌山市', '一部は和歌山港まで運転します。'),
  pattern(nankai, '急行', toWakayama, '難波 新今宮 天下茶屋 堺 羽衣 泉大津 岸和田 貝塚 泉佐野 尾崎 みさき公園 和歌山大学前 和歌山市', '春木に停車する列車があります。', '春木'),
  pattern(nankai, '普通', toWakayama, '*', '今宮戎・萩ノ茶屋は高野線の各停をご利用ください。'),
  pattern(koya, '特急こうや', toKoya, '難波 新今宮 天下茶屋 堺東 金剛 河内長野 林間田園都市 橋本 極楽橋', '高野山へは極楽橋でケーブルカーに乗り換えます。'),
  pattern(koya, '特急りんかん', [['l5af6b9d7', '難波', '橋本']], '難波 新今宮 天下茶屋 堺東 金剛 河内長野 林間田園都市 橋本'),
  pattern(koya, '特急泉北ライナー', semboku, '難波 新今宮 天下茶屋 泉ケ丘 栂・美木多 光明池 和泉中央'),
  pattern(koya, '区急', semboku, '難波 新今宮 天下茶屋 堺東 深井 泉ケ丘 栂・美木多 光明池 和泉中央'),
  pattern(koya, '準急', semboku, '難波 新今宮 天下茶屋 堺東 三国ヶ丘 百舌鳥八幡 中百舌鳥 深井 泉ケ丘 栂・美木多 光明池 和泉中央'),
  pattern(koya, '快急', toKoya, '難波 新今宮 天下茶屋 堺東 北野田 金剛 河内長野 三日市町 美加の台 林間田園都市 御幸辻 橋本 紀伊清水 学文路 九度山 高野下 下古沢 上古沢 紀伊細川 紀伊神谷 極楽橋'),
  pattern(koya, '急行', toKoya, '難波 新今宮 天下茶屋 堺東 北野田 金剛 河内長野 三日市町 美加の台 千早口 天見 紀見峠 林間田園都市 御幸辻 橋本 紀伊清水 学文路 九度山 高野下 下古沢 上古沢 紀伊細川 紀伊神谷 極楽橋'),
  pattern(koya, '各停', toKoya, '*', '高野線の停車駅。列車ごとに運転区間が異なります。'),
]

export const westServices = [
  ...kintetsuServices,
  pattern('https://www.kintetsu.co.jp/senden/blue_symphony/', '観光特急 青の交響曲', [southOsaka, yoshino],
    '大阪阿部野橋 尺土 高田市 橿原神宮前 飛鳥 壺阪山 吉野口 福神 下市口 六田 大和上市 吉野神宮 吉野', '運転日をご確認ください。'),
  ...hankyuServices,
  ...meitetsuServices,
  ...keihanServices,
  ...nankaiServices,
  pattern('https://kensaku.osakametro.co.jp/timetable/subway/dia/station/29810/1019/1', '普通',
    [['l2d343bb5', '箕面萱野', '江坂'], ['lc9f66b6c', '江坂', '中百舌鳥']], '*', '天王寺止まりの列車もあります。'),
]
