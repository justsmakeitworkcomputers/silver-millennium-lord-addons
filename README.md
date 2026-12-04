# Silver Millennium LORD Add-ons

Twelve "Other Places" add-ons for **Legend of the Red Dragon** as it runs in
[Synchronet](https://www.synchro.net/)'s JavaScript version (LORD JS), written for
Silver Millennium BBS (`bbs.silvermillennium.net`).

Each one plays differently, and most have something shared by every player on the
board: a realm-wide meter, a boss ladder, a record board, or a single prize only one
player can hold.

| Add-on | Theme | How it plays |
|---|---|---|
| `moonkdm` | The Moon Kingdom | Original setting: daily visits to a kingdom on the moon |
| `dbzworld` | Dragon Ball Z | Training, a five-round tournament, and Dragon Radar searches that can go wrong in show-style ways |
| `masaki` | Tenchi Muyo | Story episodes, space battles with upgrades, and house life |
| `valley` | Nausicaä of the Valley of the Wind | Push-your-luck glider flights and a shared Corruption meter |
| `mononoke` | Princess Mononoke | Daily dilemmas, two trust meters and a shared Balance |
| `alchemy` | Fullmetal Alchemist | Equivalent-exchange puzzles and a shared Promised Day countdown |
| `kenshin` | Rurouni Kenshin | Duels where you read your opponent's tells; a shared boss ladder |
| `lodoss` | Record of Lodoss War | Pick a party for each room; one circlet that only one player can hold |
| `ninja` | Ninja Scroll | Deduce each devil's weakness from clues, some of them false |
| `rayearth` | Magic Knight Rayearth | Command all three knights in turn-based battles; shared Hope |
| `seiya` | Saint Seiya | Climb the Twelve Houses against the clock; shared record board |
| `hearthollow` | Original | A village where you court and marry residents |

All are text only. Characters appear by name; the text avoids pronouns, and names are
coloured pink for women and blue for men.

## Install

1. Copy a folder into your LORD directory, e.g. `/sbbs/xtrn/lord/kenshin/kenshin.js`.
   The folder must be writable by the BBS (on Linux: group `sbbs`, `chmod 2775`).
2. From the LORD directory, register it in Other Places:

   ```sh
   jsexec lord.js +IGM kenshin/kenshin.js
   ```

3. Each add-on creates its own `<name>.dat` save file on first use. Delete it to reset
   that add-on for everyone.

Rewards scale with LORD's forest-fight gold and experience for the player's level.
Tunable settings (chances, limits, daily counts) are near the top of each file.

## Requirements

Synchronet with LORD JS (SpiderMonkey 1.8.5, ES5). No other files are needed.

## Credits and disclaimer

Written for Silver Millennium BBS, 2026. LORD by Seth Robinson; LORD JS by Stephen
Hurd (Deuce). The anime and film themes are unofficial fan tributes: the stories and
characters belong to their creators, and these add-ons are not affiliated with or
endorsed by them.
