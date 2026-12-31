// UI names only. Keep the atlas operator, line name, IDs and ride keys intact.
// The first entry is displayed. The others are additional search spellings.
const brands = {
  札幌市: ['札幌市営地下鉄', '札幌市地下鉄'],
  一般社団法人札幌市交通事業振興公社: ['札幌市電'],
  札幌市交通事業振興公社: ['札幌市電'],
  一般財団法人青函トンネル記念館: ['青函トンネル記念館'],
  函館市: ['函館市電'],
  アイジーアールいわて銀河鉄道: ['IGRいわて銀河鉄道', 'IGR'],
  仙台市: ['仙台市地下鉄', '仙台市営地下鉄'],
  宇都宮ライトレール: ['ライトライン', '宇都宮LRT'],
  首都圏新都市鉄道: ['つくばエクスプレス', 'TX'],
  埼玉新都市交通: ['ニューシャトル'],
  東京臨海高速鉄道: ['りんかい線'],
  千葉都市モノレール: ['千葉モノレール'],
  銚子電気鉄道: ['銚子電鉄'],
  多摩都市モノレール: ['多摩モノレール'],
  舞浜リゾートライン: ['ディズニーリゾートライン'],
  横浜市: ['横浜市営地下鉄'],
  横浜高速鉄道: ['みなとみらい線'],
  江ノ島電鉄: ['江ノ電'],
  京浜急行電鉄: ['京急'],
  相模鉄道: ['相鉄'],
  京成電鉄: ['京成'],
  京王電鉄: ['京王'],
  小田急電鉄: ['小田急'],
  西武鉄道: ['西武'],
  東急電鉄: ['東急'],
  富士山麓電気鉄道: ['富士急行線', '富士急'],
  名古屋市: ['名古屋市営地下鉄'],
  名古屋臨海高速鉄道: ['あおなみ線'],
  名古屋ガイドウェイバス: ['ゆとりーとライン'],
  愛知高速交通: ['リニモ'],
  'WILLER　TRAINS': ['京都丹後鉄道', '丹鉄'],
  京都市: ['京都市営地下鉄'],
  大阪市高速電気軌道: ['Osaka Metro', '大阪メトロ'],
  北大阪急行電鉄: ['北大阪急行', '北急'],
  京阪電気鉄道: ['京阪'],
  阪急電鉄: ['阪急'],
  阪神電気鉄道: ['阪神'],
  南海電気鉄道: ['南海'],
  神戸市: ['神戸市営地下鉄'],
  こうべ未来都市機構: ['摩耶ケーブル'],
  神戸六甲鉄道: ['六甲ケーブル'],
  山陽電気鉄道: ['山陽電車'],
  岡山電気軌道: ['岡電', '岡山電軌'],
  広島電鉄: ['広電'],
  広島高速交通: ['アストラムライン'],
  高松琴平電気鉄道: ['ことでん', '琴電'],
  西日本鉄道: ['西鉄'],
  北九州高速鉄道: ['北九州モノレール'],
  福岡市: ['福岡市地下鉄', '福岡市営地下鉄'],
  筑豊電気鉄道: ['筑豊電鉄', 'ちくてつ', '筑鉄'],
  熊本電気鉄道: ['熊本電鉄', '熊電'],
  熊本市: ['熊本市電'],
  鹿児島市: ['鹿児島市電'],
  沖縄都市モノレール: ['ゆいレール'],
}

// Only assign the brand on the corresponding services, including older
// atlas spellings. In particular, Tokyo also ran the Ueno Zoo monorail.
function serviceNames({ operator, name }) {
  switch (operator) {
    case '東京都':
      if (['浅草線', '三田線', '新宿線', '大江戸線'].includes(name)) return ['都営地下鉄', '都営']
      if (name === '日暮里・舎人ライナー') return [name, '舎人ライナー']
      if (['荒川線', '東京さくらトラム（都電荒川線）'].includes(name))
        return ['東京さくらトラム（都電荒川線）', '都電荒川線', '東京さくらトラム', '都電']
      break
    case '京福電気鉄道':
      if (['嵐山本線', '北野線'].includes(name)) return ['嵐電', 'らんでん']
      if (['叡山ケーブル', '鋼索線'].includes(name)) return ['叡山ケーブル']
      break
    case '神戸新交通':
      if (['ポートライナー', 'ポートアイランド線'].includes(name)) return ['ポートライナー']
      if (['六甲ライナー', '六甲アイランド線'].includes(name)) return ['六甲ライナー']
      break
    case '小田急箱根':
      if (['箱根登山電車', '箱根登山ケーブルカー'].includes(name)) return [name]
      break
    case '富山地方鉄道':
      if (['本線', '不二越線', '上滝線', '立山線'].includes(name)) return ['富山地鉄']
      return ['富山地鉄 市内電車', '富山地鉄']
    case '伊予鉄道':
      if (!['郡中線', '高浜線', '横河原線'].includes(name)) return ['伊予鉄 市内電車', '伊予鉄']
      break
  }
  return brands[operator]
}

export function passengerOperator(line, stationId) {
  return line.stationServices?.[stationId]?.brand || serviceNames(line)?.[0] || line.operatorName || line.operator
}

// Municipal operator IDs in the atlas can be just the local authority.
export function operatorDetail({ operator, operatorName }) {
  if (operator === '函館市') return '函館市企業局交通部'
  if (operator === '一般社団法人札幌市交通事業振興公社') return '札幌市交通事業振興公社'
  if (operator === '東京都' || (operator.endsWith('市') && brands[operator])) return operator + '交通局'
  return operator || operatorName
}

export function operatorAliases(line) {
  return [...(serviceNames(line) || []), line.operator, line.operatorName, operatorDetail(line)]
}

// TS01–TS30 (including 押上) and TI stations share one atlas line.
// https://www.tobu.co.jp/railway/guide/station/info/1204.html
export function hasSkytreeSection(line) {
  return line.operator === '東武鉄道' && line.name === '伊勢崎線' &&
    !!line.numbers && Object.values(line.numbers).includes('TS01')
}
export const skytree = '東武スカイツリーライン'
export function routeName(line, stationId) {
  if (!hasSkytreeSection(line)) return line.name
  const number = line.numbers[stationId]
  if (!stationId || number === 'TS30') return skytree + '・伊勢崎線'
  return number?.startsWith('TS') ? skytree : line.name
}

export function lineSubtitle(line, stationId) {
  const brand = passengerOperator(line, stationId)
  return routeName(line, stationId) === brand ? '' : brand
}

// Do not split a single company's distances across multiple brand names.
export function operatorLabels(net) {
  const labels = new Map()
  for (const l of net.lines.values()) {
    const key = l.operatorName
    const brand = passengerOperator(l)
    if (!labels.has(key)) labels.set(key, brand)
    else if (labels.get(key) !== brand) labels.set(key, l.operator === '東京都' ? '都営交通' : key)
  }
  return labels
}
