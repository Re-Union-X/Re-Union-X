"""Union Cross room / battle / result textures (I-056, I-049):  python recon/tools/test_union_cross_layouts.py

The layouts of the path are served by the WW resources but 13 of their textures are in no WW resource (a missing
9-slice texture crashes GUIReader). They come from the JP 4.3.1 root through originals.tsv."""
import os
import sys

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import import_originals as io  # noqa: E402
import private_tools  # noqa: E402

NEEDED = ['Plate21', 'Result_Clear_Raid',                                        # PopupNormal_Continue_Multi, BattleResult_MultiBattle_Win_ver150
          'MultiBoss_EnemyCount01', 'TimeAttack_num1',                           # ActionMap_MultiBoss_EnemyCount
          'MultiBoss_EntryGauge01', 'MultiBoss_EntryGauge02',                    # ActionMap_MultiBoss_EntryGauge
          'But32_Disable', 'But32_Off', 'But32_On', 'Multi_Info_title', 'Multi_Member_Panel0',  # StartDeckEdit2_FieldMenu_Multi_ver350
          'Bg_Shade_Top', 'Conpane_Top3']                                        # PartyTop_MultiMemberList_ver150
rows = io.parse(open(os.path.join(here, 'originals.tsv'), encoding='utf8'))
dests = {r['dest']: r for r in rows}
for n in NEEDED:
    d = 'cocostudio/publish/%s.png' % n
    assert d in dests, 'originals.tsv: %s not imported' % d
    assert dests[d]['sources'] and any(s in ('jp', 'b16') for s in dests[d]['sources']), d
jp_root = private_tools.local_path('jp_data')
if jp_root and os.path.isdir(jp_root):
    io.jp_listing.cache_clear()
    for n in NEEDED:
        r = dests['cocostudio/publish/%s.png' % n]
        if 'jp' in r['sources'] and 'b16' not in r['sources']:
            hit = io.resolve(r['src'], (jp_root, 'jp'))
            assert [h for h, _ in hit] == [n + '.png'], 'real JP root: %s %r' % (n, hit)
else:
    print('(JP root absent: real-file check skipped)')
# First result panel: the WW 2018 revision (short panel, no «Raid Boss Defeated!» heading), originals.tsv section 79
for d in ('cocostudio/publish/BattleResult_MultiBattle_Win_ver150.json', 'cocostudio/publish/BattleResultMultiScene_ver150.json',
          'cocostudio/publish/Result_Clear_Win_S.png'):
    assert d in dests and dests[d]['sources'] == ['loc'], 'originals.tsv: %s not served from the WW 2018 record' % d
print('ok')
