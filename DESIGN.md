# ORYZO AI — Reference Design System, Motion Inventory & Rebuild Specification

**Reference URL:** https://oryzo.ai/  
**Original Author:** Lusion (Astro build: `/_astro/index.TL6TuoJb.css`, `/_astro/hoisted.CRsATKbF.js`, `/_astro/SplatsWorker-DSMxtdkh.js`)  
**Visual Capture Context:** Inspected live via Headless Chrome CDP across Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`390x844`), 193 network requests (`200 OK`), 0 console errors, total desktop scroll height `56,691px` (`1440px` viewport, `900px` height).

---

## 1. Design Tokens

### 1.1 Colors (`:root`)
| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--color-white` | `#ffedd7` | Primary foreground cream text, borders, active indicators, scroll bar |
| `--color-white-transparent` | `#ffedd700` | Dashline gap color |
| `--color-black` | `#100904` | Primary dark espresso-black background & light-theme foreground |
| `--color-black-transparent` | `#10090400` | Transparent black |
| `--color-grey-brown` | `#6c5f51` | Muted labels (mobile menu caption, mobile social progress inactive) |
| `--color-green` | `#445231` | Sustainability card 1 background & cards 2–3 text |
| `--color-green-light` | `#5d6c49` | Sustainability card 1 giant `25` numeral |
| `--color-green-lightest` | `#f6e0c6` | Sustainability cards 2–3 background |
| `--color-pure-white` | `#fff` | Pure white |
| `--color-pure-black` | `#000` | Pure black |
| `--color-orange` | `#dc5000` | Accent orange (`ORYZO-1`, `@oryzo`, quote highlights, selection, dark button glow) |
| `--color-brown` | `#382416` | Dark pill button background (`.btn.is-dark`) |
| Preloader background | `#4b5c3d` | Initial `#preloader` background before `.is-ready` |
| Preloader rings / anchors | `#FDCA83`, `#FF8539`, `#ffedd7` | Preloader dashed rings, bezier handles, radial sweep |
| Header blocker | `#201914bf` | Dim overlay when nav is hovered or mobile menu open |
| BibTeX surface | `#ffedd61c` | `#open-weight-bibtex` translucent backdrop |
| Table odd-row pill | `#ffedd605` | `#product-compare tr:nth-child(odd):after` |
| BlurBox tint (Hero) | `#FFEDD6` (15% alpha) | Frosted glass behind `#hero-card` |
| BlurBox tint (Features/Encryption) | `#687952` (15% alpha) | Frosted glass behind `#features-items` & `#encryption-field` |
| BlurBox tint (Open Weight BibTeX) | `#ffedd7` (2% alpha) | Frosted glass behind `#open-weight-bibtex` |
| Temperature gradient | `linear-gradient(180deg, #fdfeed, #ffbf02 17%, #e9500e 32%, #cd197d, #8c019c, #250187, #030310)` | `#features-temperature-slider__bar` |
| WebGL scene radial bg | `#0f0804` → `#6d3916` | `Bg` shader (`u_bgColor0` outer, `u_bgColor1` warm glow) |

### 1.2 Fluid Scaling, Grid & Breakpoints
**Breakpoints:**
- **Desktop / Tablet (`>= 768px`):** 16-column grid.
- **Mobile (`<= 767.98px`):** 4-column grid (`.desktop-only` hidden, `.mobile-only` shown).

**Desktop (`>= 768px`) Metrics:**
- `--vh: 1vh` (updated dynamically in JS to `window.innerHeight * 0.01 + 'px'`)
- `--site-padding-x: 3.125vw` (`45px` at `1440px`, `60px` at `1920px`)
- `--site-row-height: calc(var(--site-padding-x) * 8 / 60)`
- `--site-padding-y: calc(var(--site-row-height) * 4)` (`24px` at `1440px`)
- `--grid-columns: 16`
- `--grid-gap-scale: calc(24 / 90)` (`0.2667`)
- `--grid-gap-width: calc((100vw - var(--site-padding-x) * 2) / ((var(--grid-columns) / var(--grid-gap-scale)) + var(--grid-columns) - 1))`
- `--grid-column-width: calc(var(--grid-gap-width) / var(--grid-gap-scale))`
- `--grid-span-width: calc(var(--grid-gap-width) + var(--grid-column-width))`
- `--grid-span-1..16`: `calc(var(--grid-span-width) * (n - 1) + var(--grid-column-width))`
- `--inner-width: calc(100vw - var(--site-padding-x) * 2)`
- `--screen-unit: min(var(--inner-width) / (1920 - 60 * 2), calc(var(--vh) * 100) / 1024 * 1.25)` (`0.75px` at `1440x900`)
- `--site-header: 21px`

**Mobile (`<= 767.98px`) Metrics:**
- `--grid-columns: 4`
- `--site-padding-x: calc(16 * 100vw / 375)`
- `--site-row-height: 5px`
- `--screen-unit: calc(var(--inner-width) / (375 - 16 * 2))`

### 1.3 Typography & Type Scale
**Font Families (all local in `public/fonts/`):**
- `--display-font: "halyard-display-variable"` (`public/fonts/halyard-display-variable.woff2`, weights `100 900`)
- `--text-font: "halyard-text-variable"` (`public/fonts/halyard-text-variable.woff2`, weights `100 800`)
- `Literata` (`public/fonts/Literata.woff2`, weights `200 900`, used for `#wearable-magazine`)
- `DM Mono` (`public/fonts/DM-Mono-400-Latin.woff2`, weight `400`, used for `#open-weight-bibtex`)
- MSDF Font (`public/fonts/msdf/Inter.json` + `public/fonts/msdf/Inter.webp`, used on flipped coaster in `#encryption`)

**Type Scale (Desktop / Mobile multipliers of `--screen-unit`):**
| Role | Desktop | Mobile (`<=767.98px`) | Weight | Line-height (D / M) | Transform |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `h1` | `164 * u` | `96 * u` | `500` | `0.9 / 0.802` | normal |
| `h2` | `68 * u` | `38 * u` | `500` | `0.9 / 0.9` | `uppercase` |
| `h3` | `45 * u` | `26 * u` | `500` | `1 / 1.07` | `uppercase` |
| `h4` | `32 * u` | `16 * u` | `500` | `1.09 / 1.09` | `uppercase` |
| `h5` | `20 * u` | `14 * u` | `600` | `1.2 / 1.2` | normal |
| `.sub1` | `24 * u` | `16 * u` | `500` | `1.09` | `uppercase` |
| `.sub2` | `16 * u` | `12 * u` | `500` | `1.09` | `uppercase` |
| `.body1` | `38 * u` | `18 * u` | `400` | `1.263 / 1.222` | normal |
| `.body2` | `24 * u` | `16 * u` | `400` | `1.333 / 1.5` | normal |
| `.body3` | `18 * u` | `14 * u` | `400` | `1.777 / 1.142` | normal |
| `.link-header` | `16 * u` | `12 * u` | `500` | `1` | `uppercase` |
| `.quote` | `30 * u` | `28 * u` | `500` | `1.2` | normal |
| `.default` (`body`) | `18 * u` | `12 * u` | `500` | `1.2` | normal |
| `.btn` | `16 * u` | `10 * u` | `500` | `1.1` | `uppercase` |

### 1.4 Shared Patterns, Radii, Borders & Shadows
- **Dashed Hairline (`.o-dashline`):** `height: 1px; background: repeating-linear-gradient(90deg, var(--dashline-color) 0 2px, var(--color-white-transparent) 0 4px);`
- **Pill Button (`.btn`):** `border-radius: 3em; padding: 1.2em 2em;` (`is-large`: `1.5em 3em`). Hover transitions `background-color .18s ease-in-out, color .18s`.
- **Dark Glowing Button (`.btn.is-dark`):** `background: #382416; border: 2px solid var(--glow-color);` hover/active sets `--glow-color: rgba(220, 80, 0, 1)` + inner `box-shadow: inset 0 0 .75em var(--glow-color)` (`transition: .25s`).
- **Orange Button (`.btn.is-orange`):** `background: #dc5000; color: #100904;`, hover `#ffedd7`.
- **Video Thumbnail Glow (`.hero-video__glow` & `.hero-video__border`):** `--r: .75rem`, outer `box-shadow: 0 0 10px 3px #ff8c0099` (`opacity: 0.4 -> 1`), inner `box-shadow: inset 0 0 3px 2px #ffa000, inset 0 0 8px 4px #e07010` (`opacity: 0.65 -> 1`).
- **Video Overlay Glow (`.video-overlay__glow` & `.video-overlay__border`):** `--r: 2.5rem` (mobile `1.5rem`), pulsed by CSS variable `--pulse` (`0.5 + 0.25 * (sin(0.25 * t * 2pi) + 1)`).

---

## 2. Section-by-Section Structure & Motion Inventory

### 2.0 Global Chrome, Smooth Scroll, Preloader & Cursor
1. **Smooth Scroll Engine (`ScrollManager` / `ScrollPane`):**
   - `window.scrollTo({ top, behavior: "instant" })` synced to `scrollPixel` with `wheel` event `preventDefault()`.
   - Wheel delta clamped `[-200, 200]`, smoothed with exponential damping `1 - Math.exp(-12 * dt)`.
   - Touch drag momentum (`frictionCoeffFrom: 2.1`, `frictionCoeffTo: 1.9`).
   - Keyboard `ArrowUp`/`ArrowDown` (`±100px`), `PageUp`/`PageDown` (`±viewportHeight`).
2. **Preloader (`#preloader` / `#preloader-canvas`):**
   - Fixed fullscreen 2D canvas over `#4b5c3d` (transitions to transparent when `.is-ready`).
   - Draws animated radial-gradient masked dashed concentric rings (outer radius `0.21 * vh * (mobile ? 0.72 : 1)` with `backOut`, inner radius `239/520 -> 466/536` with `sineOut`), dashed crosshair tangents, and 4 rotating orange (`#FF8539`) bezier handle segments with circular/square anchor nodes (`CIRCLE_BEZIER_OFFSET = (sqrt(2)-1)*4/3`).
   - Fades out over `startTime: 0 -> 1` and hides (`display: none`).
3. **Header (`#site-header`):**
   - Fixed top bar with `#site-header-logo` (SVG `#logo-tmpl`, viewBox `0 0 809 174`) which dynamically morphs via `translate3d + scale` from Hero's `#hero-logo-ref` down to `94x21` top-left header position as Hero scrolls out (`heroScene.activeRatio` `1 -> 0` using `cubicInOut`).
   - `#site-header-nav`: 4 items (`Intro`, `Features`, `Product`, `Contact`) with `.is-flipper` character-flip hover effect, active dashed underline `#site-header-line` exponentially lerping (`1 - exp(-10 * dt)`) between nav items, and `#site-header-blocker` backdrop dim on hover.
   - Light theme (`.is-light`) turns logo, links, dashline, and mobile menu button to `--color-black` during `#sustainability`.
   - Mobile: pill button `#site-header-mobile-btn` (`Menu`/`Close`) + slide-in drawer `#site-header-mobile-menu` (`translate(101%) -> translate(0)`, `0.5s`).
4. **LetterFlippers (`.is-flipper`):**
   - Splits target text into characters with overflow-clipping mask, appends a duplicate char div at `top: 100%`.
   - On hover, sweeps `translate3d(0, -100%, 0)` per char staggered by mouse horizontal entry direction (`dir = deltaX > 0 ? 1 : -1`) with `ease.backOut`.
5. **Scroll Indicator (`#scroll-indicator`):**
   - Right-edge vertical tab (`60px x 200px`, mobile `60px x 100px`) reading `• ORYZO-1 MODEL`, translates vertically along viewport proportional to scroll progress (`scrollView / contentSize`), slides inward (`46px -> 0px`) when reaching Hero exit/Open-Weight jump trigger, clicking scrolls to `#open-weight`.
6. **Footer Scroll Cue (`#site-footer-scroll`):**
   - Fixed bottom bar (`left` / `center` / `right`), rotating dashed circular SVG wheel (`rotate(time rad)`), double-chevron bounce (`ease.expoInOut` on `time % 1.75`), and staggered char opacity reveal of `"SCROLL TO CONTINUE"`.
7. **Video Overlay (`#video-overlay`):**
   - Vimeo embed (`https://player.vimeo.com/video/1174820580?h=5aaa6219d2`), pre-fetched on hover of `#hero-video-wrapper`, opens with `quadInOut` fade, pulsing orange glow border, mute toggle, and custom circular cursor (`#video-overlay-cursor`) switching between `play`, `pause`, and `close` states.

### 2.1 Section 1 — `#hero` (`height: 100vh`)
- **DOM:** Fixed `.section__inner` inside `100vh` spacer.
  - `#hero-top`: pulsing/scaling white dot (`::before`, `scale(var(--active-ratio))`), `#hero-top-tagline` (`"Made for mugs. Built for tables."`), `#hero-logo-ref` (empty anchor box whose rect drives the giant `ORYZO` SVG logo position).
  - `#hero-copy` (`.body1`): `"Designed to lift, insulate, and grip in all the right ways. Oryzo makes the simplest moment feel considered."`
  - `#hero-card`: Frosted glass card (`BlurBox` `#FFEDD6`) with `h4` `"Designed by Lusion, the award-winning design studio."`, `.o-dashline`, and `.body2` `"The world's most unnecessarily sophisticated cork coaster."`
  - `#hero-video-wrapper`: `16:9` (mobile `9:16`) glowing video thumb (`/images/video_thumb.webp`) + `"PLAY"` label.
- **WebGL (`HeroScene`):**
  - Top-down orthographic/perspective desk scene: `/textures/hero/BASE.webp` cutting mat + concentric desk pad rings (`HeroSceneDeskPad`) + 7 interactive 2D-physics desk props (`pencil`, `eraser`, `cutter`, `pen`, `paperclip1`, `paperclip2`, `paperclip3`) with blurred/plain shadows, angular RGB shift, and mouse collision impulse + spring oscillation (`HeroSceneProp`).
  - Central 3D cork coaster (`coaster.buf` + `DIFF.webp` + `HEIGHT.webp`) with dashed selection/bezier overlay (`gobo_c`).
- **Motion:**
  - Intro (`startTime: 0.5 -> 2`): staggered word/char/line `cubicOut` slide-ins (`opacity` + `translate3d` + desktop `blur(0.3em -> 0)`), props fly in from `startX/startY/startRot`, dashline expands `0 -> 100%`.
  - Exit (`hideScreenOffset: -1 -> -0.5`): `activeRatio: 1 -> 0` reverses hero copy, shrinks dot, morphs `#site-header-logo` from hero title rect to top-left header, and zooms `camera2D` (`1 -> 0.95`).

### 2.2 Section 2 — `#ai` (`height: 800vh`)
- **DOM:** Fixed `.section__inner`.
  - `#ai-pre`: `"isn't just a coaster."` (`h2`) + `"Oryzo isn't just a coaster. It's the result of unprecedented AI* breakthroughs."` (`.body1`).
  - `#ai-header`: `#ai-title` (`h1` `"Powered by AI*"`) + `#ai-tagline` (`h4` `"Oryzo-1"` in `--color-orange`).
  - `#ai-instruction` (`.desktop-only`): `#hand-tmpl` SVG icon + `.o-dashline` + `"Try to hover hand"`.
  - `#ai-desc` (`.sub1`): `"AI fills in the gaps. We said high five. It heard six."`
  - `#ai-disclaimer-wrapper`: `.o-dashline` + `"* Adobe Illustrator"`.
- **WebGL (`HandScene`):**
  - Camera animates along `hero_camera.buf` + coaster along `coaster_hero_animation.buf` (`frames 0 -> 116`).
  - Rigged 36-bone 6-fingered AI hand (`hand.buf` + `hand_animation.buf` + `AI_HAND.webp`, `frames 71 -> 116`) rises behind coaster.
  - Mouse hover drives `SecondOrderDynamics` finger curl (`FINGER_ANGLES = [0.1, 0.25, 0.25, 0.3]`) and iridescent Apple-style subsurface highlight (`appleEfx` + `lmsTexture`).
- **Motion:**
  - `showScreenOffset 0.5 -> 3.5`: `#ai-pre` splits & translates in (`cubicOut`) then out (`cubicIn`).
  - `3.5 -> 5.0`: `#ai-title` chars slide from `0.25ex` with `expoOut` + `blur(0.1em -> 0)`, superscript `*` pops with `backOut`, `#ai-tagline` chars rise.
  - `5.5 -> 8.0`: Hover instruction hand sways (`sin(3t)*50%`, `rotate(cos(3t)*-6deg)`), highlight activates.
  - `7.5 -> 9.0`: Header, desc, hand, and disclaimer fade/slide out.

### 2.3 Section 3 — `#wearable` (`height: 1325vh`)
- **DOM:** Fixed `.section__inner`.
  - `#wearable-copy`: `h4#wearable-title` (`"So portable,"` in `#bbac97` + `"it's wearable"` rendered via WebGL MSDF shader `WearableText` on desktop, DOM span on mobile).
  - Left & Right thumbnail rails (`.wearable-gallery-thumbs-wrapper.is-left/is-right.desktop-only`), each holding 8 thumbs (`340x440`).
  - `#wearable-main` (`85:110` aspect, `80vh` tall):
    - `#wearable-main-canvas` (2D Canvas drawing animated dashed frame, corner dot, circle, crosshairs).
    - `#wearable-gallery-wrapper` (8 horizontal items):
      1. `intro` (WebGL `WearableFrame` shader with `wearable/1.webp` + `1_clip.webp` + MSDF `pin.webp`)
      2. `yoga` (`yoga.mp4` + `#wearable-gallery-warning` banner sliding in `expoOut`)
      3. `shoulder` (`shoulder.webp`)
      4. `bikini` (`bikini.webp` + interactive prompt `"Hey @oryzo, can you put on a bikini?"` + pulsing orange `"Send"` button -> reveals `bikini_on.webp` removing blur)
      5. `glasses` (`glasses.webp`)
      6. `bite` (`bite.mp4`)
      7. `pocket` (`pocket.webp`)
      8. `outro` (`#wearable-magazine`: Literata serif magazine cover `"RISE"` via `WearableRise` MSDF shader, `"ISSUE NO. 00124"`, `"25/26/27/28 AI SLOP IDEAS FOR THIS WINTER"` odometer roll, `"We Are So Cooked!"`, circled `"No. 6"`, `"ORYZO-1"` + SVG barcode).
- **WebGL (`WearableScene`):**
  - Coaster rotates (`r: 0->1`), translucent wrapper (`WearableCondom`: `condom_front.buf`, `condom_back.buf`, `condom_anim.webp`, harmonic AO textures) tears open (`tearRatio: 0->1`), coaster flies into `1.webp` frame (`coaster_first.buf`), then transitions to `tableScene` on the magazine outro.

### 2.4 Section 4 — `#features` (`height: 1050vh`)
- **DOM:** Fixed `.section__inner`.
  - `#features-items` (left 5 cols, frosted `BlurBox` `#687952`): 3 sequential items:
    1. `elevate` — `"Rise above mediocrity"` / `"Elevate your coffee experience"` / elevation SVG icon + equation `Δh ≈ t` (`Constant lift via geometry`).
    2. `temperature` — `"Handles Extremes with Ease"` / `"Thermodynamic stability"` / thermometer SVG + `#features-temperature-slider` (`Creative T=10`, `Balanced T=1`, `Deterministic T=0.1` + thermal gradient bar) + equation `π(T) = exp(z/T) / Σ exp(z_j/T)` (`THERMAL DIFFUSION MODEL (TDM)`).
    3. `curve` — `"Perfectly Round, Seriously"` / `"Now 37.9% More Circular"` / compass SVG + equation `C = 4πA / P²` (`RoPE: Roundness Optimization & Perimeter Engineering`).
  - `#features-curve-canvas`: 2D canvas drawing animated dashed Bezier circle with `#FF8539` control tangents that morphs into the `O` of `#features-circular-logo` (`ORYZO` SVG) and shrinks into the center for `#encryption`.
- **WebGL (`TableScene` + `Sketches`):**
  - Desk environment (`DESK.buf`, `PINBOARD.buf`, `WALL.buf`, `TRAY_COVERS.buf`), Gaussian splat props (`/splats/props.sog`) + desk reflection (`/splats/table_reflection.sog`), animated coffee cup (`CUP.buf`, `COVER.buf`, `LABEL.buf`, animated rising steam shader), gobo sunlight (`gobo_b`), thermal diffusion overlay (`thermal_gradient.webp`) for feature 2, and additive floating sketch cards (`sketches_a.png`, `sketches_b.png`) orbiting during feature 3.

### 2.5 Section 5 — `#encryption` (`height: 400vh`)
- **DOM:** Fixed `.section__inner`.
  - `#encryption-tagline` (`"Secure communications simplified"`), `h2#encryption-title` (`"Smart flip encryption"`), `#encryption-desc` (`"Write a message. Flip. Instantly secure - until someone flips it back. Genius."`).
  - `#encryption-field`: 4 animated dashed border lines + `BlurBox` `#687952` + `<input maxlength="10" value="ORYZO">` (uppercase, auto-triggers coaster flip on focus).
  - `#encryption-field-flip-btn`: `.btn.is-flipper` toggling `"Encode Message"` / `"Decode Message"`.
- **WebGL:** Camera zooms into coaster on desk (`CAMERA_ANIM.buf` frames `209 -> 269`), coaster flips (`COASTER_FLIP_ANIM.buf`) to reveal MSDF-rendered custom message (`CoasterText`) embossed on its underside.

### 2.6 Section 6 — `#grip` (`height: 400vh`)
- **DOM:** Fixed `.section__inner`.
  - `#grip-header`: `"Precision Grip, Zero Drama"` / `"Grip-locked Antislip technology"` / `"Micro-textured cork so grippy your drink files a restraining order against gravity..."`.
  - `#grip-zoom-box`: Draggable horizontal zoom lens (`2:1` aspect) with `"FRICTION COEFFICIENT (EST): 0.80–0.93"` animated header bar.
  - `#grip-instruction`: Dashed curved wheel SVG + swaying hand icon (fades after user drags).
- **WebGL (`TableGrip`):**
  - Camera zooms onto cork edge (`CAMERA_ANIM` frames `269 -> 319`), transitions to `cork_closeup.webp` desaturated blur (`TableGripOverlay`), inside `#grip-zoom-box` renders `microscopic.webp` parallax shader (`TableGripMicro`), and after accumulated drag > 10 spawns 3D/2D swimming tardigrades (`water_bear.buf`, `WATERBEAR.webp`, `WATERBEAR_2.webp`)!

### 2.7 Section 7 — `#sustainability` (`~5091px` at `1440x900`)
- **DOM:**
  - `#sustainability-hero` (`500vh`, sticky `#sustainability-hero-inner`): `"100% Plant-based"`, `"Vegan-friendly"`, invisible placeholder `h2#sustainability-title-main` (`"sustainability"` rendered in WebGL via `sustainability_text.buf` + outline), `"Pure cork sourced sustainably..."`. Background transitions from `#100904` to `#ffedd7` (`r > 6`), switching header/footer to `.is-light`.
  - `#sustainability-items` (`.o-grid`, 3 cards):
    1. Span 4 cols (`#445231` bg, `#ffedd7` text): `"Average age of first harvest"` + huge `25`.
    2. Span 6 cols (`#f6e0c6` bg, `#445231` text): `"Harvesting interval"` + Rive canvas `#sustainability-rive-canvas-harvesting` (`oryzo.riv`, artboard `"harvesting"`).
    3. Span 6 cols (`#f6e0c6` bg, `#445231` text): `"Power draw while in use"` + Rive canvas `#sustainability-rive-canvas-text` (`oryzo.riv`, artboard `"text"`).
- **WebGL (`SustainabilityScene`):** Macro 3D cork oak bark (`BARK.buf` + `bark.webp`) peeling/opening with palm-leaf gobo shadows (`gobo_c`) onto `#ffedd7` surface.

### 2.8 Section 8 — `#testimonies` (`~2292px`)
- **DOM:**
  - `#testimonies-hero` (`100vh`): `"People all around the world love Oryzo"` + `"Do not take our word for it, see what people say after living with Oryzo."`
  - `#testimonies-table`: Header (`Rating & Reviews`, `Custom reviews [ 364 ]`, 5 stars `[ 4.9/5 ]`, `ORYZO in use`) + 5 rows separated by `.o-dashline`:
    1. `Edan K.` (`NASA astronaut wannabe`, `[ 5/5 ]`, `astronut.webp` / `_MOBILE.webp`)
    2. `Gol D. Roger` (`Old-school Pirate`, `[ 4.5/5 ]`, `pirate_king.webp` / `_MOBILE.webp`)
    3. `Jamie R.` (`AI influencer, Ex-Web3 influencer`, `[ 5/5 ]`, `youtuber.webp` / `_MOBILE.webp`)
    4. `Jules M.` (`Minimalist`, `[ 5/5 ]`, `attention.webp` / `_MOBILE.webp`)
    5. `Priya K.` (`Flat Earth believer`, `[ 5/5 ]`, `flat_earth.webp` / `_MOBILE.webp`)
- **Motion:** Each row fades in `opacity 0.2 -> 1` (chars staggered), image scales `0.8 -> 1`, and fades back to `0.2` as it scrolls above center. Center floating 3D coaster (`StackScene`) rotates slowly in background.

### 2.9 Section 9 — `#social-content` (`dynamic height = movableWidth + 100vh`)
- **DOM:** Sticky `100vh` viewport with horizontal track `#social-content-items-wrapper` containing 9 parallax cards (`edge`, `sticker_1`, `always_on`, `color`, `3090`, `perfect`, `drop_test`, `sticker_2`, `legacy_support`) + mobile dashed frame & 9-segment orange/grey progress bar.
- **Motion:** Desktop maps vertical scroll `(r - 1) * vh` to horizontal translation `translate3d(-c px, 0, 0)`, with unclipping `expoInOut` width reveal on entry and `200px` internal image parallax. Mobile snaps/translates horizontally per card with crossfade opacity.

### 2.10 Section 10 — `#product` (`~2918px`)
- **DOM:**
  - `#product-hero` (`100vh`): `"Choose you own"` + giant `#logo-tmpl` SVG + 3 `.btn.is-large.is-dark.is-flipper` option buttons (`ORYZO`, `ORYZO Pro`, `ORYZO Pro Max`).
  - `#product-details`: Left dynamic title/desc + Right 3 double-circle bullet points, cross-translating when active option changes (`0 | 1 | 2`).
  - `#product-compare` (desktop table): 3-column comparison (`Stack`, `Lift`, `Material`, `Connectivity`, `Pairing`, `Updates`, `Best for`) with pill-shaped odd-row highlights.
- **WebGL (`StackScene`):** Coaster animates into isometric pedestal (`stack_camera.buf` + `STACK.webp`), extra cork coasters stack underneath smoothly (`oryzoProRatio`, `oryzoProMaxRatio` with `quartInOut`), and 5 additive sketch overlays orbit behind.

### 2.11 Section 11 — `#open-weight` (`~1109px`)
- **DOM:** Centered 6-column editorial paper layout:
  - `"Our SOTA Open Weight model"`, `ORYZO-1` SVG lockup, 3 `.btn.is-dark.is-flipper` links (`Paper`, `MODEL (.OBJ)`, `Code coming soon` to `github.com/lusionltd/ORYZO-1`).
  - `Abstract`, `Acknowledgements`, `Peer Review`, and `BibTeX` block (`DM Mono`, frosted `BlurBox`).

### 2.12 Section 12 — `#footer` (`~981px`)
- **DOM (`o-grid`):**
  - `#footer-top`: CSS geometric Lusion `"L"` mark + `h2` (`"We caught your attention with a non-existent product. If we can sell a coaster, imagine what we can do for your brand."`) + `lusion.co` dark pill CTA.
  - `#footer-love` (cols 1–3, dashed border): `"Built by Lusion with love ♥"`, `"Share with friends If you like it"`, interactive `"Copy URL"` button (copies URL, flashes orange, shows `"COPIED!"` for 2s).
  - `#footer-email` (cols 5–9): Mailchimp JSONP newsletter form (`EMAIL` validation, loading arrow animation, status messages).
  - `#footer-contact-wrapper` (cols 5–8): `business@lusion.co`, `hello@lusion.co`.
  - `#footer-social-wrapper` (cols 9–10): `X`, `Instagram`, `Linkedin`.
  - `#footer-extra-wrapper`: `/terms_and_conditions.pdf`, `/privacy_policy.pdf`.
  - `#footer-caption` (cols 12–16): Satirical disclaimer.
- **WebGL (`FooterScene`):** Interactive instanced 3D falling coffee beans (`COFFEE_BEAN.buf` + `coffeeBean/DIFF.webp` + `HEIGHT.webp` + 3D volumetric light-field AO/shadow) repelled by cursor.

---

## 3. Complete Local Asset Inventory (`public/`)

All **199** assets downloaded locally into `public/` with verified intrinsic dimensions:

### Fonts (`public/fonts/`)
- `/fonts/halyard-display-variable.woff2` (223,516 B) — Display variable font (weights 100–900)
- `/fonts/halyard-text-variable.woff2` (224,404 B) — Body variable font (weights 100–800)
- `/fonts/Literata.woff2` (110,080 B) — Magazine cover serif (weights 200–900)
- `/fonts/DM-Mono-400-Latin.woff2` (14,820 B) — BibTeX monospace
- `/fonts/msdf/Inter.json` (14,130 B) + `/fonts/msdf/Inter.webp` (`256x256`, 23,974 B) — Coaster MSDF text atlas

### Rive & WASM (`public/rive/`, `public/wasm/`)
- `/rive/oryzo.riv` (59,177 B) — Artboards `"harvesting"` & `"text"`
- `/wasm/rive.wasm` (1,816,733 B) — Local Rive WASM runtime
- `/wasm/splat_sorter_bg.wasm` (38,543 B) — Local Gaussian splat sorter WASM

### Meta & PDFs (`public/meta/`, `public/`)
- `/meta/favicon-96x96.png` (`96x96`), `/meta/favicon.svg` (`180x180`), `/meta/favicon.ico` (`48x48`), `/meta/apple-touch-icon.png` (`180x180`), `/meta/web-app-manifest-192x192.png` (`192x192`), `/meta/web-app-manifest-512x512.png` (`512x512`), `/meta/og_image.png` (`1200x630`), `/meta/site.webmanifest`
- `/privacy_policy.pdf` (46,242 B), `/terms_and_conditions.pdf` (54,148 B)

### Editorial & UI Images/Videos (`public/images/`)
- `/images/video_thumb.webp` (`320x180`)
- **Wearable Gallery:**
  - `shoulder.webp` (`850x1100`), `shoulder_MOBILE.webp` (`463x600`)
  - `bikini.webp` (`1064x1376`), `bikini_MOBILE.webp` (`463x600`)
  - `bikini_on.webp` (`1064x1376`), `bikini_on_MOBILE.webp` (`463x600`)
  - `glasses.webp` (`850x1100`), `glasses_MOBILE.webp` (`463x600`)
  - `pocket.webp` (`850x1100`), `pocket_MOBILE.webp` (`463x600`)
  - `yoga.mp4` (`832x1072`, `5.08s`), `bite.mp4` (`850x1100`, `4.04s`)
  - `thumbs/{intro,yoga,shoulder,bikini_on,glasses,bite,pocket,outro}.webp` (all `340x440`)
- **Testimonies:**
  - `{astronut,pirate_king,youtuber,attention,flat_earth}.webp` (all `640x480`)
  - `{astronut,pirate_king,youtuber,attention,flat_earth}_MOBILE.webp` (all `64x64`)
- **Social Content:**
  - `edge.webp` (`1700x1080`), `sticker_1.webp` (`900x1080`), `always_on.webp` (`1920x1080`), `always_on_cover.webp` (`398x283`), `color.webp` (`900x1080`), `3090.webp` (`2250x1080`), `3090_cover.webp` (`588x154`), `perfect.webp` (`900x1080`), `drop_test.webp` (`2135x1080`), `drop_test_cover.webp` (`528x176`), `sticker_2.webp` (`900x1080`), `legacy_support.webp` (`2250x1080`)
  - All 9 `*_MOBILE.webp` variants (`600x800`)

### WebGL Textures (`public/textures/`)
- Global: `LDR_RGB1_0.png` (`128x128`), `brdf.png` (`256x256`), `smaa-area.png` (`160x560`), `smaa-search.png` (`66x33`), `thermal_gradient.webp` (`256x3`), `gobo/gobo_b_0.4630597.{avif,png}` (`512x512`), `gobo/gobo_c_0.38847005.{avif,png}` (`512x512`)
- Hero: `BASE.webp` (`3296x1460`), `BASE_MOBILE.webp` (`1280x1460`), `env_hero.webp` (`128x64`), `env_hand.webp` (`128x64`), `env_hand_spec_20.webp` (`256x128`), `AI_HAND.webp` (`2048x2048`), `AI_HAND_MOBILE.webp` (`1024x1024`), `pencil_{color,alpha}.webp` (`768x1980` / `192x1980`), `eraser_{color,alpha}.webp` (`1080x420` / `270x420`), `cutter_{color,alpha}.webp` (`1152x1536` / `288x1536`), `pen_{color,alpha}.webp` (`816x1440` / `204x1440`), `paperclip{1,2,3}_{color,alpha}.webp` (`600x351` / `150x351`)
- Wearable: `1.webp` (`850x1100`), `1_MOBILE.webp` (`425x550`), `1_clip.webp` (`256x256`), `1_clip_MOBILE.webp` (`128x128`), `pin.webp` (`384x384`), `rise.webp` (`256x92`), `wearable_text.webp` (`458x69`), `condom/condom_anim.webp` (`2048x64`), `condom/normal.png` (`32x32`), `condom/pattern.png` (`256x128`), `condom/{front,back}/{base,harmonics_0,harmonics_1}.{avif,png,_MOBILE.png}` (`256x256`, mobile `128x128`)
- Table & Coffee: `DESK.webp` (`2048x2048`), `DESK_HD.webp` (`2048x2048`), `PINBOARD.webp` (`1024x1024`), `WALL.webp` (`512x256`), `cork_closeup.webp` (`2560x1280`, mobile `800x1024`), `microscopic.webp` (`1024x256`), `WATERBEAR.webp` (`512x512`), `WATERBEAR_2.webp` (`1102x128`), `env_table.webp` (`128x64`), `env_grip.webp` (`128x64`), `coffee/BASE_COLOR.webp` (`256x256`), `coffee/BASE_HARMONICS_0_MOBILE.png` (`128x128`), `coffee/LABEL.webp` (`1024x512`), `coffee/cover-specular.webp` (`128x64`), `coffee/smoke/{base,harmonics_0,harmonics_1}.webp` (`83x184`)
- Coaster, Beans, Sketches, Bark: `coaster/{DIFF,HEIGHT}.webp` (`1024x1024`, mobile `512x512`), `coaster/STACK.webp` (`512x512`, mobile `256x256`), `coffeeBean/{DIFF,HEIGHT}.webp` (`128x128`), `sketches/sketches_{a,b}.png` (`512x512`), `sustainability/bark.webp` (`2048x2048`, mobile `1024x1024`)

### 3D Binary Models (`.buf`) & Gaussian Splats (`.sog`)
- `coaster.buf`, `coaster_hero_animation.buf`, `COASTER_FLIP_ANIM.buf`, `hero_camera.buf`, `hand.buf`, `hand_animation.buf`, `stack_camera.buf`, `COFFEE_BEAN.buf`, `COFFEE_BEAN_MOBILE.buf`, `BARK.buf`, `BARK_MOBILE.buf`, `sustainability_text.buf`, `sustainability_text_outline.buf`
- `wearable/{coaster_first,condom_front,condom_back}.buf`
- `table/{DESK,PINBOARD,WALL,TRAY_COVERS,water_bear}.buf`, `table/COFFEE/{COVER,CUP,LABEL}.buf`
- `featuresAnimations/{CAMERA_ANIM,COASTER_ANIM,COFFEE_ANIM}.buf`
- `splats/{props,props_MOBILE,table_reflection,table_reflection_MOBILE}.sog`

---

## 4. Next.js Rebuild Architecture Plan

1. **Restore & Configure Next.js (`package.json`, `next.config.ts`, `tsconfig.json`):**
   - Restore the initial Next.js 16 scaffold via `git restore`, keep all downloaded assets in `public/`.
   - Install `three`, `@types/three`, `gsap`, `@rive-app/canvas`, `@vimeo/player`.
   - Configure `next/font/local` for `halyard-display-variable.woff2`, `halyard-text-variable.woff2`, `Literata.woff2`, and `DM-Mono-400-Latin.woff2` in `src/app/layout.tsx`, plus exact metadata & favicons from `/meta/`.
   - Define all design tokens, fluid typography, 16/4-column grid, button/dashline primitives, and section styles in `src/app/globals.css`.
2. **Modular Engine & Section Components (`src/engine/` + `src/components/`):**
   - `src/engine/`: Clean TypeScript ports of the core runtime (`math`, `ease`, `input`, `scrollManager`, `splitText` via `gsap/SplitText`, `letterFlippers`, `webgl` Three.js engine with `.buf` & `.sog` worker loaders + all 7 scene modules + `BlurBox` postprocessing).
   - `src/components/chrome/`: `Preloader.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`, `ScrollIndicator.tsx`, `VideoOverlay.tsx`, `SvgSymbols.tsx`.
   - `src/components/sections/` (built & verified section-by-section):
     1. `HeroSection.tsx`
     2. `AiSection.tsx`
     3. `WearableSection.tsx` (using `next/image` with exact intrinsic dimensions + `WearableMagazine.tsx`)
     4. `FeaturesSection.tsx` (with 2D Bezier curve canvas & temperature slider)
     5. `EncryptionSection.tsx`
     6. `GripSection.tsx`
     7. `SustainabilitySection.tsx` (with `@rive-app/canvas` local WASM `/wasm/rive.wasm`)
     8. `TestimoniesSection.tsx` (using `next/image` with exact intrinsic dimensions for desktop & mobile)
     9. `SocialContentSection.tsx` (using `next/image` with exact intrinsic dimensions)
     10. `ProductSection.tsx`
     11. `OpenWeightSection.tsx`
     12. `FooterSection.tsx` (with `next/link`, Copy URL, Mailchimp JSONP form)
3. **Verification:**
   - `npx tsc --noEmit`, `npm run lint`, `npm run build` (0 errors, 0 warnings).
   - Live CDP verification against `npm run start` at `1440x900` and `390x844` verifying `overflowX === 0`, 0 console errors, 0 failed network requests, all images loaded, and visual comparison against the reference screenshots.
