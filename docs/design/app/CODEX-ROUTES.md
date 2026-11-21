# Codex preview routes

Open [index.html](index.html#chat) for the interactive app. Open [codex-frames.html](codex-frames.html#me) to compare routes across six phone frames.

Built in `screens/codex.js`: access (S1–S3), people and communications (S46, S48–S51, S53–S54, S97–S98, N22–N24), email (S43, N17–N20), customer care (S55–S59, S91 sheet, N34–N35), and Me (S27–S29, S31, S76–S77, S80–S81, S92–S94, N12–N16). Some route variants provide a focused detail or settings view under the same screen ID.

The preview uses sample content. External sends, account changes, calling and workspace actions show an exact-content review or a clearly labeled preview result; they do not call the engine. `?state=loading`, `empty`, `offline`, or `error` previews the corresponding state on any Codex route.

Checks on 18 November 2026: JavaScript syntax passed; 61 Codex routes rendered without page errors; every visible route link had a registered destination; the Chat screen had no horizontal overflow at 360×640, 360×800, 375×667, 390×844, 412×915 and 430×932; a message confirm displayed the recipient and exact typed text.
