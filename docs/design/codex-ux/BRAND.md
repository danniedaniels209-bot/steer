# Monochrome STEER

Use the supplied three-part silver mark as the app identity. The design should feel precise and calm: black canvas, warm-neutral white text, silver highlights, deliberate space and a few translucent layers. The user's orange reference informs the large question, reachable composer and focused voice view; its crypto copy and orange palette do not transfer to STEER.

## Entire supplied folder

Source: `C:\Users\USER\Downloads\STEER-Silver-Icons\STEER-Silver-Icons`. All 32 files were enumerated; metadata for every PNG and the README were read. All 31 images were visually reviewed in the [contact sheet](icon-folder-contact-sheet.png). Originals remain unchanged.

| Contents | Files | Dimensions / purpose |
| --- | ---: | --- |
| Root master | 1 | `STEER-Silver-1024.png`, 1024 square, opaque black |
| iOS | 13 | 20, 29, 40, 58, 60, 76, 80, 87, 120, 152, 167, 180, 1024 square |
| Android legacy | 5 | 48, 72, 96, 144, 192 square, opaque black |
| Android adaptive foreground | 5 | 108, 162, 216, 324, 432 square; transparent white/silver mark |
| Android adaptive background | 5 | Matching sizes; solid black. Their blank appearance is intentional. |
| Store | 2 | App Store 1024; Google Play 512 |
| README | 1 | PNG usage guidance; explicitly says integration configuration is not included |
| **Total** | **32** | **31 PNGs plus README** |

There are no SVGs, editable vector originals, font files, animation assets, Xcode asset-catalog metadata or Android resource configuration in this folder. The root and App Store masters have identical file hashes; the iOS 1024 file has a different file hash, but its decoded RGB pixels match the root master exactly. Use the root master as the reference until icon integration is explicitly undertaken. Never put an adaptive foreground onto a second icon background and then crop the composition twice.

## Type and material system

**Codex proposal: Inter for the functional interface; Bebas Neue only for optional short display moments.** Keep navigation, buttons, money amounts, paragraphs, forms and approval text in Inter. Inter is distributed free and open source under the SIL Open Font License; retain the license when bundling it. [Official Inter project](https://rsms.me/inter/), [source and license](https://github.com/rsms/inter).

Bebas Neue is the user's suggested display direction. The static preview bundles the Google Fonts Inter variable build and Bebas Neue Regular with their unmodified SIL Open Font License files in `preview-assets/`. Neither font was installed into Windows or integrated into the mobile app. These specific builds are licensed under OFL 1.1; this does not establish the license of other paid variants. [Google Fonts Inter source](https://github.com/google/fonts/tree/main/ofl/inter), [Bebas Neue source](https://github.com/google/fonts/tree/main/ofl/bebasneue).

Bebas Neue's narrow uppercase appearance suits a two-word welcome or a small editorial section label; avoid it for instructions, long titles or sensitive amounts. In the sample it labels only LISTENING. A coherent single functional family matters more than showing many typefaces. Manrope can be evaluated as an alternative to Inter, rather than adding a third competing family here.

Suggested type roles: hero 34/38 semibold; page title 28/34; section heading 20/26; body/input 16/24; supporting text 14/20; minimum nonessential caption 12/16. Use tabular numerals for aligned receipts and report columns. These are starting tokens; accommodate system text enlargement without clipping controls or hiding approval consequences.

| Token | Dark default | Purpose |
| --- | --- | --- |
| Canvas | `#080808` | Main background |
| Surface | `#151515` | Readable lists, forms, chat results |
| Raised | `#222222` | Sheet and selected-row separation |
| Primary text | `#F5F5F2` | Main content |
| Secondary text | `#BDBDB8` | Dates and descriptions |
| Hairline | `#4A4A47` | Decorative separators; never the sole boundary for a critical control |
| Primary action | White fill, near-black label | One clear main action per view |
| Focus | Double white/dark outline | Visible on both black and silver |

Status uses an icon, a word and placement: `Awaiting approval`, `Running`, `Done`, `Failed`, `Outcome unknown`. Do not rely on subtle gray differences. Destructive controls say the consequence in text. Charts use solid, dashed and dotted series, direct labels and an exact-value list.

Glass belongs to the bottom dock, a voice control capsule, and a raised overlay over visible depth. Forms, dense tables and long replies use opaque surfaces. Suggested glass: neutral translucent fill, background blur, a restrained top-edge highlight and soft shadow. Pure black behind clear glass produces little useful depth; add a subtle silver radial light behind the hero, not random glare behind text. Reduced-transparency mode replaces glass with opaque surfaces. No blur behind every row, nested translucent cards or moving shine across approval text.

Corners: 24 for hero/sheet surfaces, 16 for cards, 12 for fields; a pill is reserved for compact status or composer controls. Spacing uses 4/8/12/16/24/32. Compact lists retain generous tap areas; touch targets aim for at least 48 logical units. Platform safe areas, keyboard, screen readers and right-to-left layouts take priority over mockup symmetry.

Motion communicates a state change: a short press response, 180–240 ms sheet transition, restrained spring for the voice capsule only. No animation blocks input or delays an approval. A static silver halo replaces the listening pulse when reduced motion is enabled. Listening, uploading, thinking and speaking each have different labels; the orb alone never explains what the agent is doing.
