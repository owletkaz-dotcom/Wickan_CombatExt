# Marks & Cards (Owlbear Rodeo extension)

A custom combat panel for Owlbear Rodeo: initiative shown as token portraits in a
narrow sidebar, a shared Board for rolls and cards, a D20 and a hand of cards, a stat sheet
and an inventory page (empty for now).

## What each file does
| File | What it is |
| --- | --- |
| `theme.css` | **How it looks.** Colors, frame art, button art, font. This is the file you edit. |
| `preview.html` | A stand-in page to see `theme.css` changes instantly (see below). |
| `style.css`, `strip.css` | The layout of the main bar and the initiative sidebar. |
| `index.html`, `main.js` | The main bar: tabs, initiative buttons, roll log, board, D20 + hand of cards, sheet, inventory page. |
| `fusion.js` | The card fusion rules (D3 / D6 / D10) and the exploding D10. |
| `turns.js` | The initiative turn rules (70% chance, grey-out, new round). |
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

## Initiative rules
- "Add selected tokens" rolls 1d20 for each selected token (or uses the number in the small box).
- Press **Start round**: one token is picked at random. The highest number has a 70% chance; the other 30% is shared by the rest (higher numbers get more of it). Change the 70% at the top of `turns.js`.
- **End turn** greys that token out for the rest of the round and randomly picks the next one.
- When every token has played, the next round starts and everyone is un-greyed.

## Card fusion
- Wait 0.7 s after playing cards (`FUSION_WAIT_MS` in `fusion.js`), then cards you played this turn can fuse and their results add up.
- 2-3 D3 -> "2D3" / "3D3". A D6 + a complete 3D3 -> "D6+3D3" (3D3 has priority); otherwise D6 + a D10 -> "D6+D10". Each card fuses once.
- Every fusion draws the fuser one random card (if the hand has room).
- A D10 that rolls 10 flashes silver and rolls again, adding to the result.

## Limits
- Per turn, each player: 2 discards and 1 refill (`DISCARDS_PER_TURN` / `REFILLS_PER_TURN` at the top of `main.js`).
- Each stage of the board holds 5 cards. When full, the hand is greyed out except cards that can fuse with a card on the board (those fuse directly, with no new tile).

## Cards (see `cards.js`)
- Attack: **Finesse** 1D3 (fuses with other Finesse, up to 3), **Precision** 1D5 (fuses once with 3 Finesse, else a Strike), **Strike** 1D10 (rolls another D5 on a 10). Finesse, Precision and Strike can only be played on your own turn.
- Cards show as F, P, S, D, B (A) with the dice under the letter. Auxiliary (A) exists but is not in the deck yet (`inDeck: false` in `cards.js`).
- **Base** 1D5: never fuses with Attack cards. As a reaction it fuses into a Defense card (anyone's) and can only be played when a Defense is on the board. Every time a Base is played, each Base on that stage (the new one too) gains +1 and flashes "+1". It also gets +1 when it fills the 5th spot.
- Fusing draws cards once per fusion total: 2 cards = 1 draw, 3 or more = 2 draws, even if the cards joined one at a time.
- Base bonus: each Base on a stage gets +1 for every Base on that stage (so 3 Base = +3 each), as long as the stage has other cards.
- **Damage counter**: the number in the middle of the Board = Attack cards (F, P, S, B) minus Defense, never below 0. It resets to 0 when a turn ends or Clear is pressed.
- Auxiliary: **Defense** 1D10 (reaction only, fuses with other Defense up to 3; rolling a 10 is a *perfect defense* that negates ALL damage), **Auxiliary** 1D10 (+1 for each Auxiliary card on the board, action or reaction).

## Turn and reaction rules
- Only the GM can press Next turn and Clear. The player whose turn it is can press Next turn to tell the GM they are done: the GM's Next turn button turns black.
- When it is not your turn, players may drop ONE card on the Reaction board (Base cards that join a Defense don't count). The GM can fill the whole stage (5 cards).
- GM: right-click **Clear** to flash it black and discard everyone's hand (the initiative is not cleared).
- **Counter Attack**: Finesse can be played in a reaction as the ONE counter attack on the board. Only your own Finesse (up to 3) and a Precision (once you have 3×Finesse) can fuse with it; other players' cards can't. Its total shows in the left half of the centre counter (split by a vertical line) and only appears when a counter attack is played. It does not add to the damage.
- Precision joining a 3×Finesse draws 2 cards.

## GM controls
- **Clear**: left-click = clear the board only (initiative untouched), middle-click = clear the initiative and the board, right-click = discard everyone's hands.
- **Two hands (GM)**: right-click Prev turn or Next turn swaps between Hand 1 and Hand 2 (a tag above the hand shows which). Left-click does the normal Prev / Next turn. Each hand has its own cards and its own discard/refill limits, but cards from both hands fuse with each other as the GM's cards.
- Prev turn and Next turn are black. Next turn flashes silver when the player whose turn it is says they are done.

## Reaction allowances (non-GM players)
- One Defense (more Defense cards fuse into it, up to 3×) and one Counter Attack (Finesse, fuses up to 3× then a Precision) per player. Each player can have both.
- Defense can be played even when the reaction stage already has 5 cards. The row just gets narrower, it never wraps.
- Base cards played as a reaction fuse into a Defense (single, 2×D or 3×D), up to 3 Base per Defense: 3×D+3×B at most.
- When an opponent has a Counter Attack on the board, the player whose turn it is may play Defense on the main stage. It does not fuse with Base cards there, and it takes damage off the Counter Attack counter (a perfect 10 negates it).
- A main-stage Defense shows as a small white shield (with its number) on the divider line, far right, and does not use up any of the 5 card slots. The Counter Attack damage is a white upside-down triangle on the divider line, far left (only while a counter attack exists).
- Tokens added to the initiative (or given a new number) flash silver in the strip and their number rolls up.
- Players who have no token in the initiative can't play cards (or roll the D20) once a round is running. The GM always can.
- **Refill priority**: the three icons at the bottom left, under the D20 (click to cycle). Swords = Offensive (Strike and Finesse are 3x as likely on refill), left shield = Defensive (Defense and Base), shield with + = Neutral (random). The active icon is white. Cards drawn from fusions are always random.
