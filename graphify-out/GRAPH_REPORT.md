# Graph Report - Виджеты  (2027-01-02)

## Corpus Check
- 135 files · ~258,685 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .xml 12, (none) 3, .iss 1)

## Summary
- 2461 nodes · 5552 edges · 113 communities (87 shown, 26 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 106 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a5f77d6e`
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
- .onPointerDown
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
- DesktopNote.tsx
- compilerOptions
- turnBehindWave
- glass-action-button.tsx
- note_editor.rs
- glass-wave-renderer.ts
- Music.tsx
- RangeSlider
- musicBrainzCredits.ts
- react
- duet-evidence.mjs
- clamp
- bindPills
- bindTiles
- candidate
- duet.worker.ts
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
- duet-annotation-worker.mjs
- followGlass
- duet-annotation-search.mjs
- android-player.mjs
- glass-gather.ts
- wake
- stepPull
- media_state
- Controller
- GlassToaster
- ref_node_assert
- play
- lensFor
- hostOf
- spotify-catalog.mjs
- PageLean
- IntroProps
- scripts
- GlassToast
- CatalogSocket
- MockSocket
- Glass
- Apartment

## God Nodes (most connected - your core abstractions)
1. `createEngine()` - 65 edges
2. `Player()` - 60 edges
3. `react` - 52 edges
4. `clamp()` - 43 edges
5. `nameKey()` - 40 edges
6. `turnBehindWave()` - 36 edges
7. `GlassLayer()` - 34 edges
8. `LiquidGlass()` - 32 edges
9. `artistCredits()` - 32 edges
10. `getGlassEngine()` - 31 edges

## Surprising Connections (you probably didn't know these)
- `makeLayout()` --calls--> `candidate()`  [EXTRACTED]
  tests/duet-annotation-search.mjs → src/duet.ts
- `refs()` --calls--> `vocalReferences()`  [EXTRACTED]
  tests/duet-annotation-search.mjs → src/lyrics.ts
- `App()` --calls--> `useConfig()`  [EXTRACTED]
  player-android/ui/player.tsx → src/model.ts
- `App()` --calls--> `Player()`  [EXTRACTED]
  player-android/ui/player.tsx → src/Music.tsx
- `match()` --calls--> `layout()`  [EXTRACTED]
  tests/duet.mjs → src/duet.ts

## Import Cycles
- None detected.

## Communities (113 total, 26 thin omitted)

### Community 0 - "music.mjs"
Cohesion: 0.08
Nodes (42): artRequests, artSvg(), artworkScenarios(), png(), btn(), calls(), checkAlternateAnnotationSearch(), checkChangingHistoryMorph() (+34 more)

### Community 1 - "createEngine"
Cohesion: 0.14
Nodes (24): createEngine(), aimOf(), backSkipOf(), compile(), draw(), filters(), frostRoom(), glanceOf() (+16 more)

### Community 2 - "glass-toast.tsx"
Cohesion: 0.13
Nodes (17): GLASS_REVEAL, GlassReveal(), ARRIVE, DARK, Face(), GlassContext, GlassToasterProps, GlassToastProps (+9 more)

### Community 3 - "model.ts"
Cohesion: 0.07
Nodes (49): @tauri-apps/api@^2, @tauri-apps/api, AppControls, colors, Edit, Inspector(), preparePlayerSwitches(), Toggle() (+41 more)

### Community 4 - "glass-menu.tsx"
Cohesion: 0.05
Nodes (41): @ui-sdk/react, GlassDropdownMenu(), GlassDropdownMenuContent(), GlassDropdownMenuContentProps, GlassDropdownMenuItemProps, GlassDropdownMenuProps, GlassDropdownMenuTrigger(), GlassDropdownMenuTriggerProps (+33 more)

### Community 5 - "glass-layer.tsx"
Cohesion: 0.08
Nodes (48): drawAround(), drawDom(), getGlassEngine(), lerp(), mixRgb(), Rgb, rgbCss(), SPRINGS (+40 more)

### Community 6 - "dom-snapshot.ts"
Cohesion: 0.07
Nodes (51): along(), BackgroundImage, blurBackdrop(), Box, clearOf(), clipShape(), copies, CORNERS (+43 more)

### Community 7 - "glass-carousel.tsx"
Cohesion: 0.06
Nodes (43): GlassButton(), content(), Arrival, BEND_UNIFORMS, Bent, Blur(), buildBend(), CAROUSEL (+35 more)

### Community 8 - ".onPointerDown"
Cohesion: 0.53
Nodes (4): feedback(), end(), hold(), move()

### Community 9 - "lyrics.ts"
Cohesion: 0.07
Nodes (58): artistKey(), bestMatch(), catalogSong(), clean(), Cue, extract(), fetchLyrics(), fetchPlain() (+50 more)

### Community 10 - "music.rs"
Cohesion: 0.11
Nodes (10): Apartment, deezer_covers(), deezer_metadata(), open_link(), open_streaming_service(), search_deezer(), service_links(), Sessions (+2 more)

### Community 11 - "MusicIntro.tsx"
Cohesion: 0.08
Nodes (41): lucide-react@^0.562.0, lucide-react, Slider(), LiquidGlass(), lineAt(), excerpt(), LyricsChoices, LyricsSetup (+33 more)

### Community 12 - "createMorph"
Cohesion: 0.09
Nodes (40): createMorph(), carry(), dirty(), glowTune(), isOpen(), light(), listOf(), maxScale() (+32 more)

### Community 13 - "duet.ts"
Cohesion: 0.15
Nodes (32): AmllCandidate, AmllInfo, amllMatch(), amllSpotifyId(), isrc(), namesOf(), selectAmllCandidates(), selectAmllFiles() (+24 more)

### Community 14 - "glass-date-reel.tsx"
Cohesion: 0.10
Nodes (28): rubberBand(), compose(), DATE_REEL, DateInputProps, daysIn(), fade(), GlassDateReel(), render() (+20 more)

### Community 15 - "index.ts"
Cohesion: 0.06
Nodes (40): GlassTempo, GlassBadgeProps, fallback, GlassButtonProps, GlassButtonSize, Bar, bodies, fallback (+32 more)

### Community 16 - "duet.mjs"
Cohesion: 0.05
Nodes (42): layout(), answer, band, base, call, callPlan, conflicting, cues (+34 more)

### Community 18 - "RangeSlider.tsx"
Cohesion: 0.11
Nodes (25): boxSizes, Checkbox(), CheckboxProps, MARGIN, useGlassCap(), scaleOptics(), GlassOptics, HOVER_X (+17 more)

### Community 19 - "SongText.tsx"
Cohesion: 0.10
Nodes (28): parseLyrics(), stamp(), cache(), cachedEntry(), DuetProps, Entry, Lyrics, read() (+20 more)

### Community 20 - "glass-wave-model.ts"
Cohesion: 0.07
Nodes (35): Appearance, bezierEase(), curve, defaultStyle(), duration(), EASING, frontEasing(), LIGHT (+27 more)

### Community 21 - "glass-popup.tsx"
Cohesion: 0.04
Nodes (49): BUD, COHESION, cohesionSoftness(), DESIGN_HEIGHT, DROP_NAMES, GlassEngine, GlassView, GLOW (+41 more)

### Community 22 - "Widgets.tsx"
Cohesion: 0.12
Nodes (25): GlassCard(), Box, Display, playerFont(), useNote(), useNow(), Widget, MusicWidget() (+17 more)

### Community 24 - "volume.rs"
Cohesion: 0.08
Nodes (12): apply(), Channel, identify_player(), Level, matches_exe(), matches_process(), Mixer, private_volume_round_trip() (+4 more)

### Community 25 - "desktop.rs"
Cohesion: 0.12
Nodes (15): Counters, host(), memory(), Network, network(), parent(), pin_player(), place() (+7 more)

### Community 26 - "useDuet.ts"
Cohesion: 0.13
Nodes (31): voice(), done(), DuetEditor, Sheet, musicBrainzVocalCredits(), verifiedCredits(), add(), idsFor() (+23 more)

### Community 27 - "media.ts"
Cohesion: 0.10
Nodes (29): SpotifyCatalogTrack, Action, demo, matchesEntry(), Media, openPlayer(), Playback, playbackClock() (+21 more)

### Community 28 - "PlayerActivity"
Cohesion: 0.09
Nodes (5): PlayerActivity, Bridge, LocalOnly, WebView.VisualStateCallback, WebChromeClient

### Community 29 - "artwork.ts"
Cohesion: 0.06
Nodes (61): albumKey(), apple(), Art, autoCover(), CachedCover, Candidate, catalogMini(), coverDatabase() (+53 more)

### Community 30 - "playlist.rs"
Cohesion: 0.12
Nodes (18): across_widget_player_and_back(), Bridge, catalog_key(), catalog_matches(), catalog_text(), clear_catalog_fields(), current_catalog_identity_does_not_change_playback_or_neighbors(), eight_nearest_tracks_in_each_direction() (+10 more)

### Community 31 - "musicbrainz.rs"
Cohesion: 0.12
Nodes (18): COOLDOWN, enabled(), ENDPOINT, INTERVAL, lookup_url(), musicbrainz_fixed_endpoints(), musicbrainz_recording(), musicbrainz_recordings() (+10 more)

### Community 32 - "glass-accordion.tsx"
Cohesion: 0.07
Nodes (24): DAMPING, DARK, Entry, Glass, GlassAccordionContentProps, GlassAccordionControlProps, GlassAccordionItem(), GlassAccordionItemProps (+16 more)

### Community 33 - "Плеер"
Cohesion: 0.07
Nodes (26): VITRA Плеер для Android, Особенности Android, Первое включение, Сборка и проверки, Управление, Duet Mode, VITRA, Данные (+18 more)

### Community 34 - "react"
Cohesion: 0.11
Nodes (17): LensState, getGlassRuntime(), GlassViewHandle, GlassViewSpec, GlassViewStats, QUAD, setVec3(), UNIFORMS (+9 more)

### Community 36 - "main.rs"
Cohesion: 0.20
Nodes (14): change(), drag(), gallery(), IDS, launch(), load(), main(), quit() (+6 more)

### Community 37 - "glass-dialog.tsx"
Cohesion: 0.08
Nodes (18): CARD_OPTICS, DARK, fallback, GlassCardProps, ALERT, DIALOG, GlassDialogCloseProps, GlassDialogContent() (+10 more)

### Community 39 - "WaveRenderer"
Cohesion: 0.16
Nodes (4): Front, WaveStyle, pixelSize(), WaveRenderer

### Community 40 - "glass-sweep.ts"
Cohesion: 0.09
Nodes (24): leanPage(), AT_ONCE, Band, bandOf(), blend(), bringCss(), FROM, INPUT (+16 more)

### Community 41 - "glass-search.tsx"
Cohesion: 0.10
Nodes (17): Spring, fallback, FLOW_MASK, fold(), GlassSearch(), onKeyDown(), pick(), GlassSearchItem (+9 more)

### Community 42 - "Player"
Cohesion: 0.09
Nodes (17): bevelMap(), Refraction, ArtworkDialog(), Keyboard(), Player(), closeMenu(), closePlaylist(), find() (+9 more)

### Community 44 - "warmSweep"
Cohesion: 0.18
Nodes (16): run(), change(), current(), fail(), land(), warmLean(), canSweep(), pullPage() (+8 more)

### Community 45 - "sweepPage"
Cohesion: 0.13
Nodes (17): ease(), handOn(), onClick(), stop(), land(), rename(), sinking(), sweepPage() (+9 more)

### Community 46 - "displays.rs"
Cohesion: 0.16
Nodes (11): clamp_and_center_on_destination(), cross_dpi_and_back(), cursor(), detect(), device_id(), Display, dragged(), legacy_and_disconnected() (+3 more)

### Community 47 - "package.json"
Cohesion: 0.11
Nodes (23): @ui-sdk/core@0.1.0-beta.13, devDependencies, tailwindcss@^4.1.0, @tailwindcss/vite@^4.1.0, @tauri-apps/cli@^2, @types/react@^19.2.0, @types/react-dom@^19.2.0, typescript@~5.9.3 (+15 more)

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

### Community 52 - "DesktopNote.tsx"
Cohesion: 0.17
Nodes (20): Editor(), focus(), load(), refresh(), save(), DesktopNote(), begin(), closeEditor() (+12 more)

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
Cohesion: 0.13
Nodes (12): COVER_ZONE, LUMPS, oklab(), compile(), DotBuffer, FrameOptions, program(), RendererOptions (+4 more)

### Community 59 - "Music.tsx"
Cohesion: 0.09
Nodes (22): useMorphPress(), appName(), usePlaybackTime(), AndroidPlaylist(), ms(), NearbyTracks(), Panel, PanelSurface() (+14 more)

### Community 60 - "RangeSlider"
Cohesion: 0.29
Nodes (12): saturate(), RangeSlider(), glassCenter(), localX(), onPointerDown(), onPointerMove(), setFraction(), Switch() (+4 more)

### Community 61 - "musicBrainzCredits.ts"
Cohesion: 0.12
Nodes (24): abortable(), Artist, artistMatches(), canonicalISRC(), cleanText(), createMusicBrainzProvider(), Credit, isMatch() (+16 more)

### Community 62 - "react"
Cohesion: 0.10
Nodes (17): dependencies, @fontsource/rubik@^5.3.1, @fontsource-variable/manrope@^5.2.0, react@^19.2.0, react-dom@^19.2.0, react-markdown@^10.1.0, @ui-sdk/react@0.1.0-beta.13, App() (+9 more)

### Community 63 - "duet-evidence.mjs"
Cohesion: 0.09
Nodes (20): aliases, backingOnly, bareAlias, catalogue, communityPlan, communitySheet, disagreement, knownLayout (+12 more)

### Community 64 - "clamp"
Cohesion: 0.16
Nodes (21): clamp(), cohere(), flashOf(), mirrorOf(), mirrorShapeOf(), nearValues(), shineOf(), stackOf() (+13 more)

### Community 65 - "bindPills"
Cohesion: 0.25
Nodes (9): bindPills(), aim(), part(), write(), EASE, follow(), head(), tween() (+1 more)

### Community 66 - "bindTiles"
Cohesion: 0.25
Nodes (10): bindTiles(), aim(), hostsOf(), panelOf(), write(), GlassAccordion(), px(), spring() (+2 more)

### Community 67 - "candidate"
Cohesion: 0.16
Nodes (15): candidate(), arrange(), compare(), allowUnknown(), labelKey(), parts(), roleReader(), withResponses() (+7 more)

### Community 68 - "duet.worker.ts"
Cohesion: 0.16
Nodes (16): DuetInput, add(), catalogue(), communityFiles(), complete(), consider(), download(), exactFiles (+8 more)

### Community 69 - "refractionMap.ts"
Cohesion: 0.36
Nodes (7): createRefractionMap(), GlassShape, glassShapes, RefractionMap, sdBox(), sdEllipse(), smoothstep()

### Community 70 - "spotify-queue.mjs"
Cohesion: 0.08
Nodes (16): active, b, c, {current,previous,next}, d, e, FakeDate, id (+8 more)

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

### Community 89 - "duet-annotation-worker.mjs"
Cohesion: 0.12
Nodes (11): calls, candidates, exactId, extended, initial, posts, recording, rows (+3 more)

### Community 90 - "followGlass"
Cohesion: 0.29
Nodes (10): followGlass(), refreshGlass(), capture(), cx(), cy(), move, nearby(), translate() (+2 more)

### Community 91 - "duet-annotation-search.mjs"
Cohesion: 0.14
Nodes (12): aliasMarked, first, fullCredit(), hook, makeLayout(), queryName(), refs(), requests (+4 more)

### Community 92 - "android-player.mjs"
Cohesion: 0.16
Nodes (6): button(), errors, external, menu(), motion, tap()

### Community 93 - "glass-gather.ts"
Cohesion: 0.18
Nodes (9): canGather(), ease(), Field, fieldOf(), Frame, GATHER, GatherOptions, gatherPage() (+1 more)

### Community 94 - "wake"
Cohesion: 0.18
Nodes (8): invalidateAll(), key(), lift(), lightMoved(), rested(), startCoast(), unflash(), wake()

### Community 95 - "stepPull"
Cohesion: 0.18
Nodes (11): coast(), flashTune(), frame(), letGo(), pulledOf(), restOf(), stepDrivers(), stepFlash() (+3 more)

### Community 96 - "media_state"
Cohesion: 0.60
Nodes (5): elapsed_since(), media_state(), playback_clock(), seconds(), timeline()

### Community 98 - "GlassToaster"
Cohesion: 0.22
Nodes (9): GlassToastAction(), GlassToastClose(), GlassToastDescription(), GlassToaster(), GlassToastTitle(), ToastContent(), TypeIcon(), useFollow() (+1 more)

### Community 99 - "ref_node_assert"
Cohesion: 0.24
Nodes (3): playwright-core@^1.56.0, playwright-core, displays

### Community 100 - "play"
Cohesion: 0.33
Nodes (9): play(), end(), keepWhere(), moving(), scrolled(), skip(), step(), take() (+1 more)

### Community 102 - "lensFor"
Cohesion: 0.25
Nodes (3): lensFor(), box(), paint()

### Community 103 - "hostOf"
Cohesion: 0.36
Nodes (7): flash(), flashKey(), hostOf(), innermost(), measure(), onBlob(), under()

### Community 104 - "spotify-catalog.mjs"
Cohesion: 0.25
Nodes (7): entry, exact, item, original, raw, selected, wrongWindow

### Community 107 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, build, dev, tauri

### Community 108 - "GlassToast"
Cohesion: 0.50
Nodes (3): GlassToast(), springEasing(), ToastCorner()

## Knowledge Gaps
- **1 isolated node(s):** `vitra`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 923 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `glass-toast.tsx`, `model.ts`, `glass-menu.tsx`, `glass-layer.tsx`, `glass-carousel.tsx`, `lyrics.ts`, `MusicIntro.tsx`, `glass-date-reel.tsx`, `index.ts`, `RangeSlider.tsx`, `SongText.tsx`, `glass-popup.tsx`, `Widgets.tsx`, `useDuet.ts`, `media.ts`, `artwork.ts`, `glass-accordion.tsx`, `react`, `glass-dialog.tsx`, `glass-search.tsx`, `package.json`, `glass-counter.tsx`, `glass-input.tsx`, `DesktopNote.tsx`, `glass-action-button.tsx`, `Music.tsx`, `clamp`, `Icon.tsx`, `followGlass`?**
  _High betweenness centrality (0.178) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Player()` (e.g. with `preparePlayerSwitches()` and `report()`) actually correct?**
  _`Player()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `vitra` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `music.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08182349503214495 - nodes in this community are weakly interconnected._
- **Why does `clamp()` connect `clamp` to `createEngine`, `glass-layer.tsx`, `createMorph`, `glass-popup.tsx`, `glass-sweep.ts`, `warmSweep`, `sweepPage`, `turnBehindWave`, `glass-gather.ts`, `stepPull`, `play`, `hostOf`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `nameKey()` (e.g. with `namesOf()` and `artistMatches()`) actually correct?**
  _`nameKey()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `createEngine` be split into smaller, more focused modules?**
  _Cohesion score 0.13756613756613756 - nodes in this community are weakly interconnected._