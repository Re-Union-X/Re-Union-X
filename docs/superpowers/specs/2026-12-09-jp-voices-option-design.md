# Japanese voices in special attacks (optional) — design

User request 09-12-2026, approved in chat the same day.

## Intent

The worldwide game played the medal special attacks without voice lines; the Japanese game had voice lines in some of them.
Testers may want them: an app setting, **off by default** (the original WW experience), turns the Japanese voice lines on.
Only the medal special attacks (not enemies, scenes or Supernova).

## Facts (bench spikes 09-12-2026, HANDOFF «09-12 late night»)

- 61 special-attack motions (`lwf/burst/motion/abl_<motionId>`) of the served burst table have, in JP 4.3.1, sound events
  the WW animation lacks (the voice lines); the JP voice AKBs exist for all of them (3 call sounds by name:
  10655 / 10656 / 10686, resolved by jp_sound_effects.py like every named sound).
- The client picks the animation by the served burst row `motionId`, loads `lwf/burst/motion/abl_<id>/abl_<id>.lwf` and the
  textures by the names written in the LWF (the original `abl_<orig>_<hex>.png`): a JP copy under a new id works (spike 3:
  `abl_31226`, SN++ Illustrated Xemnas voice heard, animation complete).
- Switching resources per toggle does not work cleanly (an index-only version is refused with «Save error»; data pieces per
  toggle break the next update): the toggle must not touch the resources.

## Approaches

- A. Toggle by resource versions: works once, but every toggle consumes a revision and the next package's index no longer
  matches the device stream. Rejected.
- B. Native game patch muting the voice sounds: no download, but a new native patch and an id list inside it. Not needed.
- **C (chosen, user idea «a variable like the free AP option»)**: the resources always carry a JP copy of each voiced motion
  under `motionId + 20000`; with `KHUX_JP_VOICES=1` the server serves those burst rows with the copy's `motionId`. The master
  revision rises when the option changes (as `apFreeRev`), so the client downloads only the master.

## Design

- `server/jp_voice_motions.json`: the voiced motion ids (from a private audit of JP 4.3.1 vs the WW 2018 records).
- `server/jp-voices.js`: `JP_VOICE_OFFSET = 20000`, the list, `servedBurstRows(rows, on)`.
- server.js: `KHUX_JP_VOICES`, served `burst` rows remapped, `player.jpVoiceSig / jpVoiceRev` in the master revision.
- Notices: one line beside the free AP refill line, `{not original}`.
- Resources: `recon/tools/jp_voice_motions.py` writes `stage_gen/files/lwf/burst/motion/abl_<id+20000>/` from the latest
  JP 4.3.1 revision of `abl_<id>` (LWF renamed, textures with their own names), in build-resources.ps1 before
  jp_sound_effects.py (adds the voice AKBs) and btf_fix.py (textures).
- App (private companion repo): Settings switch «Japanese voices in special attacks», off by default, `KHUX_JP_VOICES`.

## Non-goals

Enemy / scene / Supernova voices; changing the WW animations themselves.
