# Japanese Voices Option Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** an app setting (off by default) that makes the medal special attacks play their Japanese voice lines.

**Architecture:** the resources carry a JP copy of each voiced special-attack motion under `motionId + 20000`; the server,
with `KHUX_JP_VOICES=1`, serves the burst rows with the copy's `motionId` and raises the master revision when the option
changes (like the free AP refill option).

**Tech Stack:** Node server (server/), Python resource tools (recon/tools/), PowerShell build (tools/ldplayer/session),
Java companion app (private repo Re-Union-X-App).

**Spec:** docs/superpowers/specs/2026-12-09-jp-voices-option-design.md

## Global Constraints

- Off by default: without `KHUX_JP_VOICES=1` the served burst table is byte-for-byte the master's.
- `JP_VOICE_OFFSET = 20000`; a copy id must not be a motion id of the served burst table nor an existing resource folder.
- The master revision never falls; it rises once per session whose option differs from the previous session.
- Public repo: no JP / SE files, only ids and code; the audit script and its data stay private (tmp/).
- Docs and commits in English; Notices mark the option `{not original}`.

## Review Focus

- A burst row whose `motionId` is not in the list: unchanged with the option on.
- Option toggled on then off: revision rises twice and the rows are the WW ones again.
- A voiced motion missing in JP 4.3.1 at build time: the build stops (never a silent half list).
- Save files without `jpVoiceSig` (all existing saves): option off = no revision change.
- `motionId` 0 rows: never remapped.

---

### Task 1: voiced motion list + server module

**Files:**
- Create: `server/jp_voice_motions.json`, `server/jp-voices.js`, `server/test-jp-voices.js`

**Interfaces:**
- Produces: `JP_VOICE_OFFSET` (20000), `MOTIONS` (number[]), `copyId(m) -> m + 20000`,
  `servedBurstRows(rows, on) -> rows` (on: new row objects with `motionId: copyId` for listed ids; off: the same array).

- [ ] Step 1: private audit (tmp/xemnas_voice/voices.py, also the `eff_` effect LWFs) writes the sorted motion ids to
  `server/jp_voice_motions.json` (`{"note": "...", "motions": [...]}`); expected 61 motions, effects 0 (else add them to the spec).
- [ ] Step 2: write `test-jp-voices.js`: `module_off_identity` (same array), `module_on_remaps` (11226 -> 31226, unlisted and
  0 unchanged, input not mutated), `list_sane` (61 ids, sorted, unique, every copy id absent from the master burst motion ids).
- [ ] Step 3: run, expect FAIL (module missing). Step 4: implement `jp-voices.js`. Step 5: run, expect all ok. Commit.

### Task 2: server option, revision, Notice

**Files:** Modify `server/server.js` (servedMasterRowsBase, masterRevisionNow, startSession, `_test` exports),
`server/routes-info-album.js` (Differences line beside the AP refill line); Test `server/test-jp-voices.js`.

- [ ] Step 1: tests `served_burst_on` (env `KHUX_JP_VOICES=1`: served row 3002060 motionId 31226) and
  `revision_rises_on_toggle` (`jpVoiceSession(true)` then `(false)`: `jpVoiceRev` 1 then 2; repeated same value: no change;
  fresh save + off: 0) and `notice_line` (Differences text mentions «Japanese voice lines» and `{not original}`).
- [ ] Step 2: FAIL. Step 3: implement (`JP_VOICES = process.env.KHUX_JP_VOICES === '1'`; `jpVoiceSession(on)` like
  `freeApSession`; `+ (player.jpVoiceRev || 0)` in masterRevisionNow; call in startSession). Step 4: PASS + test-free-ap.js
  + the suite. Commit.

### Task 3: resource copies

**Files:** Create `recon/tools/jp_voice_motions.py`, `recon/tools/test_jp_voice_motions.py`; Modify
`tools/ldplayer/session/build-resources.ps1` (call before jp_sound_effects.py).

- [ ] Step 1: test on a temp JP tree: copies `abl_11226` (latest revision of each file) to `abl_31226/abl_31226.lwf` +
  textures with their own names; a listed id missing in JP -> exit code 1; reruns identical (no rewrite when same bytes).
- [ ] Step 2: FAIL. Step 3: implement (`--out <stage_gen/files>`, list from server/jp_voice_motions.json, JP root from
  private_tools.local_path('jp_data'), latest revision as jp_sound_effects.latest). Step 4: PASS. Commit.
- [ ] Step 5: build-resources -Append (version 277), check every `abl_<id+20000>` folder and every voice AKB in the build
  (jp_sound_effects report), install on the bench.

### Task 4: app setting (private repo)

**Files:** `app/java/org/reunionx/host/Settings.java` (`jpVoices()` / `setJpVoices`), `MainActivity.java` (switch under the
AP refill one: «Japanese voices in special attacks», detail «Medal special attacks play their Japanese voice lines, as in
the Japanese game. Off: no voices, as in the worldwide game. From the next Play.»), `ServerService.java`
(`setenv("KHUX_JP_VOICES", ...)`), app version 0.2.16; existing app tests green; APK build.

### Task 5: bench and release

- [ ] Bench with the server started with `KHUX_JP_VOICES=1` then without: the user listens to 3+ medals (Xemnas SN++,
  one `player_se_` motion 10655/10686, one more), no crash.
- [ ] Final whole-branch review; HANDOFF; tester pkg (`-Revision 473`) + app 0.2.16 when the user asks.
