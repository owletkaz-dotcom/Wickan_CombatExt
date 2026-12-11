# Combat Hotbar (Owlbear Rodeo extension)

A custom combat panel for Owlbear Rodeo: initiative shown as token portraits in a
narrow sidebar, a hotbar of clickable action icons, a shared roll log, a stat sheet
and an inventory whose equipped items appear on the hotbar.

## What each file does
| File | What it is |
| --- | --- |
| `theme.css` | **How it looks.** Colors, frame art, button art, font. This is the file you edit. |
| `preview.html` | A stand-in page to see `theme.css` changes instantly (see below). |
| `style.css`, `strip.css` | The layout of the main bar and the initiative sidebar. |
| `index.html`, `main.js` | The main bar: tabs, initiative buttons, roll log, hotbar, sheet, inventory. |
| `initiative.html`, `initiative.js` | The initiative sidebar with token portraits. |
| `background.html`, `background.js` | Opens the bar when you enter the room and shows/hides it. |
| `launcher.html`, `launcher.js` | What the sword icon runs: asks the background page to show/hide. |
| `bar.js` | Sizes and positions of the bar and sidebar. |
| `manifest.json` | Tells Owlbear about the extension. Rarely changes. |

## Changing the look quickly
1. In GitHub Desktop, click **Fetch origin** (and **Pull origin** if it appears) to get the newest files.
2. Open `theme.css` in Notepad or VS Code. Change a color, save.
3. Double-click `preview.html`. Press **F5** in the browser after each save.
4. Happy? In GitHub Desktop write a summary, click **Commit to main**, then **Push origin**.
5. Wait a few minutes (GitHub needs time to publish), then in Owlbear press **F5** and then **Ctrl + F5**.

The bar's top-right corner shows the version and a theme tag (`v7 / brown 1`). Change the
words of `--theme-label` in `theme.css` each time you edit: when you see the new words in
Owlbear, you know your upload has arrived.

## Adding it to Owlbear
Profile > Extensions > Add Custom Extension, then paste:
`https://owletkaz-dotcom.github.io/Wickan_CombatExt/manifest.json`

## If something looks old
Pages are cached by browsers for up to about 10 minutes after a change. Wait, then press
F5 and Ctrl + F5 in Owlbear. The version label tells you which files are loaded.

## World Formula (GM only) and sounds
- The GM sees a small "World Formula" panel next to the combat bar. Click its □ to open it.
- Make actions there: Dice roll, Attack + damage, Roll table (text/images), Dice with conditions.
- Players add them from Combat tab > "+ Add action". Edits by the GM show up live.
- Sounds: pick a built-in one (Gunshot, Explosion...) or use your own file: drop it in the `sounds` folder, commit/push, then type `sounds/yourfile.mp3`. Links to https://...mp3 also work.
