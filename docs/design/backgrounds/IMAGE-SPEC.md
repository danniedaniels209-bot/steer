# STEER background images: one spec for every screen size (iOS and Android)

The user generates the images; the code makes them fit every device. Follow this for every screen image.

## What to generate
| Variant | When | Size | Notes |
|---|---|---|---|
| **Phone master (required)** | every screen that has an image | **9:16, 1440 × 2560** (minimum 1080 × 1920) | Covers every phone shape from iPhone SE (16:9) to tall Androids (21:9) |
| Tablet / unfolded foldable (optional) | only if STEER ships a tablet layout | **3:4, 2048 × 2732** | Same scene, recomposed: subject centred, orange flow from the left edge |

No other sizes are needed. The build exports each master automatically at 720 × 1280, 1080 × 1920 and
1440 × 2560 in WebP (AVIF where supported), about 120–250 KB each, so low-cost Android phones and costly data plans
download only the size they need.

## Composition rules (so every phone shows it well)
- **Text and buttons are never in the image.** They're code, placed inside each phone's safe area: below the status
  bar, notch or camera hole, and above the home indicator or gesture bar.
- **Safe composition box:** keep the **subject inside the central 80% of the width** and between **7% from the top
  and 5% from the bottom**. Outside that box: only mist, soft darkness or continuing motion blur.
  - Tall phones (19.5:9 to 21:9) trim up to about 13% from each side of a 9:16 image.
  - The top and bottom strips sit behind the status bar and the home bar.
- **Text-safe zone:** keep the area where the screen's headline and content go empty (usually the top 45–60%,
  stated per prompt).
- **The orange flow** (a motion-blurred orange light streak or glow) appears in **every** image and **enters from an
  image edge**, so trimming only shortens it.
- **No text, logos, badges, number plates, watermarks or UI.** Branded objects (for example a car) should be
  unbadged.
- **Black and white,** strong horizontal motion blur, subtle film grain; the orange is the only colour.

## How the code shows them (every screen)
1. The image fills the screen ("cover"), anchored to the centre of the safe composition box.
2. **Tall phones:** sides trimmed. **16:9 phones:** the full image. **Tablets or foldables without a 3:4 variant:**
   the phone image is centred and the sides are filled with a blurred, slightly darkened extension of the same
   image (the method already used in onboarding).
3. A code mist layer guarantees the text zone stays calm on every size.
4. Orange streaks that need to move are drawn in code on top of the printed one.
5. The safe-area insets come from the phone (`env(safe-area-inset-*)` on web, `SafeAreaView` / insets in the app).

## Onboarding images (already made)
The three onboarding images have their headline printed in them, so they keep their exact shape and fit inside the
safe area (soft blurred edges where the phone shape differs). **Text-free 9:16 versions** of Welcome, What matters
and How far should STEER go would let them behave exactly like every other screen, with no patch over the printed
headline.

## File naming
`<screen>-9x16.png` (for example `today-morning-9x16.png`, `approvals-9x16.png`); optional `<screen>-3x4.png`.
Put the originals in `docs/design/backgrounds/images/`; exported sizes are generated from them.

## Screen sizes to design and test (frames)
Sizes are in points (iOS) or dp (Android); 1 point/dp = 2–3 real pixels. Layouts are fluid, so these are the frames
to check, not separate designs.

| Frame | Size (pt/dp) | Ratio | Represents | Use |
|---|---|---|---|---|
| **Android standard** | **360 × 800** | 20:9 | most low-cost and mid Androids (Samsung A, Tecno, Infinix, Redmi) | **main design frame** (STEER's main users) |
| Android small | 360 × 640 | 16:9 | older budget Androids | must still work (no clipped buttons) |
| Android large | 412 × 915 | 20:9 | Pixel, Samsung S | check spacing |
| iPhone SE | 375 × 667 | 16:9 | smallest iPhone in use | must still work |
| iPhone standard | 390 × 844 / 393 × 852 | 19.5:9 | iPhone 12–16 | second design frame |
| iPhone Plus / Pro Max | 430 × 932 | 19.5:9 | big iPhones | check spacing |
| Tablet / unfolded foldable (optional) | 768 × 1024 | 3:4 | iPad mini, open foldables | content max width 560, centred |

**Safe areas to respect in every frame:**
- **iPhone:** status bar or notch 47–59 pt at the top, home indicator 34 pt at the bottom. SE: 20 pt at the top, 0 at the bottom.
- **Android:** status bar 24–32 dp at the top. Gesture bar about 16–24 dp at the bottom, or **48 dp with three-button
  navigation**, still common on budget phones.

**Layout rules:**
- Side gutters 20 dp, or 16 dp at widths of 360 dp and below.
- Content max width 480 dp on phones, 560 on tablets.
- Tap targets at least 48 dp.
- Test at 200% text.
- Nothing fixed to the bottom may sit inside the bottom safe area.

## Other image sizes (when needed)
| Item | Size |
|---|---|
| Screen backgrounds | one 9:16 master, 1440 × 2560 (the build exports 720 × 1280, 1080 × 1920, 1440 × 2560 WebP) |
| Icons and logo in the UI | SVG (vector), no bitmaps |
| App icon | iOS 1024 × 1024 PNG (no transparency); Android adaptive icon 432 × 432 foreground + background layers (safe zone: central 264 × 264) |
| Splash / launch screen | logo as SVG centred on the misty grey colour; no full-screen image (it loads before images can) |
| Photos inside cards (products, people) | 1:1 or 4:3, 1200 px on the long side |
