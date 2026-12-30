# AETHERIA — facial / dialogue

## What ships in the browser

- Subtitles (`#subtitle` in `index.html`, `showSubtitle` in
  `state.js`): speaker name + line, duration from word count
  (3.2–9 s), used for NPC talk, Wade/Nova switch lines, boss wake/
  death, start and victory lines.
- NPC viseme fallback (`animation.js` townsfolk loop): while an
  NPC's subtitle is up, its jaw and lips meshes move with a
  deterministic pseudo-phoneme pattern derived from elapsed time
  and the line's characters; base pose is restored when done.
  NPC rigs expose `jaw`/`lips` with stored base Y/scale
  (`characters.js`).

## What does not ship, honestly

**Audio2Face was not used.** Wade and Nova are single-mesh unrigged
imageto3d GLBs: no skeleton, no facial rig, no blendshapes/morph
targets, so there is nothing for Audio2Face (or any facial solver)
to drive in the browser build. Wade/Nova dialogue is subtitle-only.

## Audio2Face route (native / future)

1. In Blender, add morph targets to Wade/Nova (jawOpen, mouthWide,
   mouthRound, browUp, eyeBlink) or retopologize the head onto a
   facial rig with matching topology.
2. Record/generate dialogue WAVs, run Audio2Face to solve blendshape
   weights, export as glTF morph-target animation or JSON weight
   curves.
3. In Unreal (separate package) drive the morphs from the solved
   curves; in the browser, apply the same curves to
   `mesh.morphTargetInfluences` in the subtitle window.
4. Keep subtitles regardless — accessibility and muted play.
