import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { network } from '../src/model.js'
import { guides } from '../src/official-data.js'
import { stationResources } from '../src/official.js'

// Run from the repository root. Use the same network as the app so the
// numerator and denominator include through services, mergers and branches.
const atlas = JSON.parse(readFileSync('packs/catalog.json')).atlas
const net = network(JSON.parse(gunzipSync(readFileSync('packs/' + atlas.url))))
const lines = [...net.lines.values()].sort(
  (a, b) => a.operator.localeCompare(b.operator, 'ja') || a.name.localeCompare(b.name, 'ja'),
)
const ops = new Set(lines.map((l) => l.operator))
const status = (l) => guides[l.splitFrom || l.id]
const checked = lines.filter((l) => status(l).verified).length
const direct = net.ranked.filter((s) => stationResources(s).some((x) => x.direct)).length
const numbered = net.ranked.filter((s) => s.lines.some((l) => l.numbers?.[s.id])).length
const painted = lines.filter((l) => l.brand).length
const link = (url, label) => '[' + label + '](<' + url + '>)'
const ratio = (l, field) => l.stations.filter((s) => l[field]?.[s]).length + '/' + l.stations.length
const a = [
  '# 全国の旅客案内と駅情報の照合記録',
  '',
  '2026年12月31日確認。2027年1月2日に常磐線・京王線・美濃赤坂線の区分を更新。地図の基準日は ' +
    net.date +
    '。本アプリで収録している' +
    ops.size +
    '事業者、' +
    lines.length +
    '系統が対象。索道やBRTなど、もともと収録のない路線は母数に含めない。',
  '',
  '|項目|件数|判定方法|',
  '|---|---:|---|',
  '|旅客案内の名称・運行区間|' +
    checked +
    ' / ' +
    lines.length +
    ' 系統|事業者の駅一覧、路線図、時刻表等と名称・主な区間を突き合わせた。種別別停車駅、臨時列車、全列車の直通先までは対象外。|',
  '|区間・名称を要確認|' +
    (lines.length - checked) +
    ' 系統|営業上の区分と案内系統が異なる箇所、移転や廃止などの時点差、区間を確定できない箇所。下表に理由を記載。|',
  '|色の出典あり|' +
    painted +
    ' / ' +
    lines.length +
    ' 系統|各社の図、記号、駅名標等から採色した近似色を含む。表には基本色を掲載。区間ごとの色はアプリの「路線色の出典」を参照。出典がないものは仮色。|',
  '|駅番号あり|' +
    numbered +
    ' / ' +
    net.stations.size +
    ' 駅グループ|所属系統のうち、少なくとも1つの番号を収録。番号制度のない駅と未確認駅を含む総数。|',
  '|駅別リンクあり|' +
    direct +
    ' / ' +
    net.stations.size +
    ' 駅グループ|個別の駅情報、駅別時刻表、構内図、駅一覧内の該当箇所など。会社の路線案内だけの場合は除外。|',
  '',
  '## 集計の読み方',
  '',
  '駅グループは同じ乗換駅をまとめた地図上の単位。下表の駅番号・駅リンク欄は各系統の駅数を分母にしているため、合計は重複を含む。公式資料から駅名と駅IDを突き合わせた。全リンクの遷移先やページ内のすべての設備情報を個別に確認したものではない。公式リンクの閲覧には通信が必要。画像やPDFを直接開く場合がある。',
  '',
  '2027年1月2日に全608系統の路線案内を点検。変更前の311 URLを対象に、案内ページの内容や公式検索の路線名と照合した。青函トンネル竜飛斜坑線は通信エラーで本文を確認できず、既存のリンクを維持した。留萌線は営業廃止前の最終ダイヤを案内している。',
  '',
  '函館市電は[電停別の時刻表一覧](https://www.city.hakodate.hokkaido.jp/docs/2014012100939/)、松浦鉄道は各駅の時刻表、長崎電気軌道は停留場番号ごとの案内と照合。長崎の市役所は系統でページが異なる。岡山駅前は東山行きと清輝橋行きを選べる公式の時刻表一覧を使用。',
  '',
  '同じ駅名でも会社や地域が違う場合は駅IDを分け、会社が異なる乗換駅では各社別に参照先を設定。JR東日本は[公式の駅検索](https://www.jreast.co.jp/estation/)の関東・信越・東北の駅IDと[公式時刻表](https://timetables.jreast.co.jp/)の駅IDで対応付けた。',
  '',
  '三陸鉄道、万葉線、三岐線は原典の複数路線を統合。JR西日本の嵯峨野線、JR宝塚線、きのくに線、和田岬線は区間を分けて表示。これにより統合で4件減り、分割で4件増えた。原典名は地理データ上の表記で、法令上の名称を確定したものではない。',
  '',
  '## 系統別一覧',
  '',
  '|事業者|表示名|名称・区間|駅番号|駅リンク|色と出典|公式資料|補足|',
  '|---|---|---|---:|---:|---|---|---|',
]
for (const l of lines) {
  const guide = status(l)
  const other = (l.continuations || []).map((c) => guides[c.id])
  const refs = [...new Set([guide, ...other].flatMap((g) => [g.source, ...(g.extraSources || [])]))]
  const color = l.brand ? link(l.brand.source, l.color) : '仮色'
  const notes = [
    l.formal && String(l.formal) !== l.name ? '原典名 ' + l.formal : '',
    guide.note,
    l.id === 'l5af6b9d7' ? '今宮戎・萩ノ茶屋は高野線のみ停車。汐見橋方面を含む。' : '',
    l.id === 'l9ce3ae91' ? '高架専用区間のみ。' : '',
  ]
    .filter(Boolean)
    .join('　')
    .replaceAll('|', '／')
    .replaceAll('\n', ' ')
  a.push(
    '|' +
      [
        l.operator,
        l.name,
        guide.verified ? '照合済' : '要確認',
        ratio(l, 'numbers'),
        ratio(l, 'links'),
        color,
        refs.map((u, i) => link(u, i === 0 ? '案内' : String(i + 1))).join(' '),
        notes,
      ].join('|') +
      '|',
  )
}
a.push(
  '',
  '## 更新方法',
  '',
  '駅情報は `src/official-data.js` に収録。基準日を変えるときは新旧駅IDと資料を再照合し、`src/official.js` の対象日を更新する。過去の地図には今回の案内データを適用しない。リポジトリ直下で `node scripts/audit.mjs` を実行してこの一覧を再生成し、`npm run build` と `npm test` で検証する。',
  '',
)
writeFileSync('docs/ROUTE-AUDIT.md', a.join('\n'))
console.log({
  operators: ops.size,
  lines: lines.length,
  checked,
  painted,
  numbered,
  direct,
  stations: net.stations.size,
})
