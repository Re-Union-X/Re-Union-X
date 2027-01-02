"""server/special_layouts.json: rooms, enemy teams and treasures of Special quests from their khuxwiki pages (I-505).

    python -I recon/tools/make_special_layouts.py <wiki_all.json> [--out server/special_layouts.json]

wiki_all.json: {title: wikitext} (or a list of {title, text}). Only the quests of QUESTS: server/make-special.js lays every other Special
quest out in one room, three teams around copies of its target. The rooms' codes are those of recon/tools/world_links.json.
Written per stageId: {quest, areas: [{room, code, groups: [{members: [[name, n]], target?, chance?}], chests: [khuxwiki codes]}]};
in the target's team the target comes first and is counted once.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
QUESTS = {970560: '★ Evolve Medals', 970561: '2★ Evolve Medals', 970562: '3★ Evolve Medals', 970570: '4★ Evolve Medals', 970571: '5★ Evolve Medals',
          970530: '4★ Evolve Medals: Power', 970531: '5★ Evolve Medals: Power', 970540: '4★ Evolve Medals: Magic',
          970541: '5★ Evolve Medals: Magic', 970550: '4★ Evolve Medals: Speed', 970551: '5★ Evolve Medals: Speed'}
VIP_PAGE = ('VIP! Avatar Parts (', 'VIP Avatar Quest (')   # I-582, I-597: the quests of the campaigns of special_periods.json on these pages
# start of a room whose original starts are all used once: the Warehouse one of the door to the Market, on the floor of the teams (the
# first of the list is on the upper walkway, which our collision reading does not join to the floor)
STARTS = {'DB_0009_00_00': [1936, 954, 0]}
EXTRA_CODES = {'Rocky Crag': 'DW_0020_00_00'}       # reference/world_schema (docs/notes/events.md, Rooms)
# the page of ★ Evolve Medals names no room on its rows: two halves, a team of «chance» each (its chests are one per room)
SPLIT = {'★ Evolve Medals': 4}


def vip_quests(path=os.path.join(HERE, '..', '..', 'server', 'special_periods.json')):
    out = {}
    for c in json.load(open(path, encoding='utf-8'))['campaigns'].values():
        pos = 0
        for part in c.get('parts', []) if isinstance(c, dict) else []:
            if isinstance(part, dict) and str(part.get('like', '')).startswith(VIP_PAGE):
                out[970000 + (c['evStageId'] - 7000) * 10 + pos] = part['like']
            pos += 2 if isinstance(part, dict) and part.get('featured') else 1
    return out


def room_codes(path=os.path.join(HERE, 'world_links.json')):
    out = dict(EXTRA_CODES)

    def walk(x):
        if isinstance(x, dict):
            if x.get('name') and x.get('code'):
                out.setdefault(x['name'], x['code'])
            for v in x.values():
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(json.load(open(path, encoding='utf-8')))
    return out


def section(text, a, b):
    i = text.find(a)
    return text[i:text.find(b, i)] if i >= 0 else ''


def parse(title, text, codes):
    rooms = [r.strip() for r in re.findall(r'\|room\d+=([^\n]+)', text)]
    areas = []

    def area(room):
        if not areas or areas[-1]['room'] != room:
            if room not in codes:
                raise ValueError('%s: no code for the room «%s»' % (title, room))
            areas.append({'room': room, 'code': codes[room], 'groups': [], 'chests': []})
        return areas[-1]
    n = 0
    for line in section(text, '{{EN-o', '{{EN-c').split('\n'):
        m = re.match(r'\{\{EN\|[^|]*\|(.*)\}\}\s*$', line)
        if not m:
            continue
        members = [[name, int(q or 1), kind == 'tar'] for kind, name, q in re.findall(r'\{\{(e|tar)\|([^|}]+)\|?(\d*)', m.group(1))]
        rest = re.sub(r'\{\{(?:e|tar)\|[^}]*\}\}|<br\s*/?>', '', m.group(1), flags=re.I).split('|')
        room = rest[1].strip() if len(rest) > 1 else ''
        if not room:
            if title not in SPLIT:
                raise ValueError('%s: enemy row without a room: %s' % (title, line))
            room = rooms[n // SPLIT[title]]
        n += 1
        members.sort(key=lambda x: not x[2])
        g = {'members': [[a, b] for a, b, _ in members]}
        if members[0][2]:
            g['target'] = True
        if '{{chance}}' in m.group(1):
            g['chance'] = True
        area(room)['groups'].append(g)
    if sum('target' in g for a in areas for g in a['groups']) != 1 or not any('target' in g for g in areas[-1]['groups']):
        raise ValueError('%s: one target in the last room expected' % title)
    for code, room in re.findall(r'\{\{TC\|([ahi][123])\|([^|}]+)', section(text, '{{TC-o', '{{TC-c')):
        hit = [a for a in areas if a['room'] == room.strip()]
        if len(hit) != 1:
            raise ValueError('%s: chest in «%s»' % (title, room))
        hit[0]['chests'].append(code)
    if areas[0]['code'] in STARTS:
        areas[0]['start'] = STARTS[areas[0]['code']]
    return areas


def main(argv):
    wiki = json.load(open(argv[0], encoding='utf-8'))
    if not isinstance(wiki, dict):
        wiki = {x.get('title'): x.get('text') for x in wiki}
    out = argv[argv.index('--out') + 1] if '--out' in argv else os.path.join(HERE, '..', '..', 'server', 'special_layouts.json')
    codes = room_codes()
    rows = ['  "%d": %s' % (sid, json.dumps({'quest': t, 'areas': parse(t, wiki[t], codes)}, ensure_ascii=False)) for sid, t in sorted({**QUESTS, **vip_quests()}.items())]
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('{"source": "khuxwiki quest pages, recon/tools/make_special_layouts.py", "quests": {\n%s\n}}\n' % ',\n'.join(rows))
    print('special_layouts: %d quests' % len(rows))


if __name__ == '__main__':
    main(sys.argv[1:])
