# Graph Report - Виджеты  (2027-01-02)

## Corpus Check
- 132 files · ~256,459 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .xml 12, (none) 3, .iss 1)

## Summary
- 2414 nodes · 5440 edges · 99 communities (76 shown, 23 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 103 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4bb6b2f3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- music.mjs
- createEngine
- glass-toast.tsx
- model.ts
- glass-menu.tsx
- glass-layer.tsx
- dom-snapshot.ts
- glass-carousel.tsx
- Volume.tsx
- lyrics.ts
- music.rs
- MusicIntro.tsx
- createMorph
- duet.worker.ts
- glass-date-reel.tsx
- index.ts
- duet.mjs
- Track
- RangeSlider.tsx
- SongText.tsx
- glass-wave-model.ts
- glass-popup.tsx
- Prism.tsx
- volume.rs
- desktop.rs
- useDuet.ts
- media.ts
- PlayerActivity
- artwork.ts
- playlist.rs
- musicbrainz.rs
- glass-accordion.tsx
- Плеер
- react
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
- Widgets.tsx
- compilerOptions
- turnBehindWave
- glass-action-button.tsx
- note_editor.rs
- glass-wave-renderer.ts
- Music.tsx
- RangeSlider
- musicBrainzCredits.ts
- glass-menu.tsx
- duet-evidence.mjs
- clamp
- bindPills
- bindTiles
- .adjust
- report
- refractionMap.ts
- spotify-queue.mjs
- draw.ts
- Icon.tsx
- musicbrainz-credits.mjs
- Control
- AppHandle
- onFrames
- Steps
- vitra-queue.js
- bezier
- AGENTS.md
- vitra
- glass-layer.tsx
- followGlass
- GlassEngine
- .observe
- request
- Spotify
- GlassView
- media_state
- Controller

## God Nodes (most connected - your core abstractions)
1. `createEngine()` - 65 edges
2. `Player()` - 60 edges
3. `react` - 52 edges
4. `clamp()` - 43 edges
5. `nameKey()` - 38 edges
6. `turnBehindWave()` - 36 edges
7. `GlassLayer()` - 34 edges
8. `LiquidGlass()` - 32 edges
9. `getGlassEngine()` - 31 edges
10. `Track` - 29 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `Player()`  [EXTRACTED]
  player-android/ui/player.tsx → src/Music.tsx
- `App()` --calls--> `invoke()`  [EXTRACTED]
  player-android/ui/player.tsx → src/playerPlatform.ts
- `match()` --calls--> `layout()`  [EXTRACTED]
  tests/duet.mjs → src/duet.ts
- `testReply()` --calls--> `createMusicBrainzProvider()`  [EXTRACTED]
  tests/musicbrainz-credits.mjs → src/musicBrainzCredits.ts
- `mock()` --calls--> `createMusicBrainzProvider()`  [EXTRACTED]
  tests/musicbrainz-provider.mjs → src/musicBrainzCredits.ts

## Import Cycles
- None detected.

## Communities (99 total, 23 thin omitted)

### Community 0 - "music.mjs"
Cohesion: 0.05
Nodes (49): playwright-core, button(), errors, external, menu(), motion, tap(), displays (+41 more)

### Community 1 - "createEngine"
Cohesion: 0.07
Nodes (51): createEngine(), aimOf(), backSkipOf(), coast(), compile(), draw(), filters(), flash() (+43 more)

### Community 2 - "glass-toast.tsx"
Cohesion: 0.05
Nodes (47): canGather(), ease(), Field, fieldOf(), Frame, GATHER, GatherOptions, gatherPage() (+39 more)

### Community 3 - "model.ts"
Cohesion: 0.07
Nodes (45): App(), Inspector(), Toggle(), App(), Background(), backgrounds, Desktop(), Gallery() (+37 more)

### Community 4 - "glass-menu.tsx"
Cohesion: 0.08
Nodes (31): GlassTempo, GlassDropdownMenu(), GlassDropdownMenuContent(), GlassDropdownMenuContentProps, GlassDropdownMenuItemProps, GlassDropdownMenuProps, GlassDropdownMenuTrigger(), GlassDropdownMenuTriggerProps (+23 more)

### Community 5 - "glass-layer.tsx"
Cohesion: 0.08
Nodes (48): drawAround(), drawDom(), getGlassEngine(), lerp(), mixRgb(), Rgb, rgbCss(), SPRINGS (+40 more)

### Community 6 - "dom-snapshot.ts"
Cohesion: 0.07
Nodes (51): along(), BackgroundImage, blurBackdrop(), Box, clearOf(), clipShape(), copies, CORNERS (+43 more)

### Community 7 - "glass-carousel.tsx"
Cohesion: 0.06
Nodes (46): BUD, GlassButton(), content(), Arrival, Arrives(), BEND_UNIFORMS, Bent, Blur() (+38 more)

### Community 8 - "Volume.tsx"
Cohesion: 0.11
Nodes (11): feedback(), useMorphPress(), end(), hold(), move(), Level, Mode, Speaker() (+3 more)

### Community 9 - "lyrics.ts"
Cohesion: 0.08
Nodes (58): artistKey(), catalogSong(), clean(), Cue, extract(), fetchLyrics(), fetchPlain(), findRecordings() (+50 more)

### Community 10 - "music.rs"
Cohesion: 0.11
Nodes (10): Apartment, deezer_covers(), deezer_metadata(), open_link(), open_streaming_service(), search_deezer(), service_links(), Sessions (+2 more)

### Community 11 - "MusicIntro.tsx"
Cohesion: 0.09
Nodes (35): StaticGlass, bevelMap(), LiquidGlass(), Props, Refraction, shapes, Surface, Tag (+27 more)

### Community 12 - "createMorph"
Cohesion: 0.11
Nodes (37): createMorph(), carry(), dirty(), glowTune(), isOpen(), light(), listOf(), maxScale() (+29 more)

### Community 13 - "duet.worker.ts"
Cohesion: 0.09
Nodes (44): clean(), isSpotifyCatalogUri(), trustedSpotifySong(), validName(), artistNames(), candidate(), compare(), allowUnknown() (+36 more)

### Community 14 - "glass-date-reel.tsx"
Cohesion: 0.10
Nodes (28): rubberBand(), compose(), DATE_REEL, DateInputProps, daysIn(), fade(), GlassDateReel(), render() (+20 more)

### Community 15 - "index.ts"
Cohesion: 0.07
Nodes (34): QUICK, setGlassTempo(), Bar, bodies, fallback, Frame(), FrameProps, gaps (+26 more)

### Community 16 - "duet.mjs"
Cohesion: 0.05
Nodes (40): answer, band, base, call, callPlan, conflicting, cues, duo (+32 more)

### Community 18 - "RangeSlider.tsx"
Cohesion: 0.10
Nodes (23): @ui-sdk/react, boxSizes, Checkbox(), CheckboxProps, MARGIN, GlassOptics, HOVER_X, HOVER_Y (+15 more)

### Community 19 - "SongText.tsx"
Cohesion: 0.09
Nodes (32): lineAt(), RecordingInfo, cache(), cachedEntry(), CurrentWords(), DuetProps, Entry, Lines (+24 more)

### Community 20 - "glass-wave-model.ts"
Cohesion: 0.07
Nodes (33): Appearance, bezierEase(), curve, defaultStyle(), duration(), EASING, frontEasing(), LIGHT (+25 more)

### Community 21 - "glass-popup.tsx"
Cohesion: 0.08
Nodes (27): COHESION, DROP_NAMES, GlassLens, GLOW, GLOW_BRIEF, GLOW_SMALL, GOOEY, isVisibleColor() (+19 more)

### Community 22 - "Prism.tsx"
Cohesion: 0.48
Nodes (5): loop(), offsets, outline(), Prism(), prismMap()

### Community 24 - "volume.rs"
Cohesion: 0.10
Nodes (6): Channel, identify_player(), matches_exe(), matches_process(), Route, sessions()

### Community 25 - "desktop.rs"
Cohesion: 0.12
Nodes (15): Counters, host(), memory(), Network, network(), parent(), pin_player(), place() (+7 more)

### Community 26 - "useDuet.ts"
Cohesion: 0.13
Nodes (31): arrange(), voice(), labelKey(), creditsForSong(), done(), DuetEditor, Sheet, musicBrainzVocalCredits() (+23 more)

### Community 27 - "media.ts"
Cohesion: 0.07
Nodes (31): SpotifyCatalogTrack, Action, demo, matchesEntry(), Media, Playback, playbackClock(), playbackHistory() (+23 more)

### Community 28 - "PlayerActivity"
Cohesion: 0.09
Nodes (5): PlayerActivity, Bridge, LocalOnly, WebView.VisualStateCallback, WebChromeClient

### Community 29 - "artwork.ts"
Cohesion: 0.06
Nodes (61): albumKey(), apple(), Art, autoCover(), CachedCover, Candidate, catalogMini(), coverDatabase() (+53 more)

### Community 30 - "playlist.rs"
Cohesion: 0.16
Nodes (14): Bridge, catalog_key(), catalog_matches(), catalog_text(), clear_catalog_fields(), current_catalog_identity_does_not_change_playback_or_neighbors(), legacy_queue_survives_invalid_or_old_catalog_fields(), NEIGHBORS (+6 more)

### Community 31 - "musicbrainz.rs"
Cohesion: 0.11
Nodes (14): Apartment, COOLDOWN, ENDPOINT, INTERVAL, lookup_url(), musicbrainz_fixed_endpoints(), phrase(), Rate (+6 more)

### Community 32 - "glass-accordion.tsx"
Cohesion: 0.07
Nodes (23): DAMPING, DARK, Entry, Glass, GlassAccordionContentProps, GlassAccordionControlProps, GlassAccordionItemProps, GlassAccordionListProps (+15 more)

### Community 33 - "Плеер"
Cohesion: 0.07
Nodes (26): VITRA Плеер для Android, Особенности Android, Первое включение, Сборка и проверки, Управление, Duet Mode, VITRA, Данные (+18 more)

### Community 34 - "react"
Cohesion: 0.09
Nodes (21): react, GlassViewHandle, GlassViewSpec, GlassViewStats, QUAD, setVec3(), UNIFORMS, Vec2 (+13 more)

### Community 36 - "main.rs"
Cohesion: 0.20
Nodes (14): change(), drag(), gallery(), IDS, launch(), load(), main(), quit() (+6 more)

### Community 37 - "glass-dialog.tsx"
Cohesion: 0.07
Nodes (22): fallback, GlassButtonProps, GlassButtonSize, sizes, CARD_OPTICS, DARK, fallback, GlassCardProps (+14 more)

### Community 39 - "WaveRenderer"
Cohesion: 0.16
Nodes (4): Front, WaveStyle, pixelSize(), WaveRenderer

### Community 40 - "glass-sweep.ts"
Cohesion: 0.11
Nodes (21): leanPage(), AT_ONCE, Band, blend(), FROM, INPUT, leanAround(), paletteOf() (+13 more)

### Community 41 - "glass-search.tsx"
Cohesion: 0.10
Nodes (17): Spring, fallback, FLOW_MASK, fold(), GlassSearch(), onKeyDown(), pick(), GlassSearchItem (+9 more)

### Community 42 - "Player"
Cohesion: 0.11
Nodes (14): afterSave, ArtworkDialog(), Keyboard(), Player(), close(), closeMenu(), closePlaylist(), find() (+6 more)

### Community 44 - "warmSweep"
Cohesion: 0.12
Nodes (19): run(), change(), current(), fail(), land(), warmLean(), bandOf(), bringCss() (+11 more)

### Community 45 - "sweepPage"
Cohesion: 0.13
Nodes (17): ease(), handOn(), onClick(), stop(), land(), rename(), sinking(), sweepPage() (+9 more)

### Community 46 - "displays.rs"
Cohesion: 0.16
Nodes (11): clamp_and_center_on_destination(), cross_dpi_and_back(), cursor(), detect(), device_id(), Display, dragged(), legacy_and_disconnected() (+3 more)

### Community 47 - "package.json"
Cohesion: 0.06
Nodes (41): dependencies, @fontsource/rubik@^5.3.1, @fontsource-variable/manrope@^5.2.0, lucide-react@^0.562.0, react@^19.2.0, react-dom@^19.2.0, react-markdown@^10.1.0, @tauri-apps/api@^2 (+33 more)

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
Cohesion: 0.19
Nodes (11): err(), list_notes(), note(), notes_dir(), open_folder(), read_note(), Result, save() (+3 more)

### Community 52 - "Widgets.tsx"
Cohesion: 0.11
Nodes (28): lucide-react, @tauri-apps/api, DesktopNote(), begin(), closeEditor(), copy(), finish(), flush() (+20 more)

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
Cohesion: 0.19
Nodes (6): close_note_editor(), EDITOR, focus(), note_editor_ready(), open_note_editor(), WIDGET

### Community 58 - "glass-wave-renderer.ts"
Cohesion: 0.14
Nodes (12): COVER_ZONE, LUMPS, oklab(), compile(), DotBuffer, FrameOptions, program(), RendererOptions (+4 more)

### Community 59 - "Music.tsx"
Cohesion: 0.12
Nodes (28): GlassCard(), GlassDialogContent(), GlassMenuSubContent(), appName(), usePlaybackTime(), Box, Display, playerFont() (+20 more)

### Community 60 - "RangeSlider"
Cohesion: 0.22
Nodes (18): useGlassCap(), scaleOptics(), pressedLens(), saturate(), stepSpring(), getGlassRuntime(), useGlassCanvas(), RangeSlider() (+10 more)

### Community 61 - "musicBrainzCredits.ts"
Cohesion: 0.10
Nodes (30): abortable(), Artist, artistMatches(), canonicalISRC(), cleanText(), createMusicBrainzProvider(), Credit, isMatch() (+22 more)

### Community 62 - "glass-menu.tsx"
Cohesion: 0.10
Nodes (9): GlassMenuCheckboxItemProps, GlassMenuContentProps, GlassMenuItemProps, GlassMenuProps, GlassMenuRadioItemProps, GlassMenuSubTriggerProps, GlassMenuTriggerProps, icon (+1 more)

### Community 63 - "duet-evidence.mjs"
Cohesion: 0.06
Nodes (30): layout(), bestMatch(), aliases, backingOnly, bareAlias, catalogue, communityPlan, communitySheet (+22 more)

### Community 64 - "clamp"
Cohesion: 0.10
Nodes (24): clamp(), cohesionSoftness(), cohere(), flashOf(), mirrorOf(), mirrorShapeOf(), nearValues(), shineOf() (+16 more)

### Community 65 - "bindPills"
Cohesion: 0.23
Nodes (10): bindPills(), aim(), part(), write(), EASE, follow(), head(), px() (+2 more)

### Community 66 - "bindTiles"
Cohesion: 0.29
Nodes (9): bindTiles(), aim(), hostsOf(), panelOf(), write(), GlassAccordion(), spring(), step() (+1 more)

### Community 67 - ".adjust"
Cohesion: 0.23
Nodes (6): apply(), Level, Mixer, private_volume_round_trip(), Request, run()

### Community 68 - "report"
Cohesion: 0.27
Nodes (12): Editor(), focus(), load(), refresh(), save(), openPlayer(), report(), openAccess() (+4 more)

### Community 69 - "refractionMap.ts"
Cohesion: 0.36
Nodes (7): createRefractionMap(), GlassShape, glassShapes, RefractionMap, sdBox(), sdEllipse(), smoothstep()

### Community 70 - "spotify-queue.mjs"
Cohesion: 0.06
Nodes (18): active, b, c, CatalogSocket, {current,previous,next}, d, e, FakeDate (+10 more)

### Community 71 - "draw.ts"
Cohesion: 0.38
Nodes (5): drawLabel(), drawTrack(), fontFamily(), pathCache, roundRect()

### Community 72 - "Icon.tsx"
Cohesion: 0.18
Nodes (10): Icon(), IconName, iconNames, IconProps, iconShapes, LENS, MARGIN, RangeSliderProps (+2 more)

### Community 73 - "musicbrainz-credits.mjs"
Cohesion: 0.11
Nodes (17): abortable, controller, detail, different, failed, featured, hold, lookups (+9 more)

### Community 74 - "Control"
Cohesion: 0.60
Nodes (5): Control(), GlassAccordionClose(), GlassAccordionNext(), GlassAccordionPrevious(), icon()

### Community 75 - "AppHandle"
Cohesion: 0.20
Nodes (10): checked_session(), current(), media_action(), media_art(), media_volume(), on_media(), open_player(), paired_queue_probe() (+2 more)

### Community 78 - "vitra-queue.js"
Cohesion: 0.47
Nodes (9): catalog(), checkedCatalog(), compatibleDuration(), connect(), localCurrent(), sameArtists(), save(), structuredLocalArtists() (+1 more)

### Community 89 - "glass-layer.tsx"
Cohesion: 0.14
Nodes (16): DESIGN_HEIGHT, onGlassTempo(), PULL, TEMPO_CSS, tempoOf(), followed, GLASS_CSS, GLASS_REVEAL (+8 more)

### Community 90 - "followGlass"
Cohesion: 0.29
Nodes (11): followGlass(), refreshGlass(), prefersReducedMotion(), capture(), cx(), cy(), move, nearby() (+3 more)

### Community 92 - ".observe"
Cohesion: 0.47
Nodes (3): across_widget_player_and_back(), eight_nearest_tracks_in_each_direction(), History

### Community 93 - "request"
Cohesion: 0.50
Nodes (5): enabled(), musicbrainz_recording(), musicbrainz_recordings(), read_metadata(), request()

### Community 96 - "media_state"
Cohesion: 0.60
Nodes (5): elapsed_since(), media_state(), playback_clock(), seconds(), timeline()

## Knowledge Gaps
- **1 isolated node(s):** `vitra`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 897 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `glass-toast.tsx`, `model.ts`, `glass-menu.tsx`, `glass-layer.tsx`, `glass-carousel.tsx`, `Volume.tsx`, `lyrics.ts`, `MusicIntro.tsx`, `glass-date-reel.tsx`, `index.ts`, `RangeSlider.tsx`, `SongText.tsx`, `glass-popup.tsx`, `Prism.tsx`, `useDuet.ts`, `media.ts`, `artwork.ts`, `glass-accordion.tsx`, `glass-dialog.tsx`, `glass-search.tsx`, `package.json`, `glass-counter.tsx`, `glass-input.tsx`, `Widgets.tsx`, `glass-action-button.tsx`, `Music.tsx`, `glass-menu.tsx`, `clamp`, `Icon.tsx`, `glass-layer.tsx`, `followGlass`?**
  _High betweenness centrality (0.170) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Player()` (e.g. with `preparePlayerSwitches()` and `report()`) actually correct?**
  _`Player()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `vitra` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `music.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.05185185185185185 - nodes in this community are weakly interconnected._
- **Why does `createEngine()` connect `createEngine` to `glass-layer.tsx`, `glass-popup.tsx`, `clamp`, `GlassView`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `nameKey()` (e.g. with `communityFiles()` and `artistMatches()`) actually correct?**
  _`nameKey()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `createEngine` be split into smaller, more focused modules?**
  _Cohesion score 0.07364114552893045 - nodes in this community are weakly interconnected._