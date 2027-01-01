# Graph Report - VITRA  (2027-01-01)

## Corpus Check
- 121 files · ~244,336 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .xml 12, (none) 3, .iss 1)

## Summary
- 2179 nodes · 4944 edges · 89 communities (69 shown, 20 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 99 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5556fbb5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- music.mjs
- createEngine
- glass-toast.tsx
- model.ts
- glass-menu.tsx
- glass-slide-to-confirm.tsx
- dom-snapshot.ts
- glass-carousel.tsx
- clamp
- lyrics.ts
- music.rs
- MusicIntro.tsx
- createMorph
- duet.ts
- glass-date-reel.tsx
- index.ts
- duet.mjs
- Track
- RangeSlider.tsx
- SongText.tsx
- glass-wave-model.ts
- glass-popup.tsx
- Widgets.tsx
- volume.rs
- desktop.rs
- useDuet.ts
- media.ts
- PlayerActivity
- artwork.ts
- playlist.rs
- Music.tsx
- glass-accordion.tsx
- Плеер
- runtime.ts
- MiniPlayer
- main.rs
- glass-dialog.tsx
- .onStart
- WaveRenderer
- glass-sweep.ts
- glass-search.tsx
- Player
- DeviceTest.java
- warmSweep
- sweepPage
- displays.rs
- package.json
- createRuntime
- glass-counter.tsx
- glass-input.tsx
- files.rs
- DesktopNote.tsx
- compilerOptions
- turnBehindWave
- glass-action-button.tsx
- note_editor.rs
- glass-wave-renderer.ts
- glass-layer.tsx
- RangeSlider
- vocalMetadata.ts
- LyricsPicker.tsx
- followGlass
- devDependencies
- bindPills
- bindTiles
- run
- @tailwindcss/vite
- refractionMap.ts
- GlassEngine
- draw.ts
- Icon.tsx
- .onPointerDown
- Control
- scripts
- onFrames
- Steps
- vitra-queue.js
- bezier
- AGENTS.md
- vitra

## God Nodes (most connected - your core abstractions)
1. `createEngine()` - 65 edges
2. `Player()` - 61 edges
3. `react` - 52 edges
4. `clamp()` - 43 edges
5. `turnBehindWave()` - 36 edges
6. `GlassLayer()` - 34 edges
7. `LiquidGlass()` - 32 edges
8. `getGlassEngine()` - 31 edges
9. `Track` - 29 edges
10. `createMorph()` - 29 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `Player()`  [EXTRACTED]
  player-android/ui/player.tsx → src/Music.tsx
- `App()` --calls--> `invoke()`  [EXTRACTED]
  player-android/ui/player.tsx → src/playerPlatform.ts
- `match()` --calls--> `layout()`  [EXTRACTED]
  tests/duet.mjs → src/duet.ts
- `App()` --calls--> `useConfig()`  [EXTRACTED]
  player-android/ui/player.tsx → src/model.ts
- `drag()` --calls--> `cursor()`  [EXTRACTED]
  src-tauri/src/main.rs → src-tauri/src/displays.rs

## Import Cycles
- None detected.

## Communities (89 total, 20 thin omitted)

### Community 0 - "music.mjs"
Cohesion: 0.06
Nodes (43): playwright-core, button(), errors, external, menu(), motion, tap(), displays (+35 more)

### Community 1 - "createEngine"
Cohesion: 0.07
Nodes (58): cohesionSoftness(), createEngine(), aimOf(), backSkipOf(), coast(), cohere(), compile(), draw() (+50 more)

### Community 2 - "glass-toast.tsx"
Cohesion: 0.05
Nodes (47): canGather(), ease(), Field, fieldOf(), Frame, GATHER, GatherOptions, gatherPage() (+39 more)

### Community 3 - "model.ts"
Cohesion: 0.07
Nodes (48): @tauri-apps/api@^2, App(), @tauri-apps/api, colors, Edit, Inspector(), preparePlayerSwitches(), Slider() (+40 more)

### Community 4 - "glass-menu.tsx"
Cohesion: 0.05
Nodes (41): GlassTempo, GlassDropdownMenu(), GlassDropdownMenuContent(), GlassDropdownMenuContentProps, GlassDropdownMenuItemProps, GlassDropdownMenuProps, GlassDropdownMenuTrigger(), GlassDropdownMenuTriggerProps (+33 more)

### Community 5 - "glass-slide-to-confirm.tsx"
Cohesion: 0.06
Nodes (48): drawAround(), drawDom(), getGlassEngine(), GlassView, lerp(), mixRgb(), Rgb, rgbCss() (+40 more)

### Community 6 - "dom-snapshot.ts"
Cohesion: 0.07
Nodes (51): along(), BackgroundImage, blurBackdrop(), Box, clearOf(), clipShape(), copies, CORNERS (+43 more)

### Community 7 - "glass-carousel.tsx"
Cohesion: 0.06
Nodes (46): BUD, GlassButton(), content(), Arrival, Arrives(), BEND_UNIFORMS, Bent, Blur() (+38 more)

### Community 8 - "clamp"
Cohesion: 0.06
Nodes (28): clamp(), shineOf(), smooth(), stepItems(), Anchor, lensFor(), box(), paint() (+20 more)

### Community 9 - "lyrics.ts"
Cohesion: 0.10
Nodes (46): artistKey(), bestMatch(), catalogSong(), clean(), Cue, extract(), fetchLyrics(), findRecordings() (+38 more)

### Community 10 - "music.rs"
Cohesion: 0.08
Nodes (24): checked_session(), current(), deezer_covers(), deezer_metadata(), elapsed_since(), media_action(), media_art(), media_state() (+16 more)

### Community 11 - "MusicIntro.tsx"
Cohesion: 0.08
Nodes (38): LiquidGlass(), excerpt(), LyricsChoices, LyricsSetup, modes, PreviewSong, sample, afterSave (+30 more)

### Community 12 - "createMorph"
Cohesion: 0.10
Nodes (39): createMorph(), carry(), dirty(), glowTune(), isOpen(), light(), listOf(), maxScale() (+31 more)

### Community 13 - "duet.ts"
Cohesion: 0.10
Nodes (40): artistNames(), candidate(), arrange(), compare(), creditsForSong(), DuetInput, identity(), layout() (+32 more)

### Community 14 - "glass-date-reel.tsx"
Cohesion: 0.09
Nodes (29): rubberBand(), Spring, compose(), DATE_REEL, DateInputProps, daysIn(), fade(), GlassDateReel() (+21 more)

### Community 15 - "index.ts"
Cohesion: 0.08
Nodes (35): react, fallback, GlassButtonProps, GlassButtonSize, Bar, bodies, fallback, Frame() (+27 more)

### Community 16 - "duet.mjs"
Cohesion: 0.05
Nodes (40): answer, band, base, call, callPlan, conflicting, cues, duo (+32 more)

### Community 18 - "RangeSlider.tsx"
Cohesion: 0.09
Nodes (30): boxSizes, Checkbox(), CheckboxProps, MARGIN, useGlassCap(), scaleOptics(), GlassOptics, HOVER_X (+22 more)

### Community 19 - "SongText.tsx"
Cohesion: 0.08
Nodes (31): RecordingInfo, Playback, cache(), cachedEntry(), CurrentWords(), DuetProps, Entry, Lines (+23 more)

### Community 20 - "glass-wave-model.ts"
Cohesion: 0.07
Nodes (32): Appearance, bezierEase(), curve, duration(), EASING, frontEasing(), LIGHT, LIGHT_PALETTES (+24 more)

### Community 21 - "glass-popup.tsx"
Cohesion: 0.08
Nodes (30): COHESION, DROP_NAMES, GlassLens, GLOW, GLOW_BRIEF, GLOW_SMALL, GOOEY, isVisibleColor() (+22 more)

### Community 22 - "Widgets.tsx"
Cohesion: 0.12
Nodes (26): GlassCard(), NoteText(), Box, Display, playerFont(), useNote(), useNow(), Widget (+18 more)

### Community 24 - "volume.rs"
Cohesion: 0.10
Nodes (9): apply(), Channel, identify_player(), Level, matches_exe(), matches_process(), private_volume_round_trip(), Route (+1 more)

### Community 25 - "desktop.rs"
Cohesion: 0.12
Nodes (14): Counters, host(), memory(), Network, network(), parent(), place(), read_wallpaper() (+6 more)

### Community 26 - "useDuet.ts"
Cohesion: 0.15
Nodes (26): voice(), DuetEditor, lineAt(), Sheet, cacheKey(), Lyrics, read(), save() (+18 more)

### Community 27 - "media.ts"
Cohesion: 0.12
Nodes (24): demo, matchesEntry(), openPlayer(), playbackClock(), playbackHistory(), observe(), position(), sameTrack() (+16 more)

### Community 28 - "PlayerActivity"
Cohesion: 0.09
Nodes (5): PlayerActivity, Bridge, LocalOnly, WebView.VisualStateCallback, WebChromeClient

### Community 29 - "artwork.ts"
Cohesion: 0.14
Nodes (29): albumKey(), apple(), Art, catalogMini(), decode(), deezer(), download(), matches() (+21 more)

### Community 30 - "playlist.rs"
Cohesion: 0.11
Nodes (8): across_widget_player_and_back(), Bridge, History, only_a_fresh_matching_spotify_queue(), Queue, song(), Spotify, Track

### Community 31 - "Music.tsx"
Cohesion: 0.11
Nodes (26): StaticGlass, bevelMap(), Props, Refraction, shapes, Surface, Tag, Action (+18 more)

### Community 32 - "glass-accordion.tsx"
Cohesion: 0.07
Nodes (24): DAMPING, DARK, Entry, Glass, GlassAccordionContentProps, GlassAccordionControlProps, GlassAccordionItem(), GlassAccordionItemProps (+16 more)

### Community 33 - "Плеер"
Cohesion: 0.07
Nodes (25): VITRA Плеер для Android, Особенности Android, Первое включение, Сборка и проверки, Управление, Duet Mode, VITRA, Данные (+17 more)

### Community 34 - "runtime.ts"
Cohesion: 0.10
Nodes (18): getGlassRuntime(), GlassViewHandle, GlassViewSpec, GlassViewStats, QUAD, setVec3(), UNIFORMS, Vec2 (+10 more)

### Community 36 - "main.rs"
Cohesion: 0.19
Nodes (15): pin_player(), change(), drag(), gallery(), IDS, launch(), load(), main() (+7 more)

### Community 37 - "glass-dialog.tsx"
Cohesion: 0.08
Nodes (18): CARD_OPTICS, DARK, fallback, GlassCardProps, ALERT, DIALOG, GlassDialogCloseProps, GlassDialogContent() (+10 more)

### Community 39 - "WaveRenderer"
Cohesion: 0.16
Nodes (4): Front, WaveStyle, pixelSize(), WaveRenderer

### Community 40 - "glass-sweep.ts"
Cohesion: 0.11
Nodes (22): leanPage(), AT_ONCE, Band, blend(), FROM, INPUT, leanAround(), paletteOf() (+14 more)

### Community 41 - "glass-search.tsx"
Cohesion: 0.10
Nodes (16): fallback, FLOW_MASK, fold(), GlassSearch(), onKeyDown(), pick(), GlassSearchItem, GlassSearchLayer (+8 more)

### Community 42 - "Player"
Cohesion: 0.11
Nodes (13): ArtworkDialog(), Keyboard(), Player(), closeMenu(), closePlaylist(), find(), listKey(), repeatIntro() (+5 more)

### Community 44 - "warmSweep"
Cohesion: 0.13
Nodes (19): run(), change(), current(), fail(), land(), warmLean(), bandOf(), bringCss() (+11 more)

### Community 45 - "sweepPage"
Cohesion: 0.13
Nodes (17): ease(), handOn(), onClick(), stop(), land(), rename(), sinking(), sweepPage() (+9 more)

### Community 46 - "displays.rs"
Cohesion: 0.20
Nodes (11): clamp_and_center_on_destination(), cross_dpi_and_back(), cursor(), detect(), device_id(), Display, dragged(), legacy_and_disconnected() (+3 more)

### Community 47 - "package.json"
Cohesion: 0.12
Nodes (20): dependencies, @fontsource/rubik@^5.3.1, @fontsource-variable/manrope@^5.2.0, lucide-react@^0.562.0, react@^19.2.0, react-dom@^19.2.0, react-markdown@^10.1.0, @ui-sdk/core@0.1.0-beta.13 (+12 more)

### Community 48 - "createRuntime"
Cohesion: 0.17
Nodes (15): createRuntime(), aimLight(), key(), pointerLight(), present(), render(), resizeLayers(), setUp() (+7 more)

### Community 49 - "glass-counter.tsx"
Cohesion: 0.16
Nodes (19): bezier(), buildColumns(), Column, ease, GlassCounter(), GlassCounterProps, isDigit(), Land (+11 more)

### Community 50 - "glass-input.tsx"
Cohesion: 0.13
Nodes (16): Cross(), ErrorPill(), fallback, GlassInput(), GlassInputError(), GlassInputErrorProps, GlassInputProps, GlassInputSize (+8 more)

### Community 51 - "files.rs"
Cohesion: 0.22
Nodes (10): list_notes(), note(), notes_dir(), open_folder(), read_note(), Result, save(), startup() (+2 more)

### Community 52 - "DesktopNote.tsx"
Cohesion: 0.18
Nodes (18): Editor(), focus(), load(), refresh(), save(), DesktopNote(), begin(), closeEditor() (+10 more)

### Community 53 - "compilerOptions"
Cohesion: 0.11
Nodes (17): extends, include, compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module (+9 more)

### Community 54 - "turnBehindWave"
Cohesion: 0.19
Nodes (16): onLight(), after(), turnBehindWave(), after(), ahead(), alone(), finish(), giveBack() (+8 more)

### Community 55 - "glass-action-button.tsx"
Cohesion: 0.13
Nodes (15): Arrow(), BEND, Check(), fallback, GlassActionButton(), GlassActionButtonProps, GlassActionState, GlassActionSweep (+7 more)

### Community 56 - "note_editor.rs"
Cohesion: 0.16
Nodes (7): err(), close_note_editor(), EDITOR, focus(), note_editor_ready(), open_note_editor(), WIDGET

### Community 58 - "glass-wave-renderer.ts"
Cohesion: 0.13
Nodes (12): COVER_ZONE, LUMPS, oklab(), compile(), DotBuffer, FrameOptions, program(), RendererOptions (+4 more)

### Community 59 - "glass-layer.tsx"
Cohesion: 0.15
Nodes (14): DESIGN_HEIGHT, onGlassTempo(), PULL, TEMPO_CSS, tempoOf(), followed, GLASS_CSS, GlassLayerProps (+6 more)

### Community 60 - "RangeSlider"
Cohesion: 0.29
Nodes (13): pressedLens(), saturate(), RangeSlider(), glassCenter(), localX(), onPointerDown(), onPointerMove(), setFraction() (+5 more)

### Community 61 - "vocalMetadata.ts"
Cohesion: 0.20
Nodes (11): Part, align(), empty(), evidence(), Match, near(), collaborators, Contributor (+3 more)

### Community 62 - "LyricsPicker.tsx"
Cohesion: 0.21
Nodes (11): lucide-react, fetchPlain(), LyricsPriority, Recording, Song, clock(), kind, LyricsPicker() (+3 more)

### Community 63 - "followGlass"
Cohesion: 0.23
Nodes (12): turn(), go(), followGlass(), refreshGlass(), capture(), cx(), cy(), move (+4 more)

### Community 64 - "devDependencies"
Cohesion: 0.17
Nodes (12): devDependencies, playwright-core@^1.56.0, tailwindcss@^4.1.0, @tauri-apps/cli@^2, @types/react@^19.2.0, @types/react-dom@^19.2.0, typescript@~5.9.3, tailwindcss (+4 more)

### Community 65 - "bindPills"
Cohesion: 0.25
Nodes (9): bindPills(), aim(), part(), write(), EASE, follow(), head(), tween() (+1 more)

### Community 66 - "bindTiles"
Cohesion: 0.25
Nodes (10): bindTiles(), aim(), hostsOf(), panelOf(), write(), GlassAccordion(), px(), spring() (+2 more)

### Community 67 - "run"
Cohesion: 0.24
Nodes (4): Apartment, Mixer, Request, run()

### Community 68 - "@tailwindcss/vite"
Cohesion: 0.32
Nodes (6): @tailwindcss/vite@^4.1.0, vite@^7.2.0, @vitejs/plugin-react@^5.1.0, @tailwindcss/vite, vite, @vitejs/plugin-react

### Community 69 - "refractionMap.ts"
Cohesion: 0.36
Nodes (7): createRefractionMap(), GlassShape, glassShapes, RefractionMap, sdBox(), sdEllipse(), smoothstep()

### Community 71 - "draw.ts"
Cohesion: 0.38
Nodes (5): drawLabel(), drawTrack(), fontFamily(), pathCache, roundRect()

### Community 72 - "Icon.tsx"
Cohesion: 0.33
Nodes (5): Icon(), IconName, iconNames, IconProps, iconShapes

### Community 73 - ".onPointerDown"
Cohesion: 0.53
Nodes (4): feedback(), end(), hold(), move()

### Community 74 - "Control"
Cohesion: 0.60
Nodes (5): Control(), GlassAccordionClose(), GlassAccordionNext(), GlassAccordionPrevious(), icon()

### Community 75 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, build, dev, tauri

## Knowledge Gaps
- **1 isolated node(s):** `vitra`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 772 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `index.ts` to `glass-toast.tsx`, `model.ts`, `glass-menu.tsx`, `glass-slide-to-confirm.tsx`, `glass-carousel.tsx`, `clamp`, `MusicIntro.tsx`, `glass-date-reel.tsx`, `RangeSlider.tsx`, `SongText.tsx`, `glass-popup.tsx`, `Widgets.tsx`, `useDuet.ts`, `media.ts`, `artwork.ts`, `Music.tsx`, `glass-accordion.tsx`, `runtime.ts`, `glass-dialog.tsx`, `glass-search.tsx`, `package.json`, `glass-counter.tsx`, `glass-input.tsx`, `DesktopNote.tsx`, `glass-action-button.tsx`, `glass-layer.tsx`, `LyricsPicker.tsx`, `followGlass`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Player()` (e.g. with `preparePlayerSwitches()` and `report()`) actually correct?**
  _`Player()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `vitra` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `music.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.0553116769095698 - nodes in this community are weakly interconnected._
- **Why does `getGlassEngine()` connect `glass-slide-to-confirm.tsx` to `createEngine`, `glass-toast.tsx`, `glass-carousel.tsx`, `clamp`, `createMorph`, `glass-popup.tsx`, `glass-accordion.tsx`, `glass-sweep.ts`, `glass-search.tsx`, `warmSweep`, `sweepPage`, `glass-layer.tsx`, `followGlass`, `onFrames`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `turnBehindWave()` (e.g. with `.clear()` and `.render()`) actually correct?**
  _`turnBehindWave()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `createEngine` be split into smaller, more focused modules?**
  _Cohesion score 0.06806526806526807 - nodes in this community are weakly interconnected._