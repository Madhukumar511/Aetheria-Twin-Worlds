# AETHERIA — audio

## What ships in the browser

A synthesized WebAudio state machine in `assets/js/rendering.js`
(`window.AETHERIA_AUDIO`). No audio files are shipped and **ACE-Step
did not generate anything in this build**.

States: `menu`, `frontier`, `city`, `car`, `sky`, `combat`, `boss`,
`victory`. Each state has its own gain bus into the music gain into
the master gain; switching crossfades bus gains. A lookahead
scheduler (180 ms) schedules pads, bass, pluck/arp and noise drums
only for the active state (plus the fading previous state). State is
derived from gameplay every 450 ms (started/skydiving/driving/boss/
sword-near-boss/Nova-or-city/frontier) with manual hold periods after
explicit transitions. Victory/boss/nugget stings temporarily take
over, then hand back. Menu cannot autoplay before a user gesture:
Play click initializes audio, briefly sets `menu`, then `frontier`.

Controls: Sound toggle (M / menu button) and Volume slider in the
menu, both wired to `AETHERIA_AUDIO.setMuted/setVolume`.

## ACE-Step prompts / specs (for the native pass)

Generate loopable 48 kHz WAV/OGG, seamless loop points, −14 LUFS
integrated, no vocals unless noted, then drop files beside the game
and swap the scheduler voices for buffer sources per state:

- menu: "sparse frontier piano and warm analog pad, distant wind,
  hopeful western dawn, 72 BPM, instrumental, seamless loop"
- frontier: "acoustic guitar fingerpicking, soft strings, harmonica
  phrases, open plains western, 84 BPM, instrumental loop"
- city: "neon synthwave arpeggio, analog bass, gated drums, rainy
  night city, 102 BPM, instrumental loop"
- car: "driving synth-rock, palm-muted guitar, four-on-floor kick,
  coastal highway energy, 124 BPM, instrumental loop"
- sky: "airy ambient pads, high strings, wind noise swells, freefall
  wonder, 66 BPM, instrumental loop"
- combat: "taiko and frame drums, low strings ostinato, sword-fight
  tension, 132 BPM, instrumental loop"
- boss: "dark orchestral brass, choir hits, volcanic percussion,
  giant boss theme, 96 BPM, instrumental loop"
- victory sting: "short triumphant brass and choir sting, gold
  shimmer, 4 seconds, one-shot"

Until those files exist and are measured in-game, the honest label
is: synthesized browser audio, ACE-Step plan only.
