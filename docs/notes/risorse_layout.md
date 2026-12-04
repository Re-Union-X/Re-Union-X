# Resources, missing layouts, textures

How the resources served to the 4.3.1 client are made and how the missing screens are
rebuilt. History: [../journal/fino-al-2026-10-11.md](../journal/fino-al-2026-10-11.md).

<a id="pacchetti"></a>
## BGAD packs and indexes

- The assets (`misc.mp4`, `extra.mp4`, `aliud.png`, OBB, `addnl`) are **BGAD** packs: records with a 24-byte header, encrypted with a key held by the client library.
  The names are in the `.png` index of the same name, with a second encrypted layer. Record names are
  obfuscated (`bgad_names.py`). The decoding tools (`bgad.py` and related) are kept private, outside
  the public repository (`recon/tools/private_tools.py`).
- The records with encryption 3 of the packs mounted as resources open with the session key
  (for us the 5.0.1 one): `BGAD_KEY=<hex> recon/tools/bgad_extract.py`.
- The client mounts: KHUX side `r/misc.png`+`r/misc.mp4` (slot 1) and `addnl.png`+`addnl.mp4` (slot 2,
  iOS only); Dark side `aliud.png` with [OBB main, OBB patch, `r/.misc.mp4`].
- **Version 3** = OBB 5.0.1 (`main.76` + `patch.87`, Dark Road data but with the complete graphics)
  + `addnl` of the iOS IPA 4.3.1 (KHUX layouts of 4.3.1) in a single pack
  (`resource_merge.py`; with equal names the first wins). From 4 onwards the generated pack is added
  (`resource_pack.py`), from 30 also the medal pack (`medal_gen`, second-to-last
  part). `--last-wins`: the generated pack can replace original files.
- **Parts of a complete version** (`build-resources.ps1 -Version N`): `d0000`-`d0034` of 7
  (hard links: OBB 5.0.1, `aliud`, `addnl` 4.3.1), then the static packs, rebuilt only in the
  complete versions: `d0035` medals (`medal_gen`, ~850 MB), `d0036` **recovered rooms**
  (`rooms_gen`, `make_jp_rooms.py`, 732 MB in 35; `-NoRooms` to do without), from 36
  `d0037` **original enemy graphics** (`enemy_gen`, `make_jp_enemies.py`, 53 MB;
  `-NoEnemies` to do without, with the master regenerated with `KHUX_NO_ENEMY_GEN=1`:
  [battaglia.md#nemici-jp](battaglia.md#nemici-jp)), then the generated one (`stage_gen`, `d0037` up to
  35, `d0038` from 36, `d0039` from 46; reserve 176 MiB in 47, 168 MiB from 48) which wins over all. List of the static packs in
  `resource_data\<N>\packs.txt`: `-Quick`/`-DryRun` put back into the index those of the installed
  version (without `packs.txt`, versions <= 34: no rooms) and never rebuild `rooms_gen`
  or `enemy_gen`.
  From 92 a static pack `raid_gen` (after `raisedraw_gen`) carries the raid boss models: `lwf/character/raid` and `lwf/raid/demo`
  of the 29 bosses of [raid.md](raid.md#models), imported by `originals.tsv` into `stage_geniles`, moved by `build-resources.ps1`
  into `raid_geniles` and packed with `--cache`. A `-Quick` run takes them out of the generated pack only if the installed
  version lists `raid_gen`. `check_raid_models.py` runs on `raid_geniles` and writes `server/game_data/raid_models.json`.
  The client splits the data into `misc.mp4`, `misc.mp4.1`, `misc.mp4.2` ... at 2 GiB: 47 has
  4,286,993,546 bytes (3.99 GiB, **7.6 MiB under 4 GiB**); limits and measurements in [Parts and 4 GiB](#pezzi).
  Rooms: [mappe_storia.md#stanze-jp](mappe_storia.md#stanze-jp).
- Tools: `res_get.py <nomi.tsv> <resource_data\N\data> <uscita> <nome>...` (extracts by name into
  `D:\Progetto_Restauro_KH_UX\layouts\orig\`), `res_bulk.py` (bulk extraction, 16 s for 4000
  files), `catalog.py` (catalog, 2 min), `asset_coverage.py` (assets cited by the binary against an
  index), `resource_split.py` (64 MB parts).

<a id="pezzi"></a>
## Parts and 4 GiB (I-171)

Client behaviour (WW 4.3.1, 20-10):
- The downloaded "data" are appended to `files/r/misc.mp4` and, every 2 GiB (0x80000000), to the next part:
  `misc.mp4.1`, `misc.mp4.2` ... The client reads at
  most **10 files** (`misc.mp4` .. `misc.mp4.9`): ceiling **20 GiB** (21,474,836,480 bytes). Beyond that, the
  writer creates `misc.mp4.10` which nobody reads: different sizes at startup, resources deleted and
  downloaded again at every startup.
- Offsets, positions and totals are 64-bit: part = offset >> 31, local offset = offset & 0x7fffffff.
  The record offsets in the BGI index are **absolute
  u64** in the concatenated stream (the split into parts is not visible from the index). Saved size
  `resource_size_64` (8 bytes).
- Every file of `/system/resource` has `size` read as an int: **every served part under 2 GiB** (ours:
  64 MiB for OBB/addnl, medals ~0.96 GB the largest).
- The index `size` record is valid only if < 2^32: beyond 4 GiB it is ignored (no error, just one
  check less).
- **No free-space check** before the download: full disk = «Save error. Please check the
  storage space on your device.» (short `fwrite`). Peak = installed data + one cached part.
- Still to be tried on the bench: a download with `misc.mp4.2` (recipe in
  `D:\Progetto_Restauro_KH_UX\tmp\res4g\bench-recipe.md`): `build-resources.ps1 -Version N -TestStraddle <nome>`
  puts a part of zeros before the generated one (`resource_parts.py --straddle`, name of the part in
  `resource_data\<N>\testpad.txt`, honored by `-Quick`) so that the record <nome> of the generated pack straddles
  the 4 GiB; the next version, without it, goes back under.

Measurements of 47 (`D:\Progetto_Restauro_KH_UX\tmp\res4g\inventory.md`): 40 parts, 4,286,993,546 bytes; OBB
main+patch 2,185,902,806, addnl 132,056,004, medals 965,832,467, rooms 731,805,396, enemies 53,227,192,
raisedraw 33,620,305, generated 184,549,376 (content 138,817,141 + 45,732,235 of reserve zeros).

Tools (20-10):
- `bgad.py read_index` reads the u64 offsets (before u32: beyond 4 GiB truncated).
- `-Quick` writes the generated pack into the guest part `offset >> 31` and, if it crosses it, into the next one
  (`resource_parts.py`); first it checks that the packs before the generated one are as long as the installed
  parts.
- **Compaction** (`resource_compact.py`, by default in the complete versions from 48, `-NoCompact` to
  do without): OBB, addnl and medals rewritten with only the records citable from the merged index (a record is
  alive if a name of its pack cites it and no earlier pack has that name; those of the names
  that the generated pack replaces remain, so a `-Quick` that stops replacing them finds the original again). On the
  inputs of 47: OBB -30,080,308, addnl -54,662,654, medals -4,911,439 bytes (rooms, enemies,
  raisedraw: 0). `resource_compare.py` verified that every name (396,297) has the same bytes. Cache
  in `D:\Progetto_Restauro_KH_UX\compact` (OBB and addnl parts shared with hard links across versions),
  list in `resource_data\<N>\compact.txt` with the fingerprint of every compacted pack (data bytes,
  SHA1 of the index, fingerprint of the inputs): `-Quick` recomputes it and stops if a later build has
  redone them.
- Reserve of the generated pack **168 MiB** (was 176): content 132.4 MiB in 47, ~35.6 MiB remain for `-Quick`
  (more than the block of originals of I-170, ~33 MB). A complete version with these rules: **~4,188,950,537
  bytes (3.90 GiB), ~101 MiB under 4 GiB**, before new content.
- Not removed: the 41 medal images without `imageId`/`thumbId`/`cutinId` in `medal.json` (16 MB): 17
  still have a row (the 1xxxxx copies of Organization XIII, remapped by `MEDAL_MAP_FIX` of
  `make-game-tables.js`), 13 are the 3004xx duplicates of `server.js`; only 10 (2.6 MB) are cited by
  nothing.

<a id="btf"></a>
## BTF textures

- `\x89BTF`, 38-byte header (canvas size, crop rectangle x/y/w/h, compressed size), then zlib RGBA (type 8 RGBA8888, type 9 palette + indexes; also RGBA4444).
  `recon/tools/btf.py` decodes and encodes, `btf_to_png.py` converts.
- **The originals have premultiplied alpha**: `btf.encode` premultiplies, `decode` removes it;
  `btf_fix.py` (in the build) converts old PNGs and BTFs. Without it: white edges (e.g. Donald).
- `Result_LU_Win_Star.png` used as an ImageView shows up striped: do not use it.

<a id="regole"></a>
## Discovered rules (valid for every screen)

- **New plists are not loaded**: the client reads only plists with names already present and uses the
  texture with the plist's name (`X0.plist` -> `X0.png`). A new armature with its own frames replaces
  the plist+png of an armature that the binary does not cite: free ones `EquipmentBGAction0` (used by
  `Cursor_Anim_MedalSell`), `MyPageAnime0` (used by `Cursor_Anim_Ranking/Ranking2`), `AdventureTopAnima0`, `GlobalNaviAnimation0`,
  `LuxUpPanelAnimation0`, `ActMapTreasureBox*0`, `Cursor_Anim_QuestPanel0`/`QuestArrow0`. Check of 22-10 (I-200):
  `AdventureTopAnima`, `GlobalNaviAnimation`, `LuxUpPanelAnimation`, `Cursor_Anim_QuestPanel/QuestArrow` are cited by
  served scenes (AvatarEdit, GlobalNavi, AdventureTop2), so taking them changes those screens; only
  `ActMapTreasureBoxAnim0` and `ActMapTreasureBoxExAnim0` are cited by no served or generated layout and not by the binary.
  `ActMapTreasureBoxExAnim0` now carries `Cursor_Anim_Proud` (JP_ARM of `import_jp_coco.py`); `ActMapTreasureBoxAnim0` is the last free one.
  **Correction 02-11 (I-222)**: "free" was wrong for `MyPageAnime0`: it is the atlas of the served `MyPageAnime.ExportJson`
  (home WARNING bar, `Home_Warning_*`), and overwriting it erased those frames. Since then JP_ARM never replaces a served
  atlas: `atlas_merge.py` packs the JP frames into the served texture (free space first, power-of-two enlargement only
  if nothing fits; served rects and premultiplied pixels unchanged) and appends them to the served plist. All three
  slots (`MyPageAnime0`, `ActMapTreasureBoxExAnim0` 512x256 -> 512x512, `ActMapTreasureBoxAnim0`) are merged, so a
  slot no longer needs to be free; `test_jp_arm_atlas.py` checks it.
- Playing an armature movement that does not exist = crash.
- Many buttons load `img/ui/<nome>_On.png` on tap: without it, crash (46 copied).
- The template's ImageViews have 9-slice (border 50): for icons at natural size `s9=False`.
- **9-slice + missing texture = crash** in GUIReader (setScale9Enabled recreates the Scale9Sprite on the missing
  file, null-pointer crash, bench absmax). Without 9-slice the missing texture is tolerated. It was the
  `Countdown_panel` (Plate21) of `PopupNormal_Continue_Multi` (Continue, AP_Recovery, Ability_MAX)
  and `Win_Over` (Panel07) of `MedalInfo_ReleaseWindow`; same trap in the served originals
  `PassiveResult`, `DeckEdit_SubSlot_Select_Medal_ver260`, `StartDeckProud_*`, `ActionMap_Multi*`.
- **Textures loaded by the client by name and missing = crash**, even outside layout loading. Case: the plate of
  Shop > Draw always loads into `Lock_icon` (118x118, child of `LockMask`) `img/ui/ShopBut_Lock.png`
  or `ShopBut_Lock_Disable.png`, even without a lock; Dark Road
  renamed them `dark_Icon_Lock` / `_Disable` (same graphics as `QuestBut_Lock`): `make_shop_lock.py` copies them
  from the catalog (resources 39, I-133). A locked plate turns off the draw buttons,
  which loads `img/ui/%s_Disable.png` (also `_Off`/`_On`) onto an ImageView
  with 9-slice: `But07_Disable` was missing (copy of `But24_Disable`, same shape). Tap on the padlock and its panel text: I-134 ([shop](shop.md#vip-draws)).
- An ImageView whose texture the client replaces (e.g. `Image_3`
  of the Events banner) must be without 9-slice and with a served texture.
- Arrow buttons accept the tap in a rectangle as large as the target but **centered on its
  origin**: button panels must have their origin at the center of the arrow.
- When the code takes «the first child» of `LeftUI`/`RightUI`/`CenterUI`, an empty panel
  crashes; a full-screen touchable Panel absorbs the taps.
- An empty LWF (`waist_c.lwf` of the outfits, 492 bytes) avoids the crashes of missing LWFs, but an LWF that
  must have a label (e.g. `SpIcon_Open`) must be copied from one with the label (Result_Reward).
- But01 buttons taller than 68: vertical 9-slice at half height (`TALL9`, capInsetsY 32); with`n  capInsetsY 0 the almost transparent first row stretches into a light band (PvP_SelectWindow).
- Texts: the client reads `text/<categoria>/<id>.txt` (ui/drama/audio); a missing id =
  crash. 856 constant ids cited (`layouts\ui_text_ids.tsv`); 2,332 originals
  imported from the `misc` of the IPA 4.4.0 (`import_ui_texts.py`). Missing there too: 102850008,
  106260102, 1062402xx (filters, now «%d»/«%d+»), 106240301 «Draw Points» and 106240303 «%d» (Draw Points, 03-11), 101210001-003 (space in the
  English resources).
- Widgets are looked up by name; for some Labels the client creates a CustomRichText from the Label
  (`Txt_X` -> `Txt_X_Cus`: do not put it in the layout), and some TextFields are replaced at runtime.

<a id="make-layouts"></a>
## `recon/tools/make_layouts.py` and `make_textures.py`

- Entry types: `copy` (from an existing layout, with `retex` dark_* -> KHUX via `DARK_TO_KHUX`, changed
  names, `('text', nome, testo)`, `('clone', sorgente, nome, genitore)`), `scene` (empty nodes or a
  `GUIComponent` that loads a layout: `('CenterUI', 'publish/X.json')`), `build` (from a description:
  `P` panel, `I` image, `B` button with Label, `L` label; `scale`; `('frame', ...)` 9-slice
  frame with 8 bones), `armature` (renamed copy of `ArrowAnim.ExportJson`), `func`.
- Writes into `D:\Progetto_Restauro_KH_UX\stage_gen\files`; then `build-resources.ps1 -Quick`.
- `make_textures.py` (Pillow): textures that do not exist in any resource, drawn from the
  original screenshots (Sf_Switch, arrows, rare_star, Buff, But23, MedalInfo_Guilt9 = copy of 8,
  Mogshop_plate1, But29/31, Profile pages, Sphere_*, wipe_N...).
- Often used KHUX equivalents: `Panel04` (dark blue box), `Plate12`/`Plate13`, red `But16`,
  orange `But17`, `Win01`/`Win11`, `Win09` (9-slice with an elastic central zone),
  `Plate18`, `But06`.
- Cycle for a missing screen: the private client research tools (names looked up by the
  code, missing texts), layout in `make_layouts.py`, textures in
  `make_textures.py`, test with `-Quick`, crashes with the recipe of [banco.md](banco.md#crash).
  `layout_tree.py` (tree of a UI 1.6 layout), `scene_tree.py` (SceneEditor scenes).

<a id="mancanti"></a>
## Missing layouts

- Of the 601 cocostudio layouts cited by the 4.3.1 binary, 441 were missing with the OBBs alone, 285 with
  `addnl`, ~307/250 in later measurements; current list in
  `D:\Progetto_Restauro_KH_UX\catalog\missing_layouts.txt` (254 at 11 October: Album, Chat, Party,
  Ranking, PvP, Pet, TresCommu, ShopBuyItem_*, Purchase_Pop, Information_Save...). Every screen that
  uses them crashes in GUIReader until they are generated (ISSUES I-002, triage in progress).
- The offline 5.0.1 removed the online features and their assets; the online assets of 4.x
  came from the CDN (`r/misc`), of which no public copy is known.
- Generated so far (see `make_layouts.py`): Presents, Medal List/detail/Sort/sale, Evolve,
  Sell Materials, Moogle Shop, Profile, Avatar Boards, Other (MenuDialog_ver300), Missions,
  MyPage_ChirishiBaloon, PopupNormal_Continue, BattleResult_LB_ver120, BattleResult_KB,
  BattleResult_Skill_ver130, PopupNormal_Cost_Over/AP_Recovery/MedalOver/Ability_MAX,
  DeckEdit_Cost_Over_ver131, Events tab (AdventureTop2_EV_Banner_ver220, _EV_Button, _Raid_Button)
  and others. Triage of the 254 in `stage_gen\layout_triage\REPORT.md`.
- Still missing: all the `PartyTop_*` (scene `PartyTopScene` requested also on KO in solo: ISSUES
  I-001/I-006), `PetInfoScene_ver320`, `PetInfoAnim`, `lwf/pet/motion` (generated by
  `make_pet_motions.py`, our LWFs with «end»: [home_profilo](home_profilo.md#pet)); of
  `lwf/pet/part` there is only `001`.
- **thethiny's JP 4.3.1 data** (13-10, ISSUES I-117, `D:\Progetto_Restauro_KH_UX\reference\world_schema\jp431_cocostudio.md`):
  `jp_final_4.3.1\cocostudio\` has 1,596 layout jsons (current revision = highest entry id), non-premultiplied PNGs
  (convert with `btf_fix.py`); 243 of the 256 missing, all online screens complete; the JP layouts are
  the WW ones (284/466 identical). The WW localized textures (11, e.g. Ch_Logo, World_Stage_Clear) always
  win. The layouts use free text (Japanese placeholders, also in the WW ones: the code overwrites them
  from the text/ui ids). Without a source only 13 layouts specific to WW.
- Since 13-10, 74 of our generated layouts are replaced by the JP originals: see
  [below](#jp-originali).

<a id="jp-originali"></a>
## Original JP layouts in place of the generated ones (I-117)

User's decision (13-10): where we have a generated layout and the original is in the JP 4.3.1 data,
the original is used. Source: `cocostudio\` of the local reference data folder (`KHUX_JP_DATA`; not provided by this project,
read-only, never in the repository).

**Tool** `recon/tools/import_jp_coco.py` (Pillow: without `-I`), launched by `build-resources.ps1`
after `make_layouts`/`make_textures`/texts and before `btf_fix`. It reads the versioned list
`recon/tools/jp_coco_layouts.txt` (one root per line; options `rev=N`, `need=a,b`, `+absent-ok`, `clone=`, `set=`, `graft=`, `patch=`;
`? Nome # motivo` = to be decided) and for every root takes the closure (sub-layouts of the scenes,
armatures, textures) and writes it into `stage_gen\files\cocostudio\publish\` over the generated one.
- Revision: highest entry id, unless `rev=`. **Warning**: the extractor sometimes gives a
  revision the content of another layout (`PresentBOX_Panel_ver131.00265720` is a panel of
  icons): if the chosen revision has fewer than half of the names of the first, the root stops.
- Names already served (`names_v4.tsv`): never copied, WW wins (including the 11 localized textures).
- Armatures of `JP_ARM` (new plists do not load, [rules](#regole)) found in a root's closure do not stop it: the
  JP `ExportJson` is written by the JP_ARM block on its free plist slot. Proud Mode (I-200, 22-10): root
  `StartDeckProudScene_ver260.json` (served WW scene without its sub-layouts) brings `StartDeckProud_Base/Button_Skip/
  Button_Start/Rules_ver131`, `AdventureTop2_Proud_RaidInfo_Start` and the textures `Win01_pm`, `Panel03_pm`, `Panel04_pm`,
  `Plate11_pm`, `Plate18_pm`, `Deck_Panel_StartDeck_pm` (9-slice), `PMode_Rule_Logo`, `PMode_Rule_Panel_A`,
  `Charge_CloseBut_Off/On`; `Cursor_Anim_Proud` (frame `PMode_Rule_Panel_B`, yellow frame of the condition panel) on
  `ActMapTreasureBoxExAnim0`. Open: the JP `PMode_Rule_Logo` reads «RULE», the global client showed «CONDITION» in the
  same yellow style (reference\proud_moded_x94ey7mwud141.jpg); the WW texture is not in our resources (to redraw).
  Served WW root that make_layouts overwrote (`MedalInfo_ReleaseWindow`): the WW one comes back,
  copied only to translate its texts, with the missing textures from JP (Panel07, 9-slice of I-049).
  Exception `graft=W1,W2` (only served WW roots): grafts into the WW the widgets W1, W2 of the JP revision
  (`rev=`), under the parent with the same name and in the same position; new tag if already used; already
  present = nothing. Used for `BaseBuff_Avt_Null1/2` of `ActionMap_PlayerStatusField_new` (rev. 00360289,
  I-155, [battaglia](battaglia.md#basebuff)): the rest of the layout stays WW.
  `patch=r` (JP roots): writes next to the layout the files of recipe `r` (`PATCHES` in `import_jp_coco.py`)
  that the WW client loads by path and no resource serves, copied from the JP art (the JP extraction kept a file
  identical to another only once, e.g. only under `cocostudio/publish/`). Used for `MoogleShop_Item_Panel` (recipe
  `moogle_item`: `img/ui/But30_Off/_On/_Disable.png`, I-102, [moogle_shop](moogle_shop.md#righe-items)).
- Our sub-layouts not in the list stay ours; textures drawn by us replaced
  by the JP original (same canvas or no other generated layout uses them; never the armature
  atlases). Textures of `publish/` that the extractor removed as duplicates: they are taken with the
  same name from JP `cocostudio/` or `img/` (Panel10, BG_Black, MD_Guilt4_On, Complete_icon1...).
- JP PNG (straight alpha) -> premultiplied BTF with `btf.encode`.
- Textures with drawn Japanese (QuestBut6/7_Title, Rank_Title_3, Comeback_Tutorial_*,
  Camp_Balloon3, TresXTresStartUp_*_Logo): never imported, they count as missing.
- Texts: Japanese label equal (spaces excluded) to a JP `text/ui/<id>` -> English of the same
  id if all the candidate ids give the same text; hand-made texts in `recon/tools/jp_coco_texts.tsv`;
  the rest stays a placeholder (the code writes it). On the 74: 198 replaced (1 from `jp_coco_texts.tsv`), 99 placeholders left
  (list in `stage_gen\jp_import\report.json`, `texts_left`).
- It stops (the generated one stays): 9-slice on a texture that would not be there, plist not served, missing
  texture (unless `+absent-ok`), widget `Txt_*_Cus`, missing `need=`, layout absent in JP.
- Reversible: `stage_gen\jp_import\manifest.json` (provenance and sha1) and `orig\` (copies of our
  replaced files). Removing a line from the list = at the next build the files no longer requested are
  removed or go back to how they were (only if no generator rewrote them). Tried: import, import
  again (identical), `--none` -> tree identical to before (sha1).
- `build-resources.ps1 -NoJp`: build without originals (cleans the imported ones). `-DryRun`: all the
  generators on a copy (`tmp\stage_gen_dry`), pack and index compared with the `-Quick` reserve
  of the latest version; no login, no guest, no `resource_data`.

**Check of the widgets looked up by the client** (13-10): the widget names the client looks up in each layout were
listed (private analysis; private helpers for names of ours absent from the
original), compared with `make_layouts.py` and the original classes. The remaining names belong to other screens or
are optional (FaceBook_PhotoPanel, Count_Label, ImageButton_Buy1/LockMask, Button_Change, Button_Passive;
Txt_Countdown only in multiplayer; «Count_Rare» is part of Plate_Count_Rare, present in the original).
**JP 4.3.1 is not always WW 4.3.1**: JP `Sphere_Popup_Get_ver240` does not have Button_Ok/Txt_Ok, which the client
requires.

**Outcome** (`-DryRun`, 13-10): 74 roots replaced, 9 to be decided; 324 files (102 json, 222 BTF
textures, 219 new names); all json readable, no 9-slice on a missing texture, missing only
Camp_Balloon3 (Guilt, campaign balloon) and LB_Charge (board card), both without
9-slice. Generated pack 24.5 MB out of 32 MiB; **index beyond the `-Quick` reserve** (30,058,100
> 30,049,366 bytes, the remaining reserve was ~3.6 KB): a complete version is needed, `-Version 34`
(index 30,123,635 with the new 64 KiB reserve). Until then `-Quick` only with `-NoJp`.

Replaced (complete list in `jp_coco_layouts.txt`): Presents (scene, Base, Panel `rev=0`,
IconPanel), Medal List and sale (scenes, Check/Ok, RareCaution and Panel, Guilt, MaxEnhanced), Evolve
(scene, Evo_Medal), ReleaseWindow (WW), Sort, SlideMedalInfo, MedalOver, Cost_Over, DeckEdit
Cost_Over, Subslot (scene and 5 layouts), Moogle Shop (scene, Traits/Items rows, IconPanel, MedalSelect,
AddCheck, OverwriteCheck), Sell Materials (scene, Block, Step1/2, Medal_Step1), Avatar Boards
(list scene, card, board scene, Sphere_Incentive and _ver240, SphereCoinCheck), Profile (scene,
Oneself, User, Txt2, Comment and U13, PlayStyle, AvatarTitle_Base, TresCommu User/Other), Chirithy,
Missions (Base, Panel), Other (MenuDialog_ver300), Pet (PetInfoScene, PetSkill_Panel, Rename,
TrainingEdit, TrainingProduction, TrainingRestartPop, PetEditScene, PetEdit_Panel, PetEdit_Check2),
results (KB, LB, Skill), Continue, AP_Recovery, Ability_MAX, EV_Banner.

To be decided (the generated ones stay, reason in the list): MedalInfo_Information_R1 (crash after Evolve
without Panel_MixResult_Area/Tap_Screen_Area), PetInfo_TrainingSlotCheck_ver320 (Win_under required
by the client), Sphere_Popup_Get_ver240 (Button_Ok/Txt_Ok), Sphere_Popup_Comp_ver310
(SphereMap_Complete missing, frame different from the reference), AdventureTop2_EV_Button and _Colosseum_Button (World_Ico7/8 missing),
AdventureTop2_Colosseum_Panel and _Raid_Button (names looked up by the cells; online, not testable).
PvP_SelectWindow (Coliseum «Select a mode.»): the JP original since 28-11 (I-345); its two drawn Japanese titles
QuestBut6_Title / QuestBut7_Title are rebuilt in English as «PVE» / «PVP» by make_textures.py (style of the JP titles, letters
after the tester's WW screenshot).

<a id="wipe"></a>
## Wipes of the part changes

On the exit between parts of a quest the client shows `img/wipe/wipe_%d.png` with %d = worldId
of the `world` table whose worldName is the prefix of the room (no match -> 1). In the resources there is only
`wipe_1` (DB): without the file the client crashes.
`make_textures.py` copies `wipe_1` into `wipe_2..14`, `10000`, `10001` (safety net: the originals come later and win). The per-world originals cannot
be found online (ISSUES I-027). Then `recon/tools/originals.tsv` puts the JP 4.3.1 originals of
`wipe_2..8` (section 13) and `wipe_11..14` of Ralph's worlds (section 40: `world` rows 11-14 NL/HD/CS/SR added by
`server/make-story-oltre.js`).
I-196: `import_originals.py` took globs with `[..]` as single files (a literal file `wipe_1[1-4].png`, no wipe_11..14 -> crash
at every part change in Ralph's quests); now `*`, `?` and `[` are globs.

<a id="addnl-431"></a>
## OBB 5.0.1 versus addnl 4.3.1 (I-091)

In the merged index (`resource_merge.py`) with equal names the OBB 5.0.1 wins, since it precedes the addnl
of the IPA 4.3.1; only the generated pack (last, `--last-wins`) replaces. Of the 19805 names
of the addnl, 13148 are served by the OBB and 2376 of these have different content (mostly
`lwf/drama`; in `lwf/avatar/motion` 19 files). The visible case: `lwf/avatar/motion/wait/wait.lwf`,
which the 4.3.1 client uses for the avatar standing still in the field (walking uses walk/move/run).
The keyblade attaches to the movie with instance name `key` (path
`lwf/avatar/keyblade/keyblade_%04d_%02d` from displayId). The 5.0.1 wait is a frontal pose
(`serious_o_c`) without `key`, `shadow`, `mark`; the 4.3.1 wait has `key`, `shadow`, `mark`,
`face_normal_o_c`, as in the original videos (`reference\field_idle`). The 5.0.1 `win_levelup` also does not
have `key`/`shadow`/face. `recon/tools/prefer_addnl.py` (in `build-resources.ps1`) copies into
`stage_gen\files` the 4.3.1 versions of wait and win_levelup with their textures. The other differing
motions (bwait, btlEnd, knockback, dead1-3) have `key` and `shadow` in both versions.
**I-315 (24-11):** they have `key` and `shadow`, but the 5.0.1 bwait (25 of 26 frames), btlEnd (111 of 112, plus a
baked face inside `head`), dead1 (frames 1-8) and dead3 (frame 25) replace the `left_foot` / `left_foot_b` /
`left_foot_c` movies (filled by the client with the worn body / costume parts) with an unnamed movie holding a fixed
bitmap (a black boot and shin, 38x87): in battle the lower left leg was the same with every outfit. Their 4.3.1
versions (LWF and texture together: the 5.0.1 `_1.png` is the boot) are now in `prefer_addnl.py` DEFAULT. Side
effects, all back to 4.3.1: in bwait the keyblade hand is drawn above the upper arm; btlEnd is 5 frames (was 112);
dead1 80 frames (was 57), dead3 21 (was 26). dead2 (shadow timing) and knockback (`ikNode_*` wrappers) differ without
a baked leg: left as they are.
**I-315, Supernova motions (25-11):** the same boot (38x87) is baked in 13 5.0.1 burst motions
`lwf/burst/motion/abl_50xxx`, which have no 4.3.1 copy (neither in the addnl nor in JP 4.3.1). Form A, as above, an
unnamed movie in place of `left_foot`: abl_50071 (frames 40-62), 50151 (25-66, two depths), 50211 (25-62), 50231
(25-62), 50241 (25-62), 50271 (25-43), 50331 (12-49, two depths), 50351 (25-54, plus a second copy of the character
at depth 158), 50471 (25-74), 50501 (25-49). Form B, a movie still named `left_foot` that holds the boot and
`left_shoes_c` but no `left_foot_b` / `left_foot_c`: abl_50041, 50051, 50061 (frames 35-60), the generic Supernovas
of most SN medals (50051 is SN++ Illus. KH III Xion's, superBurst 4002028). Baked and good movie are the same symbol
(`left_shoes_c` at the same offset), so `recon/tools/fix_baked_leg.py` (in `build-resources.ps1` after
`prefer_addnl.py`) patches the LWF: in every rig movie (one with a `left_leg` child) the place records of the baked
movie get the object of the file's good `left_foot` movie (blend bits kept) and, for form A, the instance name
`left_foot`; matrices, frame counts and every other byte stay as they are (checked, together with the expected list
`EXPECTED`). The patched LWFs go to `stage_gen\files` (served last); the textures stay the OBB ones (the boot texture
is no longer drawn). abl_50211 straddles two OBB pieces (`res_bulk.py` cannot read it; the tool reads across
pieces). `lwf/avatar/motion/dark_light_movie` has the same boot but no good `left_foot` movie inside: not patched (not
a battle motion).

<a id="suoni-jp"></a>
## Sound effects of the LWFs from JP 4.3.1 (I-152)

- **Client**: an LWF event `se_<nome>` plays a sound: id = the number in `text/audio/<nome>` (e.g.
  `ui2_se_000039` -> `509000390`), otherwise `<nome>` read as a number; then it loads `audio/%09d.akb`. Without the
  file nothing plays and there is no error. `playBGM_<nome>` resolves the same way.
  No server field involved.
- **Observed case** (17-10): the x10 draw (`raidgacha_result_display_10`, event `se_ui2_se_000039`) and the
  Nova popup (`GuiltBonus_BurstLvup`, `se_ui2_se_000074`) were silent; x1-x9 use `509000370`, served.
  The LWFs are identical to the JP ones; the AKBs 509000390 and 509000740 are missing from OBB 5.0.1 + addnl. Only
  40/90 `ui2_se` and 4/80 `ui_se` served. Investigation: `D:\Progetto_Restauro_KH_UX\tmp\sound_draw\report.md`.
- **Tool** `recon/tools/jp_sound_effects.py` (test `test_jp_sound_effects.py`), called by
  `import_jp_coco.py` after all the other choices (also with `-NoJp`), like the BGM Medals
  ([medaglie.md#bgm-medals](medaglie.md#bgm-medals)):
  - effective LWFs: the served ones of `names_v4.tsv` (read from `resource_data\7\data`), then `medal_gen`,
    `rooms_gen`, `enemy_gen`, `raisedraw_gen` (`files\`), then `stage_gen\files` and the JP LWFs that the import is
    about to write (with a repeated name the last wins, as in the merged index);
  - events from the `eventName` section (index 25 of the header: one string id per event), names
    `se_*` and `playBGM_*`; ids like the client (served text, then the generated one, then JP; if 0 `atoi`);
  - `audio/%09d.akb` already served, in a static pack or written by another generator: nothing;
    otherwise the highest JP revision (`<id>.<8 cifre>.akb`) in the generated pack. If the served
    `text/audio/<nome>` is missing that is copied too (without the text the id would be 0);
  - **order in the build**: `make_nova_logo` + `import_jp_raisedraw` (raisedraw_gen\files) now run *before*
    `import_jp_coco`, so even starting from an empty raisedraw_gen the LWFs of the x10 draw and of the
    Nova are there when the sounds are looked up (with `-Quick` same condition as before: only if
    `raisedraw_gen\files` is missing). The `files\` folders of rooms_gen and enemy_gen are written by `make_jp_rooms.py` and
    `make_jp_enemies.py`, outside the build: they are already there at the start, the build only makes the pack;
  - excluded static packs: `--no-static <nome>` (from the build with `-NoRooms`/`-NoEnemies`/`-NoRaisedraw`
    and, with `-Quick`, for those absent from `packs.txt` of the installed version): their LWFs and AKBs do not
    count;
  - **addnl**: `names_v4.tsv` is the merged index of version 7 and contains all the 19,806 names
    of the addnl: 13,148 with the offset of the OBB copy (it wins, as in the served index) and the others with
    that of the addnl copy (among these 175 LWFs). Reading names_v4 therefore gives the copy that the client
    really loads; the 654 losing addnl copies are never loaded (the two that are needed, wait and
    win_levelup, are put by `prefer_addnl.py` into stage_gen, read as generated). Without
    `resource_data\7\data` or `names_v4.tsv` a warning: only the sounds of the generated LWFs are looked up;
  - deterministic (sorted names), manifest and cleanup of `import_jp_coco.py`; with `--check` no
    `sound_effects.json` and cache only read; report
    `stage_gen\jp_import\sound_effects.json` (ids, bytes, LWFs citing them, missing, unresolved); cache
    of the events of the served ones in `served_lwf_sounds.json` (fingerprint of index and data; first run ~45 s,
    then ~5 s). On its own (`python -I recon/tools/jp_sound_effects.py`) it is a report that writes nothing.
- **Code-played UI sounds** (Coliseum sounds, 27-11-2026): the client also plays SE ids hard-coded in its code
  (`audio/%09d.akb`, e.g. the Coliseum start / ALL 1 TURN / victory animations of `StageDirection`), never named by an
  LWF event, so the pass above cannot find them. The served base lacks part of the `ui2_se` (5090xxxxx) / `ui_se`
  (5091xxxxx) set (5.0.1 dropped the Coliseum). With `--b16 <WW 2016 bundle files>` (`code_se_plan`, only in the
  build's `--apply` call after `import_originals.py`, not in `import_jp_coco.py`) every `audio/509[01]xxxxx.akb` of the
  JP root that is not served, in a static pack or already generated is copied into the generated pack: the **WW 2016
  copy first**, else the latest JP revision. No text/audio needed (the code uses the id). Report: `code_se` in the
  plan (`ids`, `from_b16`, `from_jp`, `bytes`). Dry run 27-11 (resources 195): **100 AKBs, 93 from the WW 2016 bundle
  + 7 JP-only, 4,620,746 bytes**. Being copied by `--apply` (outside the import manifest), they stay in
  `stage_geniles` and count as present on the next build. With `-Append` there is no reserve limit (the delta piece
  grows by ~4.6 MB). Exact ids of the Coliseum animations not proven (callbacks not decompiled): if still silent, the
  id is outside 509 (triage `tmp	riage\coliseum_audio.md`, plan B).
- **Dry run** (17-10, copy of `stage_gen` in `tmp\se_dry_r1`, resources 41; repeated after the review with the same outcome): 1,395 LWFs with sounds, 627 names;
  **216 new AKBs, 4,327,702 bytes**: 509000390/740 (x10, Nova), 509000700 (`BurstGauge_Recovery`),
  509100190/220 (avatar motions `dash`, `excavate`), 509100250 (`Sburst`), 509100310/320
  (`card_evolution_result_*`, Evolve animation), 508000020-080 (eff_se of the
  enemies), 198 ids 504xxxxxx (ene_se of the JP enemies of `enemy_gen` and `hit_effect_fla` effects), 503005003,
  505001110, 506002010/020 (bosses 7002-7005 and 1023); plus 4 `text/audio` texts (ene_se_153401-403, npc_se_000503); no AKB missing also
  in JP. Unresolved (no text nor id, silent also in the served original): `bgm_boss0112`,
  `kh2_Laughter` (drama), `ene_se_165101` (enemy 8021), `player_se_000101` (dutch_roll). Generated
  pack 108,128,458 bytes out of 134,217,728 of reserve (80.6%); index: it fits in the installed size
  of 41 (~57.6 KB of reserve remain): a `-Quick` is enough.
- The sounds are original: no line in the Notices.

<a id="icone-numerate"></a>
## Images with numbered names (check of 18-10, I-158/I-159)

The client composes many `img/...` paths with `sprintf` from a master id or from a number; if the file is missing
the client keeps the previous texture (wrong icon, no crash: case
`Skill_Icon3`, I-158). **Offline** check: 119 `img/` and `cocostudio/publish/...%d` formats from the strings of the
4.3.1 library, values from the served master
(`server/master_data`), served files = `names_v4.tsv` + `medal_gen`/`rooms_gen`/`enemy_gen`/`raisedraw_gen`/`stage_gen`
`files\` (a file only in `cocostudio/publish/` does not count for `img/`). Work and scripts in
`D:\Progetto_Restauro_KH_UX\tmp\icons\` (`check.py`, `fmt_other.py`, `seq.py`).

| Format | Number from | Values used | Missing | Source / outcome |
|---|---|---|---|---|
| `img/skill/Skill_Icon%d` | `skill.thumbId` | 5 | 0 (3 from 2016, I-158) | - |
| `img/medal/Medal_S_%d` / `Medal_L_%d` | `medal.thumbId` (reward type 3) / `medal.imageId` | 2090 | 0 | - |
| `img/Cutin/Cutin_%d` | `medal.cutinId` (carousel of the special attacks) | 2088 | 173 | none (I-159) |
| `img/art/Art_%d` | `medal.artId` (scene `MedalArtAnim`) | 2088 | 2088 | none; JP 55 ids Japanese only (I-159) |
| `img/material/material_%d` | `material.materialId` (reward type 5) | 53 | 54 | 2016 |
| `img/avatarParts/ai%d` / `ai%03d` | part id (reward 0x12-0x14/0x17) | 2824 | 103 (partsType 7) | not requested: sub-parts of `setCloth`, never a reward |
| `img/petParts/pi%d` | `petParts.petPartsId` (reward 0x21, missions type 33) | 668 | 0 | - |
| `img/sphere_incentive/%d`, `sphere_board/Board_%04d`, `sphere_kind/Kind_%04d` | `sphere.sphereBoardId` / `boardId` / `kindId` | 118 / 1 / 2 | 0 | - |
| `img/keyBlade/KeyBlade_%06d` | `keyblade.displayId` (reward type 13) | 64 | 0 | `make_keyblade_images.py` |
| `img/carouselDeck/*%03d`, `img/ui/Subslot_MedalSlot%03d` | `keyblade.displayId / 100` | 16 | 0 | `make_keyblade_decks.py` |
| `img/kakusei/Kakusei_Icon%04d` | `shuffleskill.category`  | 11 | 0 | - |
| `img/userTitle/title_%04d` | `title.label` | 102 | 0 | - |
| `img/Theater/World_Icon_%d`, `img/wipe/wipe_%d`, `stage_select_ico_%d_%d` | `theater.worldId`, `world.worldId`, `stage.worldId`+`thumbId` | 14 / 10 / 99 | 0 | - |
| `img/light/{BG,NPC,NARRATION}/%d` | command 4002 of the 40 served SEQs `img/light/SEQ/*.l` (slot 5003 BG, 5004 narration, 5008-5012 NPC) | all cited ids | 4 | 39994/39996/39997 from 2016; 30019 none (I-159) |
| `img/incentive/IncentiveIcon_NN` | constants per reward type: used 7, 8, 9, 26, 40, 41 (reward, mission) | 27 names | 24 | 06-29 from 2016 (not 10/12: drawn Japanese), 30-41 JP (highest rev.), 42 = `cocostudio/publish/IncentiveIcon_42` |
| `img/incentive/Star7_Ticket_%02d`, `draw_Ticket_%02d` | reward type 37-42 | 6 | 0 | served with «仮» (WW placeholder, Star7 39 in `make_shop_art.py`) |
| `img/prizes/Prize_Treasure%02d` | a reward field | 1-4 | 02-04 | 2016 |
| `img/ui/AvtInfo_CrownIcon%d`, `AvtInfo_trophyIcon%d` | Profile: `(mvpCount-1)/50+1`, `(pvpMvpCount-1)/50+1` unsigned, max 4; with our 0: Crown1 and trophy4 | 1-4 | all | 1-3/1-2 JP, Crown4 and trophy3/4 from `cocostudio/publish/` (WW) |
| `img/ui/Topinfo_BarBut%d_Off/_On` | tab index + 1 (`Button_%d`, Missions window) | 1-7 | 1, 3-7 | 2016 (byte-for-byte equal to `publish/Topinfo_BarBut*_Off`) |
| `img/ui/Deck_Arrow_U%d` / `R%d` | attribute 1-3 (deck) | 1-3 | all | 2016 |
| `img/ui/Minfo_Def04A/B/C` | attribute 1-3 for deck slots with no Upright/Reversed match (I-279: slot icon; WW has only A in `publish/` and C in `img/ui`, so Speed fell back to the red layout default; I-378: a failed load keeps the previous texture, so with `img/ui` A missing a Power slot showed the colour drawn before after browsing the Keyblade list) | A-C | C (A only in `publish/`) | B from JP 4.3.1 (rev .00307035, same art as A/C), also in `cocostudio/publish/`; A (I-378) from JP 4.3.1 `cocostudio/publish/Minfo_Def04A` (arrow-only art; JP `img/ui` A is the old bar art), originals.tsv section 68 |
| `img/tutorial/tutorial_%d` | constant ids 1-65 (12/41 -> 40, 44 -> 6; 100-120 elsewhere) | 34 from the constants | 25 | 19 from 2016 (English, 2016 graphics: the served 5 is different); 55, 57, 58, 59, 61 WW originals from the ReLux pack (02-12, [below](#relux-unserved)); 52, 53, 54, 63 rebuilt; 49-51, 65 only Japanese JP + an untrusted WW copy in the ReLux pack (I-159) |
| `img/damage/dmgGuardBreak_num%d`, `dmgReflection_num%d` (+ `_comma`) | damage type 5 and 6 | 0-9 | all | JP |
| `img/download_background/image_%02d` | constant 9 | 9 | 09 | none (I-159) |
| `img/ui/guilt/*%d*`, `Deck_Medal%d`, `Deck_Slot_Num_%d`, `Av_Box_Num%d`, `damage/dmg*_num%d`, `LoginTime_Icon%02d`, `KeyBlade_type_%02d` | levels, slots, hours | - | 0 | - |
| `talkstamp_%d`, `Emblem_%d`, `gesture/m_act%d`, `Shop_BuyItem_%02d`, `Rank_Title_%d`, `Comeback_Tutorial_%d`, `raid_boss_%d`, `xtres/*`, `union/*`, `colosseum/*`, `result/Result_PvPRank*`, `dark_*` | empty tables or online / Dark Road features | - | - | not checked further (JP has talkstamp, Emblem, m_act0-13, raid_boss) |

- The icons of `IncentiveIcon_40/41` in JP have several revisions (seasonal tickets; the extractor swaps
  some of them): the highest is taken (40 = platinum ticket, 41 = light blue ticket), as in `import_jp_coco.py`.
- `tutorial_%d` gating: the bit is (tutorialMisc row - 1), not the id (52 -> row 24 -> bit 23, 53 -> 24, 54 -> 25,
  63 -> row 34 -> bit 33); after the tutorial `popupFlag` is 2^53 - 1 (`server.js`), so none of them opens. Spirit pages
  52, 53, 54, 63 (29-11): REBUILT in English from the JP pictures (originals.tsv section 65, `--loc img/tutorial/`),
  shown once when `SPIRIT_TUTORIAL_ENABLED` is set (off until the user approves the pictures; test-spirit-tutorial.js).
  The ReLux pack (02-12) has no WW copy of 52/53/54/63: the rebuilt pages and the gate stay. The WW 55, 57, 58, 59, 61
  (originals.tsv section 67) are files only: their bits are set with the rest of `popupFlag`, so they do not open either.
- No line in the Notices: they are original graphics (2016, JP or WW under another path).

## Keyblade slot plates (I-301, 2 Dec 2026)

The Equipment deck draws each keyblade slot on a round medal plate chosen from the slot's type, which the client
reads from its own keyblade slot data (the same type that picks the `Deck_Mark_Uplight` / `Deck_Mark_Reverse` icon;
deck slot view, FUN_008c8904 around 0x8c9578):

| slot type | plate | icon |
|---|---|---|
| 1 Upright | `img/ui/medal/Medal_UL_0000000.png` (gold) | `img/ui/Deck_Mark_Uplight.png` |
| 2 Reversed | `img/ui/medal/Medal_RL_0000000.png` (purple) | `img/ui/Deck_Mark_Reverse.png` |
| 3 neither | `img/ui/medal/Medal_L_0000000.png` (grey) | hidden |

The WW resources (OBB 5.0.1 and the 4.3.1 addnl) serve only `Medal_L`; with `Medal_UL` / `Medal_RL` missing the
texture load failed and the plate kept the grey one, while the icon (served from the 2016 package) was right. So
it was never a server data problem nor a redraw after `/keyblade/enhance` (the closing note of 27-11 was wrong).
Fix: `Medal_UL` / `Medal_RL` from the WW 2016 package (`b16`, JP 4.3.1 as fallback; same 477x477 art as the served
`Medal_L`), `recon/tools/originals.tsv` section 66, imported by `import_originals.py` in `build-resources.ps1`.
The small `Medal_US` / `RS` / `S` of the 2016 package are not cited by the WW client.

## Build speed and safety (4 Nov 2026)

A `-Quick` build took 14 minutes (the script said ~1 min); memory was never the problem (RAM available stayed above 3.9 GB,
no Python process above 450 MB; the machine has 16 GB, D: is a spinning disk). Measured with `tools/ldplayer/session/buildlog.ps1`
(every `python` call is timed; summary of the slowest steps at the end and in `logs\build-resources-steps.log`):

| step | before | after | what changed |
|---|---|---|---|
| `import_originals.py` | 484 s | 44 s | listings of the source folders are cached per folder (`functools.lru_cache`, `scandir`): 14,950 rows re-listed and `stat`ed the same folders (300 s of pure listing; resolution now 3 s, identical result for all rows); `--skip-prefix` (below) |
| `btf_fix.py` | 74 s | 43 s | 52k files became 20k because the raid models are no longer copied; at most 4 workers (`BTF_WORKERS`) |
| `resource_pack.py` | 78 s | 27 s | records built by at most 4 processes (`REC_WORKERS`), `Pool.imap` keeps the order; same lengths and index, only the random nonce differs |
| total | 843 s | 281 s | output identical: 30,713 files / 459,801,213 bytes in the generated pack, 226,185 records / 473,681 names, 5,144,571,437 data bytes |

- `-Quick` with `raid_gen` in the installed version no longer copies `lwf/character/raid` and `lwf/raid/demo` (37,574 of 54,117 files,
  about 70% of the originals) into `stage_gen\files`: the script took them out of the generated pack right after anyway.
  `import_originals.py --skip-prefix <dest prefix>` (repeatable) still resolves every row, so a vanished original is still an error.
- Pre-flight (`Assert-BuildPreflight`): refuses to start when another `build-resources.ps1` runs, when less than 2.5 GB of RAM is
  available or less than 10 GB is free on D:; sets the build to below-normal priority. `KHUX_BUILD_FORCE=1` skips the checks.
- Still slow, in order: `import_jp_coco.py` (45-90 s), `btf_fix.py` (43 s, 1.8k real conversions but every BTF is read and
  inspected each run), `resource_pack.py` (27 s), `jp_sound_effects.py` (20 s), ~50 s of PowerShell/adb. A per-file «unchanged»
  state for `import_originals` + `btf_fix` (copy and convert only changed files) would save another ~1.5 minutes but needs the two
  steps to share state; not done.
- Pitfalls met: a `python` function shadowing the exe must forward `$input` (a piped `resource_parts --check-installed` hung);
  `Remove-Item` of a folder that `-Quick` no longer creates stops the script (error invisible with `-Command ... *>`: wrap the call in
  try/catch when launching in the background).

Second pass (4 Nov 2026, evening), for the full build (`import_originals` 424 s, `import_jp_coco` 414 s in the log). Measured on
copies of `stage_gen` under `tmp\perf_import`; outputs compared file by file (names + sha1) between the old and new code on
identical copies, cold and second run: identical trees, reports and stdout (the manifest differs only by the work folder in the
backup paths).

| step | old | new | what changed |
|---|---|---|---|
| `import_jp_coco.py` first run | 471 s (OS cache cold, profiled) | 102 s (no stamp cache, OS cache partly warm) | old: 33.9k `open` (257 s) and 80.7k `stat` (78 s), the same JP and static-pack files read at every run |
| `import_jp_coco.py` second run | 31-56 s | 8.5-12 s | `stamp_cache.py`: values read from unchanged files (PNG sizes, LWF texture tables and sound events, UI texts, the sha1 of a texture once converted to BTF) remembered by size + mtime in `jp_import\stamp_cache.json` (version = the code); an output that already holds the right bytes is neither encoded nor rewritten (0 of 5,275 written); directory listings give the stats (`scan_tree`, free on Windows); the JP cocostudio tree listed once instead of twice; the resource key worked out once (was twice, ~6 s each); left: 8.2k opens instead of 33.9k |
| `import_originals.py` (realistic: after `btf_fix`, raid models removed) | 147 s | 101 s | every row resolved first, then each destination written once by 8 threads (`ORIG_WORKERS`); destinations with identical bytes not rewritten (14.7k of 52.4k); a plain file name is a lookup, not `fnmatch` over the folder |
| same, sources in the OS cache | 76 s (1 thread) | 44 s | |

- The full-build `import_originals` time is the ~37.6k raid model files (`lwf/character/raid`, `lwf/raid/demo`): the script deletes them
  from `stage_gen` after the mirror to `raid_gen`, so every full build copies them again (and `btf_fix` converts them again). Only a
  change of that flow (keep them out of `stage_gen` when `raid_gen` already holds them) would remove that cost.
- `make_trait_medal_images.py` 80 s in the 20:16 build was not a skip miss: that was the first full build after the skip landed
  (script changed at 14:13, so `DEPS_MTIME` was newer than every output); now all 939 outputs are skipped.

## `-Append` speed (15 Nov 2026)

`build-resources.ps1 -Append` took ~61 min for resources 129 (43 new card files): total 3691 s, of which `resource_delta.py`
853.6 s (delta + check), `resource_pack.py` 594.8 s, `btf_fix.py` 578.7 s, `import_originals.py` 455.4 s, `import_jp_coco.py`
282.4 s, `jp_sound_effects.py` 232.2 s, `import_jp_raisedraw.py` 155.1 s, `resource_merge.py` 118.5 s. There is no 5.8 GB
«append_full» pack: `append_full.png` is only the merged index (46 MB). The cost was re-reading on the D: HDD:

- `resource_delta.py` hashed every record of the previous chain (~5.4 GB) and of the new full build (~5.8 GB) at every call, and
  the independent `check` read both again and decrypted every record whose bytes differ (the whole generated pack: random nonce);
- `resource_merge.py` read the whole chain again for the md5 of the new index;
- the raid boss models (~37k files) were copied into `stage_gen`, converted by `btf_fix`, scanned for sounds, mirrored into
  `raid_gen` (new mtimes: `raid_gen` re-read for its content stamp) and deleted, at every run; `import_jp_raisedraw` rewrote all its
  outputs (new mtimes again) and `btf_fix` opened every texture.

What `-Append` reuses now (all switched off by `-NoCache`):

| piece | how | file |
|---|---|---|
| record hashes | per data file stamp (path, size, mtime ns): length + sha1 of each record; a new pack's table and plain-content sha1s come from the `<pack>.rec` sidecar written by `resource_pack.py` | `recon/tools/resource_cache.py`, `%TEMP%\khux_bgi_cache\rec-1` |
| md5 of the index | MD5 state (OpenSSL `MD5_CTX` of the libcrypto Python ships, checked against hashlib at load) stored after each data file; `resource_merge.py --md5-cache` resumes after the longest unchanged prefix | `khux_bgi_cache\md5-1` |
| check | `resource_delta.py check --cached`: every name of the full build still compared with the new version, over the cached hashes | |
| raid models | `import_originals.py --skip-unless-changed`: skipped while the stamp of their inputs (rows, sources, sizes, mtimes, `btf_fix --version`) and `raid_gen\files` (`resource_pack.py --stamp`) are those of the last copy; `jp_sound_effects.py --static-root raid_gen\files` then reads their LWFs there | `D:\Progetto_Restauro_KH_UX\raid_gen\models.stamp` |
| textures | `btf_fix.py --state`: a texture with the size and mtime it had after the last run is not opened | `stage_gen\btf_state.json`, `medal_gen\`, `raisedraw_gen\` |
| sounds, raisedraw | `jp_sound_effects.py --stamp-cache`, `import_jp_raisedraw.py --stamp-cache` (outputs with the right bytes not rewritten, converted textures remembered by source) | `stage_gen\jp_import\sound_effects_cache.json`, `raisedraw_gen\stamp_cache.json` |
| static pack stamps | `resource_pack.py` takes sizes and mtimes from the directory listing (same values as `os.stat`, checked on the five static packs) | |

A file written in the last 3 seconds is never remembered (its mtime could come back after another write). Measured, back end of
version 129 replayed on its own inputs (`tmp\append_opt\r129`, copies of the 129 build's `gen.mp4`, `append_full.png`, delta):

| step | old (129 build) | new, first run (cold caches) | new, later runs |
|---|---|---|---|
| `resource_delta.py` delta | ~360 s | 278 s | 4.4 s |
| `resource_merge.py` (new index, md5) | ~95 s | 90.5 s | 2.6 s |
| `resource_delta.py check` | ~490 s | 14.5 s (`--cached`) | 10.8 s |

Same outputs: `delta.mp4` and `delta.png` byte-identical to the ones of the old path, the new index decodes to the same 278,819
records / 519,259 names, the same md5 `b19f306f8926a0848c8bcaa58eacccbc` and size as the published `resource_data\129`. The
generator half (raid skip, `btf_fix --state`, the stamp caches) is covered by the tool tests (same files with and without each
cache) but its end-to-end timing was not measured yet: a full `-Append` test run (`-OutDir`) was stopped to leave the disk to the
bench. Expected from the 129 numbers: ~10-15 min for a small change.

Switches: `-Verify` = independent check (every record read and decrypted again) and the md5 of the whole chain read again (~15
min more): use it before a tester package and every ~10 incremental versions. `-NoCache` = the run before 15 Nov 2026 (implies
`-Verify`). `-OutDir <folder>` (tests only) writes the incremental version outside `resource_data` (the server would announce it).
The first `-Append` after this change fills the caches (raid models copied once, chain hashed once): only the later runs are fast.

<a id="relux-unserved"></a>
## ReLux pack: unserved WW files (02-12)

User 02-12: wire what is safe among the files of the ReLux Team donated pack (`KHUX_Pacchetto_12-11-2026`, read as data,
credited to the ReLux Team) that our resources lack (`tmp\i375c\relux_unserved.json`, I-375c in
[events.md](events.md)). **Provenance rule** (I-375c): a file counts as a worldwide original only if the pack holds it at the
offset the 2018 WW download container index gives (`bundle2016\names.tsv`), or byte-identical to the 2016 package; anything
else is reported, not served. Private work: `tmp\relux_mine` (tools/, `census.tsv` = every unserved file of the categories below
with its provenance, `x\<provenance>\` the extracted records, `story_cover.json`, `coco_cmp.json`, `prev\` contact sheets).

| Category | In the pack, unserved | Trusted (2018 offset / = 2016) | Served now | Reported only |
|---|---|---|---|---|
| `img/tutorial` | 13 (48-51, 55-59, 61, 62, 64, 65) | 7 (55, 56, 57, 58, 59, 61, 62) | 5: 55, 57, 58, 59, 61 (requested, no English source before) | 48, 64 (pack only, not served); 49-51 and 65 REBUILT in English from JP 4.3.1 (originals.tsv section 71, user 04-12); 56, 62 trusted but not requested |
| `img/light/SEQ` | 93 | 76 at 2018 + 4 = 2016 | 50 story dialogues (Quests 526-783) + 2 already served by I-375c (1640101/401) | 13 Quests 816-840 (pack only); 24 cited by no row; 4 = 2016 with Japanese texts |
| `text/drama` | 586 | 514 | 188 (179 boxes + 9 speaker names of the 50 dialogues); 47 already I-375c | 50 boxes of 816-840 + 22 others (pack only); 48 of scripts no row cites; 236 cited by no script |
| `img/Cutin` | 1,258 (891 not requested by the master) | 439 (= 2016) | 0 | all (see below) |
| `text/ui` | 134 | 120 | 0 | all (see below) |
| `cocostudio/publish` | 643 | 563 | 0 | all (see below) |

**Tutorials (I-159).** The pack's tutorials are English WW pages (748x432). 55 «Dress up your Spirit!», 57 «Clear missions to
earn rewards!», 58 «Equip Medals in subslots...», 59 «The Coliseum (PVP) is here!», 61 «Welcome to χ3 (ex tres)!» are at their
2018 offset: originals.tsv section 67 imports them from the private `--loc relux/img/tutorial/` (`raid_loc\relux`). 48 (Nova),
49/50 (Union Cross), 51 (Medals & Traits) are named by the 2018 index but stored at another offset (a later upload), 64 (Moogle
Shop) and 65 (Passive Effects) are pack only: not served (49-51 and 65 are requested). The pack has no Spirit page 52/53/54/63:
the rebuilt pages and `SPIRIT_TUTORIAL_ENABLED` stay as they are. None of the popups opens after the tutorial (`popupFlag`).

**Story dialogues 526+.** All 63 SEQ ids the original split (`drama_per_quest.json`) cites for Quests 526-979 and the resources
lacked are in the pack: the 50 of chapters 18-31 (Quests 526-783, 43 quests) at their 2018 offset, with all their 179 text boxes
(no empty box, no Japanese); 45 scripts byte-identical to JP 4.3.1, 5 WW revisions (1200401 picture only, 1310201, 1310401,
1310501, 1310701). Speaker names: 9 at the 2018 offset, the others served or in the 2016 package. Pictures: served, 2016 package
(23), one at its 2018 offset, 52 from JP 4.3.1 (no text drawn), each the JP revision pixel-identical to the pack's WW copy (BTF vs
PNG bytes; 30461 = revision .00191396, the small Jaq portrait; 30300 = the transparent hold picture). Staged privately by
`tmp\relux_mine\tools\make_ww_story.py` into `tmp\relux_mine\ww_story` (manifest with each file's provenance), imported by
`import_story_dramas.py` (WW phase, default paths, so `build-resources.ps1` runs it unchanged), served by `make-story-oltre.js`
(`servedDramas`: WW index + generated pack). The 13 dialogues of chapter 33 (Quests 816-840, 1330101..1331301) are in the pack
only at other offsets (a later upload): not served. Dry run (copies, `tmp\relux_mine\dry_master` A/B): only the 43 stage rows
526, 541, 556, 561, 571, 576, 579, 581, 616, 623, 627, 630, 631, 637, 639, 642, 643, 661, 664, 666, 669, 670, 671, 674, 676,
678, 706, 709, 728, 731, 733, 735, 744, 745, 761, 767, 770, 772, 775, 779, 781, 782, 783 change (drama fields only); quests with
dramas still dropped 54 -> 11. Bench: Quest 561 (closing 1190101 «Nice timing, Kid. We just got a new post.»), 616, 779.

Other SEQ (reported): 1000001-1000011 (placeholder narration «ABCDEFG...», «(Chirithy appears)»), 1010100, 1010101, 1010120,
1010161, 1019200, 1029122, 1060401, 1060514, 1080110, 1130701, 1140401 (old one-line objective scenes of the 2016 story, no row
cites them), 1190301 (chapter 19, not in the split), 1900101-1900301 (quiz template, no text), 1987654 (debug), 1999991-1999993
(old battle tutorial «Defeat all enemies in a single turn to get Munny Medals!»), 10001 / 2010120 / 2011013 / 2019215 (= 2016
package, Japanese lines).

**text/drama, the rest.** 236 trusted files no script cites: field NPC talk lines `204xxxxxx` (~60, e.g. 204610101 «Alice?
Lately she's been searching for spots...»), subtitles `2021702xx-2021705xx` of the lwf cutscenes 2170201-2170501 (in the 2016
package, cited by no row), Japanese leftovers (2010201xx, 2020xxxxx objective lines) and names. Pack only: 2023502xx (19 boxes
for the served lwf cutscene 2350201, Quest 846 opening: lead, not at a 2018 offset).

**Cutin.** The pack's Cutin ids are the SE medal ids; the master asks for 2,403 cutinIds. 367 asked ones are in the pack as
copies of the 2016 package, and our `medal_gen` copies show the same pixels (366; Cutin_23225 is a different framing in
medal_gen): nothing to replace. The 175 asked ids with no file (support medals 90000-90346, puppies 301247-301365, Blue Fairy /
Dual Meow Wow SAB copies 301495-301684, Sea-Salt Ice Cream 301051) are not in the pack. Its 891 other cutins (489 named by the
2018 index at another offset, 330 pack only, 72 = 2016) are ids our master does not use, among them 90367-90417 (6 support
medals we do not serve). Nothing wired.

**text/ui (134).** 120 at the 2018 offset: English UI words (100600xx «HOME», «EQUIP», «KEYBLADE»...; 100610xx «WELCOME!»,
«CHALLENGE»; 103100xx «BATTLE START!», «PLAYER TURN»; 1029000x «NEW QUEST», «COLISEUM»...) and Japanese leftovers the WW
container kept (101300xx 成功, 102500xx, 103210xx, 109130xx). 14 pack only (data transfer, Dark Road BP, «You don't have enough
Jewels.»). None is a text we generate under that id; not wired (no caller found offline). Separately, 72 `text/ui` ids we
serve from the generated pack differ from the pack's 2018 copy (make_layouts forced texts and others): lead for a text review.

**cocostudio/publish (643 unserved)** are layouts and textures of screens we do not build. Against what we DO generate or
import (`stage_gen\files`, `coco_cmp.json`): of the JP 4.3.1 layouts imported by `import_jp_coco.py` (I-117) the pack has
the WW 2018 copy of 224: 90 same content, 54 same widgets with other values, **77 same widgets where our copy still has
Japanese labels**, 3 with other widgets; of their textures 354 show the same pixels, 19 differ (mostly the same name reused for
other art between 2018 and the JP final: Av_Title1 POINT/POUCH, Hs_Bonus_Medal_Logo, Colosseum_ClearMark CLEAR!/OBTAINED,
MyEmblem_Title BOOST/BOOSTERS, PvP_SPGauge ABILITY/SPECIAL). Of our generated textures the WW copy differs for 15, e.g.
`Av_Guiltbonus` (ours a blank plate, WW the «NOVA» plate), `PetInfo_LvUp_JTxt1` (ours empty, WW «New!»), `Guiltburst_but02`,
`Guiltburst_eff02/03`, `Sf_But_21/22`, `QuestBut6/7_Title` (WW English PVE/PVP 196x80, ours 368x90). The I-339 stand-ins:
`World_Ico7A/7B/8A/8B`, `Cursor_Anim_MedalSell`, `MedalSelectAnimation` are in the pack only as the 2016 package copies
(placeholders / known): nothing new. Not wired: which revision a layout expects decides (decision + bench).
