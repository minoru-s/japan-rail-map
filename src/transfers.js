// Explicit interchange pairs from passenger guides. Station IDs disambiguate
// namesakes. Check both names too before reusing a pair in another vintage.
// These are walking links only, never rail segments or fare guarantees.
const guides = [
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0620833',
    pairs: [['s7321', 's7356', 'JR難波', '難波']],
  },
  {
    source: 'https://www.tokyometro.jp/library/station/include/yardmap_other_lines.html',
    pairs: [
      ['s3700', 's3669', '新宿', '新宿西口'],
      ['s3788', 's3782', '赤坂見附', '永田町'],
      ['s3799', 's3810', '国会議事堂前', '溜池山王'],
      ['s3823', 's3801', '銀座', '銀座一丁目'],
      ['s3661', 's3645', '淡路町', '新御茶ノ水'],
      ['s3661', 's3659', '淡路町', '小川町'],
      ['s3542', 's3529', '後楽園', '春日'],
      ['s3802', 's3795', '日比谷', '有楽町'],
      ['s3645', 's3659', '新御茶ノ水', '小川町'],
      ['s3753', 's3721', '水天宮前', '人形町'],
      ['s3835', 's3866', '虎ノ門', '虎ノ門ヒルズ'],
      ['s3545', 's3560', '上野広小路', '仲御徒町'],
      ['s3545', 's3543', '上野広小路', '上野御徒町'],
      ['s3560', 's3543', '仲御徒町', '上野御徒町'],
      ['s3860', 's3833', '築地', '新富町'],
      ['s3624', 's3655', '秋葉原', '岩本町'],
      ['s3471', 's3468', '雑司が谷', '鬼子母神前'],
      ['s3844', 's3828', '明治神宮前', '原宿'],
      ['s3645', 's3615', '新御茶ノ水', '御茶ノ水'],
      ['s3302', 's3299', '町屋', '町屋駅前'],
      ['s3716', 's3703', '三越前', '新日本橋'],
      ['s3505', 's3521', '上野', '京成上野'],
    ],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/subway/oedo/',
    pairs: [
      ['s3669', 's3648', '新宿西口', '西武新宿'],
      ['s3543', 's3555', '上野御徒町', '御徒町'],
      ['s3939', 's3949', '大門', '浜松町'],
      ['s3939', 's3946', '大門', 'モノレール浜松町'],
    ],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/subway/mita/',
    pairs: [
      ['s4000', 's3986', '田町', '三田'],
      ['s3293', 's3310', '西巣鴨', '新庚申塚'],
      ['s3268', 's3286', '新板橋', '板橋'],
    ],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/subway/asakusa/',
    pairs: [
      ['s4161', 's4155', '戸越', '戸越銀座'],
      ['s4061', 's4042', '高輪ゲートウェイ', '泉岳寺'],
      ['s3676', 's3668', '東日本橋', '馬喰町'],
    ],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/subway/shinjuku/',
    pairs: [
      ['s3675', 's3668', '馬喰横山', '馬喰町'],
      ['s3445', 's3449', '京成八幡', '本八幡'],
    ],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/subway/fare/regular.html',
    pairs: [['s3675', 's3676', '馬喰横山', '東日本橋']],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/toden/stations/higashi-ikebukuro4-chome/index.html',
    pairs: [['s3436', 's3432', '東池袋四丁目', '東池袋']],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/toden/stations/otsuka-ekimae/',
    pairs: [['s3378', 's3375', '大塚駅前', '大塚']],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/toden/stations/minowabashi/index.html',
    pairs: [['s3370', 's3399', '三ノ輪橋', '三ノ輪']],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/toden/stations/oji-ekimae/index.html',
    pairs: [['s3239', 's3236', '王子駅前', '王子']],
  },
  {
    source: 'https://www.keikyu.co.jp/ride/kakueki/',
    pairs: [
      ['s5130', 's5121', '逗子・葉山', '逗子'],
      ['s4424', 's4432', '京急川崎', '川崎'],
      ['s4506', 's4496', '京急鶴見', '鶴見'],
      ['s4560', 's4562', '京急新子安', '新子安'],
      ['s4598', 's4596', '京急東神奈川', '東神奈川'],
      ['s4877', 's4872', '杉田', '新杉田'],
      ['s5277', 's5273', '京急久里浜', '久里浜'],
    ],
  },
  {
    source: 'https://www.tama-monorail.co.jp/monorail/',
    pairs: [
      ['s3617', 's3634', '立川北', '立川'],
      ['s3649', 's3634', '立川南', '立川'],
      ['s4121', 's4118', '多摩センター', '小田急多摩センター'],
      ['s4121', 's4116', '多摩センター', '京王多摩センター'],
    ],
  },
  {
    source: 'https://www.twr.co.jp/route/tabid/110/Default.aspx',
    pairs: [['s4064', 's4065', '有明', '国際展示場']],
  },
  {
    source: 'https://www.tobu.co.jp/railway/guide/station/info/1110.html',
    pairs: [['s3288', 's3290', '牛田', '京成関屋']],
  },
  { source: 'https://media.jreast.co.jp/articles/325', pairs: [['s3056', 's3061', '北朝霞', '朝霞台']] },
  {
    source: 'https://www.jreast.co.jp/press/2020/omiya/20210218_o02.pdf',
    pairs: [['s2958', 's2960', '南越谷', '新越谷']],
  },
  {
    source: 'https://www.tokyo-monorail.co.jp/company/pdf/brochure.pdf',
    pairs: [['s3949', 's3946', '浜松町', 'モノレール浜松町']],
  },
  {
    source: 'https://www.keio.co.jp/assets/pdf/train/station/rosenzu.pdf',
    pairs: [
      ['s4116', 's4118', '京王多摩センター', '小田急多摩センター'],
      ['s4086', 's4090', '京王永山', '小田急永山'],
      ['s3934', 's3947', '京王八王子', '八王子'],
      ['s4075', 's4083', '高尾山口', '清滝'],
    ],
  },
  {
    source: 'https://www.tokyu.co.jp/railway/map/pdf/rosen-japanese.pdf',
    pairs: [
      ['s3957', 's3960', '山下', '豪徳寺'],
      ['s4238', 's4242', '溝の口', '武蔵溝ノ口'],
    ],
  },
  {
    source: 'https://www.seiburailway.jp/railway/zensen_rosenzu.pdf',
    pairs: [
      ['s2771', 's2768', '西武秩父', '御花畑'],
      ['s3152', 's3151', '新秋津', '秋津'],
      ['s2895', 's2893', '本川越', '川越市'],
    ],
  },
  {
    source: 'https://www.keisei.co.jp/keisei/tetudou/railmap/railmap_250401.pdf',
    pairs: [
      ['s3195', 's3191', '京成金町', '金町'],
      ['s3492', 's3487', '勝田台', '東葉勝田台'],
      ['s4176', 's4173', '京成千葉', '千葉'],
      ['s3814', 's3815', '京成幕張本郷', '幕張本郷'],
      ['s3609', 's3589', '京成船橋', '船橋'],
      ['s3166', 's3161', '京成成田', '成田'],
      ['s3105', 's3106', '八柱', '新八柱'],
    ],
  },
  {
    source: 'https://www.keio.co.jp/train/station/ko36_keio-inadazutsumi/',
    pairs: [['s4066', 's4067', '京王稲田堤', '稲田堤']],
  },
  {
    source: 'https://www.keisei.co.jp/keisei/tetudou/accessj/shin-tsudanuma.php',
    pairs: [['s3694', 's3681', '新津田沼', '津田沼']],
  },
  { source: 'https://www.ryutetsu.jp/station.html', pairs: [['s3043', 's3045', '幸谷', '新松戸']] },
  {
    source: 'https://www.kantetsu.co.jp/train/files/ryugasaki.pdf',
    pairs: [['s2867', 's2866', '佐貫', '龍ケ崎市']],
  },
  {
    source: 'https://www.tokyodisneyresort.jp/tdr/access/railway/',
    pairs: [['s4055', 's4063', '舞浜', 'リゾートゲートウェイ･ステーション']],
  },
  {
    source: 'https://www.keisei.co.jp/keisei/tetudou/stationmap/pdf/jp/144.pdf',
    pairs: [['s3173', 's3189', '空港第2ビル', '東成田']],
  },
  {
    source: 'https://town.matsuda.kanagawa.jp/uploaded/attachment/15600.pdf#page=16',
    pairs: [['s4981', 's4977', '新松田', '松田']],
  },
  {
    source: 'https://www.shonan-monorail.co.jp/news/upload/fa4762adf3e36ecdb4f73a63be8e9973a8b7df1b.pdf',
    pairs: [['s5083', 's5087', '湘南江の島', '江ノ島']],
  },
  {
    source: 'https://media.jreast.co.jp/articles/412',
    pairs: [['s10161', 's2113', '宇都宮駅東口', '宇都宮']],
  },
  {
    source: 'https://www.seiburailway.jp/railway/station/seibu-shinjuku/',
    pairs: [['s3648', 's3700', '西武新宿', '新宿']],
  },
  {
    source: 'https://www.tobu.co.jp/railway/guide/station/info/1103.html',
    pairs: [['s3524', 's3526', 'とうきょうスカイツリー', '押上']],
  },
  {
    source: 'https://www.kotsu.metro.tokyo.jp/subway/stations/ryogoku.html',
    pairs: [['s3646', 's3654', '両国', '両国']],
  },
  {
    source: 'https://subway.osakametro.co.jp/guide/routemap.php',
    pairs: [
      ['s7308', 's7305', '大阪難波', '難波'],
      ['s7308', 's7356', '大阪難波', '難波'],
      ['s7321', 's7305', 'JR難波', '難波'],
      ['s7305', 's7356', '難波', '難波'],
      ['s7308', 's7321', '大阪難波', 'JR難波'],
      ['s7068', 's7065', '大阪', '梅田'],
      ['s7071', 's7065', '大阪梅田', '梅田'],
      ['s7048', 's7065', '大阪梅田', '梅田'],
      ['s7071', 's7068', '大阪梅田', '大阪'],
      ['s7048', 's7068', '大阪梅田', '大阪'],
      ['s7068', 's7080', '大阪', '西梅田'],
      ['s7068', 's7074', '大阪', '東梅田'],
      ['s7065', 's7074', '梅田', '東梅田'],
      ['s7065', 's7080', '梅田', '西梅田'],
      ['s7074', 's7080', '東梅田', '西梅田'],
      ['s7085', 's7080', '北新地', '西梅田'],
      ['s7085', 's7074', '北新地', '東梅田'],
      ['s7252', 's7268', '心斎橋', '四ツ橋'],
      ['s7051', 's7061', '天満', '扇町'],
      ['s6587', 's6598', '千里中央', '千里中央'],
      ['s6948', 's6942', '南方', '西中島南方'],
      ['s7090', 's7087', '大阪天満宮', '南森町'],
      ['s7323', 's7306', '大阪上本町', '谷町九丁目'],
      ['s7317', 's7312', '近鉄日本橋', '日本橋'],
      ['s7451', 's7439', '大阪阿部野橋', '天王寺'],
      ['s7423', 's7430', '新今宮', '動物園前'],
      ['s7235', 's7229', '高井田', '高井田中央'],
      ['s7159', 's7154', '野田', '玉川'],
      ['s7280', 's7283', 'ドーム前千代崎', 'ドーム前'],
      ['s7102', 's7113', '海老江', '野田阪神'],
      ['s7109', 's7113', '野田', '野田阪神'],
      ['s7109', 's7102', '野田', '海老江'],
      ['s7013', 's7008', '関目', '関目成育'],
      ['s7294', 's7296', '桜川', '桜川'],
      ['s7303', 's7294', '汐見橋', '桜川'],
      ['s7303', 's7296', '汐見橋', '桜川'],
    ],
  },
  {
    source: 'https://www.jr-odekake.net/station/pdf/ubn.pdf',
    pairs: [
      ['s7068', 's7085', '大阪', '北新地'],
      ['s7091', 's7104', '福島', '新福島'],
    ],
  },
  {
    source: 'https://www.kintetsu.co.jp/station/index.html',
    pairs: [
      ['s6219', 's6217', '近鉄丹波橋', '丹波橋'],
      ['s7378', 's7376', '俊徳道', 'JR俊徳道'],
      ['s7345', 's7344', '河内永和', 'JR河内永和'],
      ['s7122', 's7135', '生駒', '鳥居前'],
      ['s7725', 's7722', '田原本', '西田原本'],
      ['s7916', 's7914', '近鉄御所', '御所'],
      ['s7616', 's7615', '王寺', '新王寺'],
      ['s6634', 's6636', '三山木', 'JR三山木'],
      ['s6795', 's6796', '新祝園', '祝園'],
    ],
  },
  {
    source: 'https://www.hankyu.co.jp/station/pdf/map_station.pdf',
    pairs: [
      ['s7108', 's7120', '三宮', '神戸三宮'],
      ['s7105', 's7120', '三ノ宮', '神戸三宮'],
      ['s7108', 's7105', '三宮', '三ノ宮'],
      ['s6501', 's6522', '川西能勢口', '川西池田'],
      ['s6876', 's6872', '淡路', 'JR淡路'],
      ['s6001', 's5992', '四条', '烏丸'],
      ['s5997', 's5990', '祇園四条', '京都河原町'],
      ['s5999', 's5995', '四条大宮', '大宮'],
    ],
  },
  {
    source: 'https://www.keifuku.co.jp/images/rd_rosen.png',
    pairs: [
      ['s5927', 's5914', '嵐電嵯峨', '嵯峨嵐山'],
      ['s5959', 's5965', '太秦天神川', '嵐電天神川'],
    ],
  },
  {
    source: 'https://www.keihan.co.jp/traffic/station/pdf/rosenzu.pdf',
    pairs: [
      ['s6100', 's6098', '京阪石山', '石山'],
      ['s5905', 's5894', '京阪大津京', '大津京'],
      ['s6011', 's6012', '京阪膳所', '膳所'],
      ['s6046', 's6043', '京阪山科', '山科'],
      ['s5971', 's5970', '三条', '三条京阪'],
      ['s6351', 's6352', '石清水八幡宮', 'ケーブル八幡宮口'],
      ['s7036', 's7041', '野江', 'JR野江'],
      ['s6733', 's6723', '河内森', '河内磐船'],
      ['s7143', 's7114', '肥後橋', '渡辺橋'],
    ],
  },
  {
    source: 'https://www.hankai.co.jp/route/file/rootmap.pdf',
    pairs: [
      ['s7447', 's7439', '天王寺駅前', '天王寺'],
      ['s7451', 's7447', '大阪阿部野橋', '天王寺駅前'],
      ['s7427', 's7423', '新今宮駅前', '新今宮'],
      ['s7427', 's7430', '新今宮駅前', '動物園前'],
      ['s7748', 's7751', '浜寺駅前', '浜寺公園'],
      ['s7574', 's7573', '住吉鳥居前', '住吉大社'],
      ['s7553', 's7554', '東粉浜', '粉浜'],
    ],
  },
  {
    source:
      'https://www.nankai.co.jp/sites/default/files/imce/pdf/lib/traffic/railmap/pdf/250401_area-map.pdf',
    pairs: [['s7762', 's7764', '東羽衣', '羽衣']],
  },
  {
    source:
      'https://kotsu.city.kobe.lg.jp/wp-content/uploads/02_/6lev57ea5zuz/route-map_01-1024x518.png',
    pairs: [
      ['s7108', 's7139', '三宮', '三宮・花時計前'],
      ['s7139', 's7105', '三宮・花時計前', '三ノ宮'],
      ['s7120', 's7139', '神戸三宮', '三宮・花時計前'],
      ['s7238', 's7224', 'ハーバーランド', '神戸'],
      ['s7231', 's7220', '湊川公園', '湊川'],
      ['s7315', 's7295', '高速長田', '長田'],
    ],
  },
  {
    source: 'https://www.sanyo-railway.co.jp/assets/img/railway/station/station_map1.png',
    pairs: [
      ['s7496', 's7495', '山陽塩屋', '塩屋'],
      ['s7457', 's7466', '山陽須磨', '須磨'],
      ['s7492', 's7497', '舞子公園', '舞子'],
    ],
  },
  {
    source: 'https://www.hiroden.co.jp/train/route-guide/stop-guide/img/train-route.png?2603',
    pairs: [
      ['s8038', 's8029', '広島駅', '広島'],
      ['s8001', 's7998', '横川駅', '横川'],
      ['s8035', 's8027', '広電西広島（己斐）', '西広島'],
      ['s8132', 's8131', '広電五日市', '五日市'],
      ['s8111', 's8114', '商工センター入口', '新井口'],
      ['s8150', 's8148', '広電廿日市', '廿日市'],
      ['s8166', 's8165', '宮内', '宮内串戸'],
      ['s8226', 's8221', '広電阿品', '阿品'],
      ['s8244', 's8243', '広電宮島口', '宮島口'],
    ],
  },
  {
    source: 'https://www.astramline.co.jp/Portals/0/images/station/route/rosenzu2025.jpg?399',
    pairs: [
      ['s8037', 's8048', '県庁前', '紙屋町東'],
      ['s8037', 's8043', '県庁前', '紙屋町西'],
    ],
  },
  {
    source: 'https://railway.ichibata.co.jp/wp-content/media/map_rosen.svg',
    pairs: [['s4940', 's4943', '電鉄出雲市', '出雲市']],
  },
  {
    source: 'https://okayama-kido.co.jp/tram/wp-content/uploads/okaden_2026_leaflet2.pdf',
    pairs: [['s7310', 's7337', '岡山', '岡山駅前']],
  },
  {
    source: 'https://www.kotoden.co.jp/publichtm/kotoden/guidebook/img/japanese.pdf',
    pairs: [
      ['s8163', 's8162', '高松', '高松築港'],
      ['s8410', 's8408', '琴電琴平', '琴平'],
      ['s8225', 's8227', '琴電志度', '志度'],
    ],
  },
  {
    source: 'https://www.tosaden.co.jp/train/pdf/routemap.pdf',
    pairs: [['s9095', 's9098', '高知', '高知駅前']],
  },
  {
    source:
      'https://www.kotsu-city-kagoshima.jp/wp/wp-content/uploads/df44d3c69c6349c7cf561ab84c78b58a.pdf',
    pairs: [
      ['s10031', 's10033', '鹿児島', '鹿児島駅前'],
      ['s10047', 's10050', '鹿児島中央', '鹿児島中央駅前'],
      ['s10073', 's10074', '南鹿児島', '南鹿児島駅前'],
      ['s10078', 's10077', '宇宿', '脇田'],
      ['s10066', 's10065', '郡元', '純心学園前'],
    ],
  },
  {
    source:
      'https://www.naga-den.com/relays/download/9/1789/155//?file=%2Ffiles%2Flibs%2F6996%2F%2F202603271529469650.pdf',
    pairs: [
      ['s9822', 's9819', '長崎', '長崎駅前'],
      ['s9813', 's9812', '浦上', '浦上駅前'],
    ],
  },
  {
    source: 'https://www.kotsu-kumamoto.jp/common/images/top1/rosen202412.png',
    pairs: [
      ['s9785', 's9781', '熊本', '熊本駅前'],
      ['s9770', 's9771', '新水前寺', '新水前寺駅前'],
    ],
  },
  {
    source: 'https://www.nishitetsu.jp/assets/images/common/train_routemap_ext.png',
    pairs: [
      ['s9026', 's9036', '天神', '西鉄福岡（天神）'],
      ['s9038', 's9036', '天神南', '西鉄福岡（天神）'],
      ['s8948', 's8947', '千早', '西鉄千早'],
      ['s9313', 's9315', '小郡', '西鉄小郡'],
    ],
  },
  {
    source: 'https://kitakyushu-monorail.co.jp/pdf/route/route.pdf',
    pairs: [['s8798', 's8794', '志井公園', '企救丘']],
  },
  {
    source: 'https://www.iyotetsu.co.jp/railbus/timetable/map.html',
    pairs: [
      ['s8758', 's8765', 'JR松山駅前', '松山'],
      ['s8772', 's8773', '松山市駅', '松山市'],
      ['s8760', 's8767', '大手町駅前', '大手町'],
      ['s8855', 's8854', '伊予市', '郡中港'],
    ],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0610903',
    pairs: [['s6711', 's6710', '狛田', '下狛']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0610921',
    pairs: [['s6593', 's6606', '興戸', '同志社前']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0610905',
    pairs: [['s6538', 's6534', '新田辺', '京田辺']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0621615',
    pairs: [['s6224', 's6231', '六地蔵', '六地蔵']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0610706',
    pairs: [['s5924', 's5930', '太秦', '撮影所前']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0621608',
    pairs: [['s6378', 's6379', '大久保', '新田']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0610606',
    pairs: [['s7512', 's7516', '山陽垂水', '垂水']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0610608',
    pairs: [['s7429', 's7428', '山陽明石', '明石']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0610619',
    pairs: [['s6497', 's6509', '山陽姫路', '姫路']],
  },
  {
    source: 'https://eki.jr-odekake.net/transfer?id=0650612',
    pairs: [['s7598', 's7604', '倉敷', '倉敷市']],
  },
  {
    source: 'https://www.sagano-kanko.co.jp/station/kameoka/',
    pairs: [['s5942', 's5963', 'トロッコ亀岡', '馬堀']],
  },
  {
    source: 'https://www.sagano-kanko.co.jp/station/saga/',
    pairs: [
      ['s5915', 's5914', 'トロッコ嵯峨', '嵯峨嵐山'],
      ['s5915', 's5927', 'トロッコ嵯峨', '嵐電嵯峨'],
    ],
  },
  {
    source: 'https://www.keifuku.co.jp/cms/eizan_timetable/',
    pairs: [['s5786', 's5778', '八瀬比叡山口', 'ケーブル八瀬']],
  },
  { source: 'https://nishikigawa.com/time-table/', pairs: [['s8433', 's8430', '清流新岩国', '新岩国']] },
  {
    source:
      'https://www.retro-line.net/faq/2009/04/27/%E4%B9%9D%E5%B7%9E%E9%89%84%E9%81%93%E8%A8%98%E5%BF%B5%E9%A4%A8%E9%A7%85%E3%81%B8%E3%81%AE%E3%82%A2%E3%82%AF%E3%82%BB%E3%82%B9%E3%81%AF%EF%BC%9F/',
    pairs: [['s8637', 's8636', '門司港', '九州鉄道記念館']],
  },
  {
    source: 'https://shimatetsu.co.jp/infos/detail?id=429',
    pairs: [['s9695', 's9697', '諫早', '諫早（雲仙・島原口）']],
  },
  {
    source: 'https://www.jrkyushu.co.jp/railway/station/1191562_1601.html',
    pairs: [['s8702', 's8703', '黒崎', '黒崎駅前']],
  },
  {
    source: 'https://www.kintetsu.co.jp/station/index.html',
    pairs: [
      ['s5451', 's5463', '名古屋', '近鉄名古屋'],
      ['s5463', 's5457', '近鉄名古屋', '名鉄名古屋'],
      ['s5776', 's5785', '桑名', '西桑名'],
      ['s6143', 's6144', '近鉄四日市', 'あすなろう四日市'],
      ['s5533', 's5529', '八田', '近鉄八田'],
    ],
  },
  {
    source: 'https://www.meitetsu.co.jp/train/station_info/rosenzu.pdf',
    pairs: [
      ['s5451', 's5457', '名古屋', '名鉄名古屋'],
      ['s5111', 's5109', '尾張一宮', '名鉄一宮'],
      ['s5459', 's5455', '栄', '栄町'],
      ['s5288', 's5289', '瀬戸市', '新瀬戸'],
      ['s6171', 's6177', '中岡崎', '岡崎公園前'],
      ['s5730', 's5733', '新豊田', '豊田市'],
      ['s4762', 's4760', '可児', '新可児'],
      ['s4836', 's4838', '鵜沼', '新鵜沼'],
      ['s5065', 's5069', '岐阜羽島', '新羽島'],
    ],
  },
  {
    source: 'https://konantetsudo.jp/2023/04/28/konan-jr-transfer202304/',
    pairs: [['s617', 's618', '大鰐', '大鰐温泉']],
  },
  { source: 'https://tsutetsu.com/en', pairs: [['s540', 's539', '五所川原', '津軽五所川原']] },
  { source: 'https://www.akita-nairiku.com/timetable/', pairs: [['s674', 's673', '鷹巣', '鷹ノ巣']] },
  { source: 'https://www.hakobura.jp/features/182', pairs: [['s455', 's458', '函館', '函館駅前']] },
  {
    source: 'https://www.nagaden-net.co.jp/info/station/shinanoyoshida',
    pairs: [['s1996', 's2001', '信濃吉田', '北長野']],
  },
  {
    source: 'https://www.chitetsu.co.jp/?page_id=18873',
    pairs: [
      ['s1925', 's1928', '富山', '電鉄富山'],
      ['s1928', 's1923', '電鉄富山', '富山駅'],
      ['s1778', 's1777', '魚津', '新魚津'],
      ['s1742', 's1745', '黒部宇奈月温泉', '新黒部'],
      ['s1782', 's1785', '宇奈月温泉', '宇奈月'],
    ],
  },
  {
    source: 'https://www.toyotetsu.com/faq/shinaisen.html',
    pairs: [
      ['s6786', 's6789', '豊橋', '新豊橋'],
      ['s6786', 's6777', '豊橋', '駅前'],
    ],
  },
  {
    source: 'https://train.entetsu.co.jp/station/shinhamamatsu',
    pairs: [['s7059', 's7064', '浜松', '新浜松']],
  },
  {
    source: 'https://train.shizutetsu.co.jp/station/shin-shimizu/info',
    pairs: [['s5898', 's5922', '清水', '新清水']],
  },
  {
    source: 'https://train.shizutetsu.co.jp/station/shin-shizuoka/info',
    pairs: [['s6128', 's6116', '静岡', '新静岡']],
  },
  { source: 'https://ainokaze.co.jp/station/takaoka', pairs: [['s1873', 's1870', '高岡', '高岡駅']] },
  {
    source: 'https://www.city.sapporo.jp/documents/23641/sapporo.pdf',
    pairs: [['s228', 's227', 'さっぽろ', '札幌']],
  },
  {
    source: 'https://www.city.sapporo.jp/documents/77432/streetcar_route-map.pdf',
    pairs: [
      ['s235', 's233', '西4丁目', '大通'],
      ['s241', 's237', '中央区役所前', '西11丁目'],
      ['s247', 's244', '西15丁目', '西18丁目'],
    ],
  },
  {
    source: 'https://www.hokutetsu.co.jp/_wp/wp-content/uploads/2025/11/trainmap.pdf',
    pairs: [
      ['s2093', 's2091', '金沢', '北鉄金沢'],
      ['s2124', 's2125', '西金沢', '新西金沢'],
    ],
  },
  {
    source: 'https://railway.jr-central.co.jp/ticket-rule/carriage/_pdf/11.pdf',
    pairs: [['s4788', 's4783', '岐阜', '名鉄岐阜']],
  },
  {
    source: 'https://www.guideway.co.jp/common/pdf/guide_map.pdf',
    pairs: [['s5389', 's5392', 'ナゴヤドーム前矢田', 'ナゴヤドーム前矢田']],
  },
  {
    source: 'https://www.city.sapporo.jp/documents/23593/shinn.pdf',
    pairs: [['s278', 's277', '新札幌', '新さっぽろ']],
  },
  {
    source: 'https://www.city.sapporo.jp/documents/77432/streetcar_route-map.pdf',
    pairs: [
      ['s261', 's262', '山鼻9条', '中島公園'],
      ['s279', 's276', '静修学園前', '幌平橋'],
      ['s242', 's233', '狸小路', '大通'],
      ['s251', 's257', 'すすきの', '豊水すすきの'],
    ],
  },
  {
    source: 'https://www.jreast.co.jp/estation/station/info.aspx?StationCd=1710',
    pairs: [['s1177', 's1175', '仙台', 'あおば通']],
  },
  {
    source: 'https://www.city.toyokawa.lg.jp/shisei/seisaku/9/8/16850.html',
    pairs: [['s6530', 's6533', '豊川', '豊川稲荷']],
  },
  { source: 'https://ainokaze.co.jp/station/toyama', pairs: [['s1925', 's1923', '富山', '富山駅']] },
  {
    source: 'https://eki.jr-odekake.net/premises?id=0541430',
    pairs: [['s2688', 's2687', '福井', '福井駅']],
  },
  {
    source: 'https://train.shizutetsu.co.jp/station/naganuma/info',
    pairs: [['s6085', 's6060', '東静岡', '長沼']],
  },
  { source: 'https://tkj-i.co.jp/johoku-line/timetable/', pairs: [['s5280', 's5284', '勝川', '勝川']] },
]

export function walkingLinks(stations) {
  const links = []
  for (const { pairs } of guides)
    for (const [a, b, from, to] of pairs) {
      const s = stations.get(a),
        d = stations.get(b)
      if (s?.name !== from || d?.name !== to) continue
      links.push([a, b])
    }
  return links
}
