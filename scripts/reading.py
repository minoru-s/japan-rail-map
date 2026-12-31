"""Join Japanese railway stations to CC0 Wikidata labels, without additional dependencies."""
import argparse
import collections
import json
import math
import re
import tempfile
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'public/data'
QUERY = 'SELECT ?station ?label ?en ?coord ?kana WHERE { ?station wdt:P17 wd:Q17; wdt:P625 ?coord; rdfs:label ?label. FILTER(LANG(?label)="ja" && REGEX(?label,"(駅|停留場|電停)( |（|$)")) OPTIONAL { ?station rdfs:label ?en. FILTER(LANG(?en)="en") } OPTIONAL { ?station wdt:P1814 ?kana. }}'
# A few spelling variants, termini with multiple readings, and missing locations.
# Entries apply only to N02-25. Don't assign a reading to other stations by name alone.
EXTRA = """
s9899 東多良木 ひがしたらぎ Higashi-Taragi
s9920 川村 かわむら Kawamura
s9916 人吉温泉 ひとよしおんせん Hitoyoshi-Onsen
s7397 東山・おかでんミュージアム ひがしやまおかでんみゅーじあむ Higashiyama Okaden Museum
s6927 土居 どい Doi
s3814 京成幕張本郷 けいせいまくはりほんごう Keisei Makuharihongo
s5996 西院 さいいん Saiin / Sai
s9220 大野城 おおのじょう Onojo
s9771 新水前寺駅前 しんすいぜんじえきまえ Shin-Suizenji-ekimae
s617 大鰐 おおわに Owani
s5882 平津 へいづ Heizu
s5458 西藤原 にしふじわら Nishi-Fujiwara
s10033 鹿児島駅前 かごしまえきまえ Kagoshima-ekimae
s10074 南鹿児島駅前 みなみかごしまえきまえ Minami-Kagoshima-ekimae
s674 鷹巣 たかのす Takanosu
s729 阿仁合 あにあい Aniai
s9370 浦ノ崎 うらのさき Uranosaki
s6940 虹 にじ Niji
s8947 西鉄千早 にしてつちはや Nishitetsu Chihaya
s4514 八橋 やばせ Yabase
s6886 立花 たちばな Tachibana
s4954 田村 たむら Tamura
s5006 坂田 さかた Sakata
s4743 大山寺 おおやまでら Oyama-dera
s4749 大山ケーブル おおやまけーぶる Oyama Cable
s4732 阿夫利神社 あふりじんじゃ Afuri Shrine
s8703 黒崎駅前 くろさきえきまえ Kurosaki-ekimae
s9816 スタジアムシティノース すたじあむしてぃのーす Stadium City North
s9817 スタジアムシティサウス すたじあむしてぃさうす Stadium City South
s539 津軽五所川原 つがるごしょがわら Tsugaru-Goshogawara
s6264 鳥居 とりい Torii
s564 驫木 とどろき Todoroki
s1763 矢祭山 やまつりやま Yamatsuriyama
s2430 玉戸 たまど Tamado
s745 脇本 わきもと Wakimoto
s449 函館アリーナ前 はこだてありーなまえ Hakodate Arena-mae
s1947 トヨタモビリティ富山Gスクエア五福前（五福末広町） とよたもびりてぃとやまじーすくえあごふくまえ Toyota Mobility Toyama G Square Gofuku-mae
s1991 南富山駅前 みなみとやまえきまえ Minami-Toyama-ekimae
s2687 福井駅 ふくいえき Fukui Station
s1811 第一イン新湊クロスベイ前 だいいちいんしんみなとくろすべいまえ Daiichi Inn Shinminato Cross Bay-mae
s921 吉沢 よしざわ Yoshizawa
s857 織笠 おりかさ Orikasa
s9242 あき総合病院前 あきそうごうびょういんまえ Aki General Hospital-mae
s9190 甲浦 かんのうら Kannoura
s3173 空港第2ビル くうこうだいにびる Narita Airport Terminal 2·3
s6409 中部国際空港 ちゅうぶこくさいくうこう Central Japan International Airport
s355 蘭越 らんこし Rankoshi
s2445 高崎商科大学前 たかさきしょうかだいがくまえ Takasaki Shoka Daigaku-mae
s242 狸小路 たぬきこうじ Tanukikoji
s5387 大曽根 おおぞね Ozone
s3328 練馬 ねりま Nerima
s8773 松山市 まつやまし Matsuyama City
s9479 大分 おおいた Oita
s9740 上熊本 かみくまもと Kami-Kumamoto
s8959 田川伊田 たがわいた Tagawa-Ita
s1953 丸の内 まるのうち Marunouchi
s4888 犬山 いぬやま Inuyama
s7448 近鉄郡山 きんてつこおりやま Kintetsu-Koriyama
s6671 近鉄宮津 きんてつみやづ Kintetsu-Miyazu
s5529 近鉄八田 きんてつはった Kintetsu-Hatta
s8287 空港通り くうこうどおり Kukodori
s5716 名古屋港 なごやこう Nagoyako
s5413 名古屋城 なごやじょう Nagoyajo
s5516 名古屋大学 なごやだいがく Nagoya Daigaku
s5220 徳重・名古屋芸大 とくしげなごやげいだい Tokushige-Nagoya-Geidai
s5727 東名古屋港 ひがしなごやこう Higashi-Nagoyako
s5457 名鉄名古屋 めいてつなごや Meitetsu Nagoya
"""


def key(name):
    name = unicodedata.normalize('NFKC',name).split('(')[0].strip()
    return name.translate(str.maketrans('驒曾鴬遙祗塚ヶが','騨曽鶯遥祇塚ケケ'))


def hiragana(text):
    text = unicodedata.normalize('NFKC',text).strip()
    text = ''.join(chr(ord(c)-96) if 'ァ' <= c <= 'ヶ' else c for c in text)
    return text if re.fullmatch('[ぁ-ゖー・]+',text) else ''


def names(rows):
    grouped = collections.defaultdict(set)
    for row in rows:
        def get(field):
            return row.get(field,{}).get('value','')
        wkt = get('coord')
        if not wkt.startswith('Point('):
            continue
        lon,lat = map(float,wkt[6:-1].split())
        name = re.sub(r'(駅|停留場|電停)$','',key(get('label')))
        en = unicodedata.normalize('NFKC',get('en')).strip()
        en = re.sub(r'\s+(?:railway station|tram stop|tram station|station|stop)(?:\s+\(.*\))?$','',en,flags=re.I)
        en = re.sub(r'^(Kobe City Subway|Hankyu Corporation|Keikyu Corporation|Hanshin Electric Railway) ','',en)
        if not re.search('[A-Za-z]',en) or re.search('[<>一-龥ぁ-ヿ]',en):
            en=''
        kana = re.sub(r'(ていりゅうじょう|でんてい|えき)$','',hiragana(get('kana')))
        grouped[name].add((lon,lat,en,kana))
    return grouped


def match(station,groups):
    n=station['name']
    options = []
    for x,y,en,kana in groups.get(key(n),()):
        d = math.hypot((x-station['lon'])*111320*math.cos(math.radians(y)), (y-station['lat'])*111000)
        if d<500:
            options.append((d,en,kana))
    result={}
    if options:
        options.sort()
        _,en,kana=options[0]
        if not en:
            en=next((e for _,e,k in options if e and k==kana),'')
        if not kana:
            kana=next((k for _,e,k in options if k and e.lower()==en.lower()),'')
        if en:
            result['en']=en
        if kana:
            result['kana']=kana
    if not result.get('kana') and hiragana(n):
        result['kana']=hiragana(n)
    if n=='函館駅前':
        result['en']='Hakodate-ekimae'
    if n=='びわ湖浜大津':
        result['kana']='びわこはまおおつ'
    return result


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cache',type=Path,default=Path(tempfile.gettempdir())/'railall.json')
    cli.add_argument('--dir',type=Path,default=ROOT)
    args=cli.parse_args()
    if not args.cache.exists():
        url='https://query.wikidata.org/sparql?'+urllib.parse.urlencode({'query':QUERY,'format':'json'})
        request=urllib.request.Request(url,headers={'User-Agent':'JPRailmap-public-data-builder/1.0','Accept':'application/sparql-results+json'})
        with urllib.request.urlopen(request,timeout=90) as response:
            payload=response.read()
            json.loads(payload)['results']['bindings']
            args.cache.write_bytes(payload)
    groups = names(json.loads(args.cache.read_bytes())['results']['bindings'])
    rail=json.loads((args.dir/'rail.json').read_bytes())
    assert rail['date']=='2025-12-31'
    stations = {s['id']:s for s in rail['stations']}
    results = {sid:match(s,groups) for sid,s in stations.items()}
    for row in EXTRA.strip().splitlines():
        sid,name,kana,en=row.split(' ',3)
        assert stations[sid]['name']==name
        results[sid]=dict(en=en,kana=kana)
    readings={k:v for k,v in results.items() if v}
    (args.dir/'readings.json').write_text(json.dumps(readings,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(len(stations),'stations',sum('en' in v for v in readings.values()),'English',sum('kana' in v for v in readings.values()),'kana')


if __name__=='__main__':
    main()
