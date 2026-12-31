// Use a train number when a timetable only establishes one stopping pattern.
const tokaido = ['l6b423752', '東京', '新大阪']
const sanyo = ['l7861cc47', '新大阪', '博多']
const kyushu = ['ld8fac3db', '博多', '鹿児島中央']
const tokyo = ['leabde099', '東京', '大宮']
const takasaki = ['l6d760d1f', '大宮', '高崎']
const airport = [['ld323a781', '札幌', '白石'], ['lc1e1657c', '白石', '新千歳空港']]
const airportGuide = 'https://www.jrhokkaido.co.jp/airport/'
const central = [
  'https://faq.jr-central.co.jp/a46db8eb-bb92-41b8-9530-10360f0102ba',
  'https://travel.jr-central.co.jp/plan/tokushu/shinkansen/station/',
]
const main = '東京 品川 新横浜 名古屋 京都 新大阪'
const sample = 'この列車の停車例です。ほかの便では停車駅が異なる場合があります。'
const west = 'https://timetable.jr-odekake.net/train-timetable/'
const east = 'https://timetables.jreast.co.jp/2701/train/'
export const jrServices = [
  { name: 'のぞみ', parts: [tokaido], stops: main, sources: central },
  {
    name: 'ひかり', parts: [tokaido], stops: main,
    some: '小田原 熱海 三島 静岡 浜松 豊橋 岐阜羽島 米原',
    note: '一部停車の駅は、列車ごとに組み合わせが異なります。', sources: central,
  },
  { name: 'こだま', parts: [tokaido], stops: '*', sources: central },
  {
    name: 'のぞみ9号', parts: [tokaido, sanyo],
    stops: main + ' 新神戸 岡山 広島 新山口 小倉 博多',
    note: sample, sources: [west + '69741?date=20261026'],
  },
  {
    name: 'みずほ601号', parts: [sanyo, kyushu],
    stops: '新大阪 新神戸 姫路 岡山 広島 小倉 博多 熊本 鹿児島中央',
    note: sample, sources: [west + '90771?date=20260920'],
  },
  {
    name: 'さくら750号',
    parts: [['ld8fac3db', '鹿児島中央', '博多'], ['l7861cc47', '博多', '新大阪']],
    stops: '鹿児島中央 川内 出水 新水俣 新八代 熊本 新玉名 久留米 新鳥栖 博多 小倉 徳山 広島 福山 岡山 新神戸 新大阪',
    note: sample, sources: [west + '317171?date=20261016'],
  },
  {
    name: 'かもめ1号', parts: [['lb8708bd8', '武雄温泉', '長崎']], stops: '*',
    note: '2025年3月改正時の停車例です。',
    sources: ['https://www.jrkyushu.co.jp/train/diagram/img/table1.pdf'],
  },
  {
    name: 'はやぶさ17号',
    parts: [['leabde099','東京','新青森'], ['l4e8e0dec','新青森','新函館北斗']],
    stops: '東京 上野 大宮 仙台 一ノ関 盛岡 八戸 新青森 奥津軽いまべつ 木古内 新函館北斗',
    note: sample, sources: [east + '110/110623.html'],
  },
  {
    name: 'かがやき501号',
    parts: [tokyo, takasaki, ['l771bbe87','高崎','上越妙高'], ['l91ffa7c4','上越妙高','敦賀']],
    stops: '東京 上野 大宮 長野 富山 金沢 小松 福井 越前たけふ 敦賀',
    note: sample, sources: [east + '095/098091.html'],
  },
  {
    name: 'あさま639号',
    parts: [tokyo, takasaki, ['l771bbe87','高崎','長野']],
    stops: '東京 上野 大宮 高崎 軽井沢 佐久平 上田 長野',
    note: sample, sources: [east + '035/039181.html'],
  },
  {
    name: 'とき311号', parts: [tokyo, ['l6d760d1f','大宮','新潟']],
    stops: '東京 大宮 新潟', note: sample, sources: [east + '035/038131.html'],
  },
  {
    name: '新快速',
    parts: [['jr-biwako','米原','京都'], ['jr-kyoto','京都','大阪'], ['jr-kobe','大阪','姫路']],
    stops: '米原 彦根 能登川 近江八幡 野洲 守山 草津 南草津 石山 大津 山科 京都 高槻 新大阪 大阪 尼崎 芦屋 三ノ宮 神戸 明石 西明石 加古川 姫路',
    note: '琵琶湖線経由で姫路へ向かう列車の例です。',
    sources: [west + '147181?date=20260924', west + '172851?date=20261230'],
  },
  {
    name: '快速',
    parts: [['jr-kobe','姫路','大阪'], ['jr-kyoto','大阪','京都'], ['jr-biwako','京都','米原']],
    stops: '姫路 東姫路 御着 ひめじ別所 曽根 宝殿 加古川 東加古川 土山 魚住 大久保 西明石 明石 舞子 垂水 須磨 兵庫 神戸 元町 三ノ宮 六甲道 住吉 芦屋 西宮 尼崎 大阪 新大阪 茨木 高槻 島本 山崎 長岡京 向日町 桂川 西大路 京都 山科 大津 膳所 石山 瀬田 南草津 草津 栗東 守山 野洲 篠原 近江八幡 安土 能登川 稲枝 河瀬 南彦根 彦根 米原',
    note: '高槻から各駅に停車する米原方面の例です。',
    sources: [west + '102281?date=20260702', west + '68421?date=20260102'],
  },
  {
    name: '特別快速エアポート', parts: airport,
    stops: '札幌 新札幌 南千歳 新千歳空港', sources: [airportGuide],
  },
  {
    name: '快速エアポート', parts: airport,
    stops: '札幌 新札幌 北広島 恵庭 千歳 南千歳 新千歳空港', some: '白石', sources: [airportGuide],
  },
]
