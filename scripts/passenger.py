#!/usr/bin/env python3
"""Build the passenger-facing layer from the station graph (Python >=3.10).

A route consists of station chains over N02 line geometry. A '-' waypoint
constrains the path but never becomes a stop. Offsets are in stroke widths
to the right of travel. They are display-only, never part of the geometry.
See docs/passenger.md for sources and limits.
"""

from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

EAST = "東日本旅客鉄道"
WEST = "西日本旅客鉄道"

# key, operator, name, symbol, first station number, color, list of
# (N02 line, lateral offset, station chain). All chains are contiguous.
# A station repeated at the end closes the loop but is numbered only once.
ROUTES = [
    ("jy", EAST, "山手線", "JY", 1, "#80c241", [
        ("東北線", -1.1, "東京 神田 秋葉原 御徒町 上野 鶯谷 日暮里 西日暮里 田端"),
        ("山手線", 0, "田端 駒込 巣鴨 大塚 池袋"),
        ("山手線", -0.55, "池袋 目白 高田馬場 新大久保 新宿 代々木 原宿 渋谷 恵比寿 目黒 五反田 大崎"),
        ("山手線", 0, "大崎 品川"),
        ("東海道線", -1.1, "品川 高輪ゲートウェイ 田町 浜松町 新橋 有楽町 東京"),
    ]),
    ("jk", EAST, "京浜東北線・根岸線", "JK", 1, "#00a7e3", [
        ("根岸線", 0, "大船 本郷台 港南台 洋光台 新杉田 磯子 根岸 山手 石川町 関内 桜木町 横浜"),
        ("東海道線", -0.55, "横浜 東神奈川 新子安 鶴見 川崎 蒲田 大森 大井町 品川"),
        ("東海道線", 0, "品川 高輪ゲートウェイ 田町 浜松町 新橋 有楽町 東京"),
        ("東北線", 0, "東京 神田 秋葉原 御徒町 上野 鶯谷 日暮里 西日暮里 田端 上中里 王子 東十条 赤羽"),
        ("東北線", -0.55, "赤羽 川口 西川口 蕨 南浦和 浦和 北浦和 与野 さいたま新都心 大宮"),
    ]),
    ("jt", EAST, "東海道線", "JT", 1, "#f28b16", [
        ("東海道線", -1.1, "東京 -有楽町 新橋 -浜松町 -田町 -高輪ゲートウェイ 品川"),
        ("東海道線", -0.55, "品川 -大井町 -大森 -蒲田 川崎 -鶴見 -新子安 -東神奈川 横浜"),
        ("東海道線", 0.55, "横浜 -保土ヶ谷 -東戸塚 戸塚 大船"),
        ("東海道線", 0, "大船 藤沢 辻堂 茅ヶ崎 平塚 大磯 二宮 国府津 鴨宮 小田原 早川 根府川 真鶴 湯河原 熱海"),
    ]),
    ("jo", EAST, "横須賀線", "JO", 1, "#0067b1", [
        ("横須賀線", 0, "久里浜 衣笠 横須賀 田浦 東逗子 逗子 鎌倉 北鎌倉 大船"),
        ("東海道線", 0.55, "大船 戸塚 東戸塚 保土ヶ谷 横浜"),
        ("東海道線", 0, "横浜 -東神奈川 -新子安 -鶴見 新川崎 武蔵小杉 西大井 品川"),
        ("東海道線", -2.2, "品川 新橋 東京"),
    ]),
    ("jo-rapid", EAST, "総武線快速", "JO", 19, "#0067b1", [
        ("総武線", 0, "東京 新日本橋 馬喰町 -両国 錦糸町"),
        ("総武線", 0.55, "錦糸町 -亀戸 -平井 新小岩 -小岩 市川 -本八幡 -下総中山 -西船橋 船橋 -東船橋 津田沼 -幕張本郷 -幕張 -新検見川 稲毛 -西千葉 千葉"),
    ]),
    ("jb", EAST, "中央線・総武線各駅停車", "JB", 1, "#f2b916", [
        ("中央線", 0, "三鷹 吉祥寺 西荻窪 荻窪 阿佐ヶ谷 高円寺 中野"),
        ("中央線", 0.55, "中野 東中野 大久保 新宿 代々木 千駄ヶ谷 信濃町 四ツ谷 市ヶ谷 飯田橋 水道橋 御茶ノ水"),
        ("総武線", 0, "御茶ノ水 秋葉原 浅草橋 両国 錦糸町"),
        ("総武線", -0.55, "錦糸町 亀戸 平井 新小岩 小岩 市川 本八幡 下総中山 西船橋 船橋 東船橋 津田沼 幕張本郷 幕張 新検見川 稲毛 西千葉 千葉"),
    ]),
    ("jc", EAST, "中央線快速", "JC", 1, "#ef5311", [
        ("東北線", -2.2, "東京 神田"),
        ("中央線", 0, "神田 御茶ノ水"),
        ("中央線", 0.55, "御茶ノ水 -水道橋 -飯田橋 -市ヶ谷 四ツ谷 -信濃町 -千駄ヶ谷 -代々木 新宿 -大久保 -東中野 中野"),
        ("中央線", 1.1, "中野 高円寺 阿佐ヶ谷 荻窪 西荻窪 吉祥寺 三鷹"),
        ("中央線", 0, "三鷹 武蔵境 東小金井 武蔵小金井 国分寺 西国分寺 国立 立川 日野 豊田 八王子 西八王子 高尾"),
    ]),
    ("tozai-direct", EAST, "中央線・地下鉄東西線直通", "", None, "#89939c", [
        ("中央線", 1.1, "三鷹 吉祥寺 西荻窪 荻窪 阿佐ヶ谷 高円寺 中野"),
    ]),
    ("ju", EAST, "宇都宮線・高崎線（上野東京ライン）", "JU", 1, "#ee811c", [
        ("東北線", 1.1, "東京 -神田 -秋葉原 -御徒町 上野"),
        ("東北線", 0, "上野 -日暮里 尾久 -王子 -東十条 赤羽"),
        ("東北線", 0.55, "赤羽 -川口 -西川口 -蕨 -南浦和 浦和 -北浦和 -与野 さいたま新都心 大宮"),
    ]),
    ("ja", EAST, "埼京線", "JA", 8, "#009b75", [
        ("山手線", -0.55, "大崎 -五反田 -目黒 恵比寿 渋谷 -原宿 -代々木 新宿 -新大久保 -高田馬場 -目白 池袋"),
        ("赤羽線", 0, "池袋 板橋 十条 赤羽"),
        ("東北線", 0, "赤羽 北赤羽 浮間舟渡 戸田公園 戸田 北戸田 武蔵浦和 中浦和 南与野 与野本町 北与野 大宮"),
    ]),
    ("biwako", WEST, "琵琶湖線", "A", 9, "#0072bc", [
        ("北陸線", 0, "長浜 田村 坂田 米原"),
        ("東海道線", 0, "米原 彦根 南彦根 河瀬 稲枝 能登川 安土 近江八幡 篠原 野洲 守山 栗東 草津 南草津 瀬田 石山 膳所 大津 山科 京都"),
    ]),
    ("kyoto", WEST, "JR京都線", "A", 31, "#0072bc", [
        ("東海道線", 0, "京都 西大路 桂川 向日町 長岡京 山崎 島本 高槻 摂津富田 JR総持寺 茨木 千里丘 岸辺 吹田 東淀川 新大阪 大阪"),
    ]),
    ("kobe", WEST, "JR神戸線", "A", 47, "#0072bc", [
        ("東海道線", 0, "大阪 塚本 尼崎 立花 甲子園口 西宮 さくら夙川 芦屋 甲南山手 摂津本山 住吉 六甲道 摩耶 灘 三ノ宮 元町 神戸"),
        ("山陽線", 0, "神戸 兵庫 新長田 鷹取 須磨海浜公園 須磨 塩屋 垂水 舞子 朝霧 明石 西明石 大久保 魚住 土山 東加古川 加古川 宝殿 曽根 ひめじ別所 御着 東姫路 姫路"),
    ]),
]

ROUTES.extend([
    ("osaka-loop", WEST, "大阪環状線", "O", 1, "#e6002d", [
        ("大阪環状線", 0, "天王寺 寺田町 桃谷 鶴橋 玉造 森ノ宮 大阪城公園 京橋 桜ノ宮 天満 大阪 福島 野田 西九条 弁天町 大正 芦原橋 今宮"),
        ("大阪環状線", -0.55, "今宮 新今宮 天王寺"),
    ]),
    ("yamatoji", WEST, "大和路線", "Q", 17, "#00a46b", [
        ("関西線", 0, "JR難波 今宮"),
        ("関西線", 0.55, "今宮 新今宮 天王寺"),
        ("関西線", 0, "天王寺 東部市場前 平野 加美 久宝寺 八尾 志紀 柏原 高井田 河内堅上 三郷 王寺 法隆寺 大和小泉 郡山 奈良 平城山 木津 加茂"),
    ]),
    ("yumesaki", WEST, "JRゆめ咲線", "P", 14, "#0b5288", [
        ("桜島線", 0, "西九条 安治川口 ユニバーサルシティ 桜島"),
    ]),
    ("sotetsu-direct", EAST, "相鉄線直通", "", None, "#009b75", [
        ("東海道線", 0, "武蔵小杉 羽沢横浜国大"),
    ]),
])

# English labels are scoped to the stations in these specific routes.
EN = {
    "東京":"Tokyo","神田":"Kanda","秋葉原":"Akihabara","御徒町":"Okachimachi",
    "上野":"Ueno","鶯谷":"Uguisudani","日暮里":"Nippori","西日暮里":"Nishi-Nippori",
    "田端":"Tabata","駒込":"Komagome","巣鴨":"Sugamo","大塚":"Otsuka","池袋":"Ikebukuro",
    "目白":"Mejiro","高田馬場":"Takadanobaba","新大久保":"Shin-Okubo","新宿":"Shinjuku",
    "代々木":"Yoyogi","原宿":"Harajuku","渋谷":"Shibuya","恵比寿":"Ebisu","目黒":"Meguro",
    "五反田":"Gotanda","大崎":"Osaki","品川":"Shinagawa","高輪ゲートウェイ":"Takanawa Gateway",
    "田町":"Tamachi","浜松町":"Hamamatsucho","新橋":"Shimbashi","有楽町":"Yurakucho",
    "御茶ノ水":"Ochanomizu","水道橋":"Suidobashi","飯田橋":"Iidabashi","市ヶ谷":"Ichigaya",
    "四ツ谷":"Yotsuya","信濃町":"Shinanomachi","千駄ヶ谷":"Sendagaya","大久保":"Okubo",
    "東中野":"Higashi-Nakano","中野":"Nakano","高円寺":"Koenji","阿佐ヶ谷":"Asagaya",
    "荻窪":"Ogikubo","西荻窪":"Nishi-Ogikubo","吉祥寺":"Kichijoji","三鷹":"Mitaka",
    "立川":"Tachikawa","八王子":"Hachioji","高尾":"Takao","千葉":"Chiba","大宮":"Omiya",
    "浦和":"Urawa","赤羽":"Akabane","川崎":"Kawasaki","横浜":"Yokohama","蒲田":"Kamata",
    "桜木町":"Sakuragicho","大船":"Ofuna","熱海":"Atami","藤沢":"Fujisawa","小田原":"Odawara",
    "京都":"Kyoto","新大阪":"Shin-Osaka","大阪":"Osaka","三ノ宮":"Sannomiya","神戸":"Kobe",
    "姫路":"Himeji","明石":"Akashi","大津":"Otsu","天王寺":"Tennoji","京橋":"Kyobashi",
    "奈良":"Nara","米原":"Maibara","西九条":"Nishikujo","JR難波":"JR-Namba",
    "ユニバーサルシティ":"Universal City","桜島":"Sakurajima","尼崎":"Amagasaki",
}


# Adjacent-station operating distances in tenths of km. Derived from
# Kintetsu's 営業キロ程表. The chart groups 八木西口 with 大和八木,
# so do not allocate the combined 2.3 km to either of the two legs.
KINTETSU = {
    "けいはんな線": (
        "長田 荒本 吉田 新石切 生駒 白庭台 学研北生駒 学研奈良登美ヶ丘",
        [12, 18, 15, 57, 51, 8, 27]),
    "京都線": (
        "京都 東寺 十条 上鳥羽口 竹田 伏見 近鉄丹波橋 桃山御陵前 向島 小倉 伊勢田 大久保 久津川 寺田 富野荘 新田辺 興戸 三山木 近鉄宮津 狛田 新祝園 木津川台 山田川 高の原 平城 大和西大寺",
        [9, 6, 10, 11, 13, 11, 5, 21, 28, 13, 9, 10, 13, 15, 22, 15, 13, 7, 13, 23, 15, 10, 16, 27, 11]),
    "信貴線": (
        "信貴山口 服部川 河内山本",
        [8, 20]),
    "南大阪線": (
        "大阪阿部野橋 河堀口 北田辺 今川 針中野 矢田 河内天美 布忍 高見ノ里 河内松原 恵我ノ荘 高鷲 藤井寺 土師ノ里 道明寺 古市 駒ヶ谷 上ノ太子 二上山 二上神社口 当麻寺 磐城 尺土 高田市 浮孔 坊城 橿原神宮西口 橿原神宮前",
        [10, 11, 6, 11, 13, 22, 10, 8, 9, 16, 10, 11, 19, 7, 20, 17, 20, 53, 11, 20, 7, 12, 19, 14, 12, 17, 12]),
    "吉野線": (
        "橿原神宮前 岡寺 飛鳥 壺阪山 市尾 葛 吉野口 薬水 福神 大阿太 下市口 越部 六田 大和上市 吉野神宮 吉野",
        [11, 11, 17, 21, 19, 16, 17, 16, 18, 24, 17, 20, 22, 8, 15]),
    "名古屋線": (
        "近鉄名古屋 米野 黄金 烏森 近鉄八田 伏屋 戸田 近鉄蟹江 富吉 佐古木 近鉄弥富 近鉄長島 桑名 益生 伊勢朝日 川越富洲原 近鉄富田 霞ヶ浦 阿倉川 川原町 近鉄四日市 新正 海山道 塩浜 北楠 楠 長太ノ浦 箕田 伊勢若松 千代崎 白子 鼓ヶ浦 磯山 千里 豊津上野 白塚 高田本山 江戸橋 津 津新町 南が丘 久居 桃園 伊勢中川",
        [11, 10, 7, 10, 26, 20, 13, 24, 16, 24, 34, 42, 11, 26, 26, 16, 19, 11, 11, 12, 12, 15, 12, 18, 16, 14, 14, 13, 18, 28, 12, 19, 19, 19, 19, 24, 12, 12, 23, 27, 25, 15, 33]),
    "大阪線": (
        "大阪上本町 鶴橋 今里 布施 俊徳道 長瀬 弥刀 久宝寺口 近鉄八尾 河内山本 高安 恩智 法善寺 堅下 安堂 河内国分 大阪教育大前 関屋 二上 近鉄下田 五位堂 築山 大和高田 松塚 真菅 大和八木 耳成 大福 桜井 大和朝倉 長谷寺 榛原 室生口大野 三本松 赤目口 名張 桔梗が丘 美旗 伊賀神戸 青山町 伊賀上津 西青山 東青山 榊原温泉口 大三 伊勢石橋 川合高岡 伊勢中川",
        [11, 17, 13, 10, 11, 12, 9, 13, 15, 11, 11, 16, 8, 9, 16, 16, 22, 21, 16, 14, 17, 11, 19, 10, 20, 21, 13, 16, 21, 37, 45, 71, 25, 43, 32, 28, 31, 24, 24, 27, 32, 77, 39, 22, 40, 28, 45]),
    "天理線": (
        "平端 二階堂 前栽 天理",
        [13, 19, 13]),
    "奈良線": (
        "布施 河内永和 河内小阪 八戸ノ里 若江岩田 河内花園 東花園 瓢箪山 枚岡 額田 石切 生駒 東生駒 富雄 学園前 菖蒲池 大和西大寺 新大宮 近鉄奈良",
        [8, 8, 8, 17, 9, 8, 12, 13, 7, 11, 41, 12, 23, 14, 10, 22, 27, 17]),
    "山田線": (
        "伊勢中川 伊勢中原 松ヶ崎 松阪 東松阪 櫛田 漕代 斎宮 明星 明野 小俣 宮町 伊勢市 宇治山田",
        [30, 27, 27, 16, 39, 19, 13, 27, 26, 18, 21, 14, 6]),
    "御所線": (
        "近鉄御所 忍海 近鉄新庄 尺土",
        [13, 15, 24]),
    "志摩線": (
        "鳥羽 中之郷 志摩赤崎 船津 加茂 松尾 白木 五知 沓掛 上之郷 志摩磯部 穴川 志摩横山 鵜方 志摩神明 賢島",
        [10, 13, 16, 16, 14, 10, 31, 17, 19, 14, 16, 28, 9, 18, 14]),
    "橿原線": (
        "大和西大寺 尼ヶ辻 西ノ京 九条 近鉄郡山 筒井 平端 ファミリー公園前 結崎 石見 田原本 笠縫 新ノ口 大和八木 八木西口 畝傍御陵前 橿原神宮前",
        [16, 12, 12, 15, 29, 15, 10, 15, 14, 21, 14, 18, 14, None, None, 10]),
    "湯の山線": (
        "近鉄四日市 中川原 伊勢松本 伊勢川島 高角 桜 菰野 中菰野 大羽根園 湯の山温泉",
        [17, 11, 25, 14, 20, 26, 13, 9, 19]),
    "生駒線": (
        "生駒 菜畑 一分 南生駒 萩の台 東山 元山上口 平群 竜田川 勢野北口 信貴山下 王寺",
        [12, 11, 12, 10, 9, 13, 12, 14, 14, 8, 9]),
    "生駒鋼索線": (
        "生駒山上 霞ヶ丘 梅屋敷 宝山寺 鳥居前",
        [4, 4, 3, 9]),
    "田原本線": (
        "西田原本 黒田 但馬 箸尾 池部 佐味田川 大輪田 新王寺",
        [20, 10, 15, 16, 10, 11, 19]),
    "西信貴鋼索線": (
        "高安山 信貴山口",
        [13]),
    "道明寺線": (
        "道明寺 柏原南口 柏原",
        [16, 6]),
    "鈴鹿線": (
        "伊勢若松 柳 鈴鹿市 三日市 平田町",
        [22, 19, 21, 20]),
    "長野線": (
        "河内長野 汐ノ宮 滝谷不動 川西 富田林西口 富田林 喜志 古市",
        [20, 18, 14, 10, 6, 23, 34]),
    "難波線": (
        "大阪難波 近鉄日本橋 大阪上本町",
        [8, 12]),
    "鳥羽線": (
        "宇治山田 五十鈴川 朝熊 池の浦 鳥羽",
        [19, 30, 57, 26]),
}


def add_kintetsu_km(base):
    for name, (sequence, lengths) in KINTETSU.items():
        source = base["近畿日本鉄道", name]
        ids = [source.ids[stop] for stop in sequence.split()]
        if set(ids) != set(source.line["stations"]):
            raise ValueError(f"Station list changed on 近鉄{name}")
        pairs = {
            frozenset((a, b)): tenths
            for a, b, tenths in zip(ids[:-1], ids[1:], lengths, strict=True)
            if tenths is not None
        }
        # Count a station pair only once, even where N02 has two paths.
        for edge in source.line["edges"]:
            key = frozenset((edge["a"], edge["b"]))
            if key in pairs:
                edge["km"] = pairs.pop(key) / 10
        if pairs:
            raise ValueError(f"Missing links on 近鉄{name}: {pairs}")


def joined_path(segments):
    """Cancel backtracking at branches contracted in the input graph."""
    path = []
    for segment in segments:
        for point in zip(segment[::2], segment[1::2]):
            if len(path) >= 2 and point == path[-2]:
                path.pop()
            elif not path or point != path[-1]:
                path.append(point)
    return [c for pair in path for c in pair]


class Source:
    def __init__(self, line, stations):
        self.line = line
        self.covered = set()
        self.candidates = defaultdict(list)
        self.ids = {}
        for sid in line["stations"]:
            name = stations[sid]["name"]
            self.ids[name] = sid
        for e in line["edges"]:
            if not e["a"] or not e["b"]:
                continue
            path = e["path"]
            self.candidates[e["a"], e["b"]].append(path)
            self.candidates[e["b"], e["a"]].append(
                [x for i in range(len(path) - 2, -1, -2) for x in (path[i], path[i+1])])

    def geometry(self, a, b):
        def length(path):
            return sum(math.hypot((path[i]-path[i-2])*.8, path[i+1]-path[i-1])
                       for i in range(2, len(path), 2))

        paths = self.candidates[a,b]
        if not paths:
            raise ValueError(f"Missing source arc {self.line['name']} {a} -> {b}")
        self.covered.update([a, b])
        return min(paths, key=length)

    def remainder(self):
        """Retain every outlying branch not represented by the new services."""
        if not self.covered:
            return self.line
        remaining = set(self.line["stations"]) - self.covered
        if not remaining:
            return None
        edges = [e for e in self.line["edges"] if {e["a"],e["b"]} & remaining]
        include = remaining | {e[k] for e in edges for k in ("a","b")}
        ids = [s for s in self.line["stations"] if s in include]
        original = self.line
        if original["operator"] == WEST and original["name"] == "東海道線":
            original = dict(original, name="東海道線（梅田支線）")
        return dict(original, edges=edges, stations=ids)


def convert(data):
    stations = {s["id"]: s for s in data["stations"]}
    base = {(l["operator"], l["name"]): Source(l,stations) for l in data["lines"]}
    add_kintetsu_km(base)
    guides = []
    for key, operator, title, symbol, start, shade, chains in ROUTES:
        stops, edges = [], []
        for name, offset, sequence in chains:
            source = base[operator,name]
            words = sequence.split()
            prev = source.ids[words[0]]
            if not stops:
                stops.append(prev)
            if stops[-1] != prev:
                raise ValueError(f"Unconnected interchange at {words[0]} on {title}")
            parts = []
            for word in words[1:]:
                sid = source.ids[word.removeprefix("-")]
                parts.append(source.geometry(prev, sid))
                prev = sid
                if word.startswith("-"):
                    continue
                edges.append(dict(a=stops[-1], b=sid, path=joined_path(parts), offset=offset))
                stops.append(sid)
                parts = []
            if parts:
                raise ValueError(f"Last station must be a stop on {title}")
        if stops[-1] == stops[0]:
            stops.pop()
        if len(set(stops)) != len(stops):
            raise ValueError(f"Repeated station in {title}")
        for sid in stops:
            if (label := EN.get(stations[sid]["name"])):
                stations[sid].setdefault("en", label)
        formal = "・".join(dict.fromkeys(seg[0] for seg in chains))
        line = dict(id=f"jr-{key}",operator=operator,name=title,formal=formal,
                    kind="JR",color=shade,stations=stops,edges=edges)
        if symbol:
            prefix = ("JR-" if operator==WEST else "") + symbol
            line["code"] = symbol
            line["numbers"] = {sid:f"{prefix}{i:02}" for i,sid in enumerate(stops,start)}
        guides.append(line)
    routes = [l for src in base.values() if (l:=src.remainder())] + guides
    if {s for l in routes for s in l["stations"]} != set(stations):
        raise ValueError("Station coverage changed")
    if len({l["id"] for l in routes}) != len(routes):
        raise ValueError("Duplicate route ID")
    return dict(data, lines=routes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve():
        parser.error("Source and output paths must differ.")
    source = json.loads(args.source.read_text(encoding="utf-8"))
    if source["date"] != "2025-12-31":
        parser.error("Only N02-25 is currently validated for this overlay.")
    data = convert(source)
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(',',':')), encoding="utf-8")
    print(f"{len(ROUTES)} passenger services, {len(data['lines'])} lines, {len(data['stations'])} stations")


if __name__ == "__main__":
    main()
