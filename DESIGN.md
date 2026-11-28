# Farm Manager: design notes

Working title. Companion to the Perennial Profit Planner (`../crop-profit-analysis/app`).
Status: brainstorm in progress. Started 2026-09-16. This document is the source of truth for
what the tool is, what it is not, and what has been decided. Update it as decisions change.

---

## 1. Purpose

The planner answers "should we plant this and what will it earn". This tool answers the three
questions the planner cannot:

1. **Where is everything?** Blocks, rows, individual trees, and the structures and areas
   around them, on a map.
2. **What needs doing?** The farm's running task list, recurring care, projects, and
   long-term items.
3. **What actually happened?** Work logs, harvests, and tree histories, captured with almost
   no effort, so that real labor and yield can be compared against the planner's estimates and
   so that organic certification records exist without a separate effort.

**The fence.** A feature belongs only if it helps lay out, find, work on, or measure the farm's
plantings, or run the task list that keeps the farm going. Anything else is out, however
useful it might be to a farm.

**Non-goals** (explicitly out, at least until the core is proven):

- Sales, invoicing, accounting, point of sale (a POS system covers this).
- Payroll and timesheets. Hours are for analysis and records, never for pay.
- Equipment maintenance, inventory, parts, fuel.
- Structure maintenance schedules. Structures are places where work happens, nothing more.
- Irrigation control, sensors, weather stations, IoT of any kind.
- Timers and background location tracking (see §4).
- Multi-variety trees (one variety per tree; a topworked tree changes variety, it does not add
  one).

---

## 2. Decisions so far

| Date | Decision | Why |
|---|---|---|
| 2026-09-16 | Public tool, piloted at Threefold Farm. | Same posture as the planner. The model must serve pome and stone fruit orchards too, not only Threefold's crops. |
| 2026-09-16 | One web codebase, installable PWA. Phone-first capture screens; desktop for layout, review, and reports. | Two devices, two people, one of whom may rarely use the phone. No native app. |
| 2026-09-16 | Local-first. Every write is an immutable event. Devices sync by exchanging events through a pluggable adapter. Google Drive is the first adapter. | Keeps the self-contained feel of the planner, avoids hosting other farms' data, makes two-phone sync conflict-free. See §8. |
| 2026-09-16 | No timers. No background GPS. | Remembering to start and stop a timer is a non-starter, and web apps cannot read location with the screen off. |
| 2026-09-16 | Task buckets mirror the existing Google Keep structure. | It already works. Do not invent a taxonomy. See §3.3 and §12. |
| 2026-09-16 | A work log is the side effect of checking a task off. One optional duration chip and a people chip. | This is the "mostly automatic" answer. |
| 2026-09-16 | Weekly review instead of a daily nudge. Evening notifications are annoying. | User preference. |
| 2026-09-16 | Recurring items are a standing list, sorted by how long since last done, active within a season. An interval is optional and only affects sorting and a "due" hint. | Care work follows the plant and the weather, not the calendar. Nothing nags. |
| 2026-09-16 | Long-term items are undated but can carry a season tag ("before cold weather", "late fall"). | Weather-dependent jobs like painting and burning. |
| 2026-09-16 | One log can have several people. Labor hours = duration × people. | Both owners often work a task together. |
| 2026-09-16 | Structures and named areas are places, and most tasks target one of them or nothing at all. That is expected. Their hours allocate to overhead. | The Keep note shows about half of all tasks target a barn, greenhouse, or area, and a quarter target nothing. Only a quarter target a planting. |
| 2026-09-16 | Map and places are iteration one. Placement by eye on satellite imagery. | Plantings are old enough to be visible from above. Cut and dried compared to tasks. |
| 2026-09-16 | Tree id = block code + row + position, e.g. `PP1-3-12`. Row and position numbering convention stored per block. | Rows are not physically labeled today; a scheme is needed. Some blocks run east-west, some north-south. |
| 2026-09-16 | Keep the legible metal tags. NFC or QR tags are an optional confirmation layer that opens the tree page. | Legibility matters when collecting scionwood. Phones read NFC, not UHF RFID. |
| 2026-09-16 | A graft plan is part of the model: planned variety per position for a coming year, converted to a graft event when done. | The "Graft List 2027" in Keep is tree-level layout planning and belongs on the map, not in a note. |
| 2026-09-16 | Harvest is logged the way the boxes are labeled: variety + block + weight, or per tree in trial blocks. Units per crop (lb, half pint). | Matches the current paper record. |
| 2026-09-16 | Planner link is a side-by-side comparison with an explicit "push actuals to planner" action. | Keep the apps separate; share ids and a JSON exchange. |
| 2026-09-16 | Phenology and observations are not first-class. A dated note or photo on a tree covers it for now. | Would clutter the interface. Revisit if notes prove insufficient. |
| 2026-09-16 | "Catch up activities" folds into `now`. "Farm Trials" is a project (or several). | Catch-up was a post-vacation Monkeys list, not a standing bucket. |
| 2026-09-16 | In trial blocks, harvest is logged per variety within the block and split equally across that variety's trees to derive per-tree yield. No per-tree harvest entry. | Simplicity. A variety in the persimmon block is often a single tree anyway. |
| 2026-09-16 | Iteration one draws the six planner blocks plus jujubes. Citrus in the gray house is many single-variety trees and can be added later as loose positions inside the greenhouse. | User's call on scope. |
| 2026-09-16 | The basemap is a configurable tile source. Presets: Pennsylvania's PEMA imagery, Esri World Imagery, USGS, MapTiler, any custom XYZ or WMS URL. Google is not a preset. | Google forbids offline caching and needs a billing account; the unofficial keyless endpoint other hobby tools use is unlicensed. See §8.1. |
| 2026-09-16 | Imagery compared over the farm: Google is the most recent and the only source with zoom 20; PEMA is the sharpest per pixel but 2018–2020; Esri is good at zoom 19; USGS is unusable. | Measured, not assumed. See §8.4. |
| 2026-09-16 | Google satellite imagery through the official Map Tiles API is the default online basemap, on desktop and phone. A Google Cloud billing account is accepted. Usage is held inside the free tier by a hard daily quota in the Cloud console, never by hoping. | Most consistently current imagery, and what people already know from their phones. The card on file must never be charged by accident. See §8.6. |
| 2026-09-16 | When Google tiles are unavailable (daily quota reached, offline, or an error), the map falls back automatically to a free source (PEMA in Pennsylvania, Esri elsewhere) or to drawn features over a plain background. Google tiles are never stored by the service worker. | Google's terms forbid caching; the quota is a soft ceiling on Google, not on the app. |
| 2026-09-16 | If the tool takes off, revisit paid Google usage or a bring-your-own-key option. Add a donation link on the About page at some point. | User's call. Not iteration one. |
| 2026-09-17 | A block is planted by default: every position is a tree record from the moment a row exists, and a row's default variety flows to trees that have none of their own. "Planned" is an opt-in status for layouts on bare ground, and marking a planned block planted records everything at once. | Drawing rows over real trees felt like creating the trees, so having to declare them real afterwards was wrong. Planned stays for comparing layouts. |
| 2026-09-17 | Sync is a hosted adapter on Cloudflare: Pages Functions in this repository, D1 for the event log and membership, R2 for photos. Google sign-in for identity only; farms are shared by invite link; the owner can remove members. Google Drive is dropped. | Drive's `drive.file` scope (the only one without a security audit) cannot see files another account created, nor files added later to a picked folder, so "each person on their own Google account" cannot work through Drive. Hosting brings custody of other farms' data, accepted with the protections in §8.3. |
| 2026-09-21 | Six places, not ten: Map, Tasks, Harvest, Records, Varieties, Settings. Search is a box in the header, blocks live on the map, work logs and harvest reports and the planner comparison share one Records page, and Tasks renders the week on a phone and the board on a desktop. | Ten flat tabs spanned daily to once-a-year work with nothing to say which was which. Nothing was removed, only put where it is looked for. |
| 2026-09-21 | The map shades blocks by open tasks or by this year's harvest, and tapping a block shows what is waiting there. | The map answered only "where is this tree", so it was worth opening once a season. Both layers are built from records the farm already keeps. |
| 2026-09-20 | Corrections reach the planner by round-tripping its own backup: the field book reads the file, applies only the ticked changes to its raw JSON, and writes it back for the planner to restore. | The planner's import replaces the whole farm and strips unknown keys, so there is no merge to aim at. Round-tripping works today with no planner change; the field book warns when the backup was not exported the same day, because later planner edits would be lost. |
| 2026-09-20 | Each work category is marked complete, partial, or not tracked, and only complete ones may change a planner estimate. | Tim records the jobs that move the needle, not every last hour. Without this a half-logged category would quietly make the plan look cheaper than reality. |
| 2026-09-20 | Harvest entry copies the paper sheet: one entry per weighed box, the number written on the box, tallied by variety for the day. Variety and place are optional, so figs can be a plain count of half pints. Units are per crop, changeable per farm. | It is what the packing table already does; anything else would be extra work at the busiest moment. |
| 2026-09-20 | The phone tabs become Week, Harvest, Map, Search, Settings. Blocks keeps its desktop nav place, search, and a link from the map. | Harvest must be one tap away in season; the block grid is rarely the phone's entry point. |
| 2026-09-19 | Task buckets ship with Threefold's Keep names as the default labels (Monkeys, Mini Tasks/Projects, Long Term, Spinning Plates, Projects), renameable per farm in Settings. | Zero relearning for the pilot farm; other farms rename them. |
| 2026-09-19 | The person a device logs as comes from the Google sign-in: matched to a person by email or name the first time a log is filed, created if new, remembered per device, switchable with one tap on every done sheet. | No separate "who are you" step; the owner who rarely carries the phone is still one tap away. |
| 2026-10-05 | A week planner: tasks are put on working days, not times; unfinished ones roll to the next working day by computation, not by written events; the phone's home becomes Today. Anyone can plan; no roles. See §3.10. | Threefold wants "what is on my plate today" in front of everyone, with two or three tasks a day across a small crew. Computed rollover means no overnight job and no two phones disagreeing. |
| 2026-10-05 | A task that has rolled three working days stops riding along and asks "Still on?"; tasks with no owner say "Anyone" with "I'll take it"; nothing shows who was late. | Rollover piles and unclaimed work are what make shared lists get ignored; visible blame is what makes them resented. |
| 2026-11-28 | A season planner (§3.11): work is put on weeks, 20 weeks ahead, against the crew time each week has. Projects get no start or due dates; when the work is placed is the plan. Estimates are crew time, a duration times the people it takes. Projects can come back every year by themselves. | Winter is project season. A manager wants to see that the off-season work is all placed and the weeks are full but not overfull; dates typed onto projects would be a second plan to keep in step with the first. |
| 2026-09-17 | Sign-in is a server-side OAuth code flow. The session comes back to the app as a one-time code in the return URL and is kept as a bearer token, never a cookie. | Popups do not work inside an installed iPhone app and Google's browser-only tokens expire hourly; a code in the URL works whichever browsing context ran Google's page. |

---

## 3. Domain model

Everything is plain JSON, validated with zod, materialized from an event log (§8).

### 3.1 Places

```
Farm
├── Block            code, name, plannerPlantingId?, numbering convention, outline?
│   ├── Row          number, polyline, tree count (or spacing), default variety?, start end
│   │   └── Position index, coordinate (generated, may be nudged)
│   └── Position     loose positions for blocks without rows (yard trees, trial spots)
└── Feature          name, kind (building, greenhouse, area, fence, windbreak, other),
                     point or polygon
```

- **Block.** A named group with a short code. It may contain rows, loose positions, or both.
  A block called "Yard" with code `Y` and loose positions `Y-1`, `Y-2` holds the trees by
  buildings. A block may link to one planner planting; the six current planner plantings are
  six blocks. Older plantings that the planner does not model (elderberries, jujubes, the "old
  berry" rows, the windbreak) are blocks too, with no planner link.
- **Row.** A polyline drawn over the satellite image, with a vertex wherever the row turns.
  Each row has its own length. Positions are generated along the line from the tree count
  (spacing derived) or from a spacing (count derived). Individual positions can be nudged.
  A row may have a default variety; trees inherit it unless overridden, which handles both
  single-variety rows and half-and-half rows.
- **Numbering convention, per block.** Rows are numbered from a chosen side (e.g. from the
  west for north-south rows, from the north for east-west rows). Positions are numbered from
  the row's start end (e.g. the road end). The convention is stored on the block and shown on
  every tree page ("row 3 starts at the road end").
- **Feature.** Barns (berry, black, goat, green, run-in), greenhouses (gray house, blue house),
  the compost and wood chip area, the back property, the windbreak, fence lines. A feature is
  a map landmark and a place a task, log, or harvest can point at. A greenhouse can contain a
  block (Gray House Figs, Blue House Figs). Features carry no schedules, inventories, or
  maintenance records of their own. Each has a name, a short description shown beside the name
  on the map, and notes. All three, and the shape itself, are editable after it is drawn
  (2026-09-21): Reshape loads that one feature into the map editor, where a corner resizes it
  and the body of the shape moves it onto the imagery. Polygons are draggable for that reason,
  which also lets a block outline be shifted. The details also give a polygon's area, in square
  feet and in acres once it is over a tenth of an acre; the block list gives each block's size
  beside its row count. `areaLabel` switches at a tenth of an acre: a greenhouse bench or a
  trial row is a number of square feet, and nobody thinks of 4,000 sq ft as 0.09 ac.

  **Row direction on a new planting** (2026-09-21). The heading was locked from the first two
  coordinates of the shape being drawn, but Terra Draw creates a polygon on the *first* click
  with every corner at that point and then has one corner follow the cursor. So two
  coordinates existed immediately, and the heading was locked to wherever the mouse happened
  to be a moment after the first click. Sometimes that was roughly the direction the row was
  going, which is why it was intermittent rather than always wrong.

  The library reports `committedCoordinateCount` on the shape while it is being drawn, which
  counts corners actually clicked. The heading now waits for two of those. Measured in the
  browser: after one click the shape already has four coordinates and a committed count of
  one, and the count then rises with each click. Where the count is unavailable the heading
  does not lock at all, which is no worse than the old fallback of reading the finished ring.

  **Turning rows afterwards** goes a quarter turn each way rather than forty five degrees,
  because a row running one way is the same row running back, so ninety degrees covers every
  direction a row can run. Forty five could not reach a heading that came out square to the
  one wanted. There are also buttons to square the rows to an edge of the outline, longest
  side first.

  **An edit session opens with something selected.** Terra Draw draws corner and midpoint
  handles only on the selected shape, so a session that opened with nothing selected looked
  inert: the shapes were loaded and the hint told you to drag a vertex, but there were no
  vertices to see until you happened to click one. "Reshape rows and outline" now opens on the
  block's outline, and the hint says a row can be clicked to work on that instead.

  **Side lengths on the map** (2026-09-28). A block that is not on the imagery yet, or not
  planted yet, is drawn to dimensions you already know, so every side is labelled in feet as
  it is drawn, live to the cursor. Outlines and areas include the side back to the first
  corner; a row with a bend also shows its whole length "in all" at the far end. The labels
  follow a shape being dragged in Reshape, appear on a row or outline when it is clicked, and
  stay on the outline while rows are being tuned. They live in their own `measure` source, set
  from `useEditor().measure`, so a mouse move redraws one small layer rather than the map.
- **Area.** Each block has an area, taken from the planner planting when linked, otherwise
  computed from rows (length × row spacing) or a drawn outline. Used to split farm-wide labor.

**Block or feature?** The question is whether hours spent there should land on a crop. A block
is a place that grows something you harvest, so hours logged against it are allocated to that
crop and can be compared with the planner (§3.4, §6). A feature is a landmark with no crop of
its own: barns, the compost area, fence lines, the back property. Hours against a feature go to
overhead, which is the right answer for cleaning out a barn and the wrong answer for pruning.
A place can be both, and the two greenhouses are: the greenhouse is a feature if you want the
structure on the map, and the figs inside it are a block either way. When in doubt: if trees
live in it and you pick from it, make it a block.

Only a block carries a harvest into the planner comparison, because `harvestedIn()` matches on
the harvest's block or its tree. A harvest filed against a feature still appears in the harvest
reports and the CSV, but no planting claims it. So the Harvest page offers a greenhouse as a
place only when the crop has no block anywhere (2026-09-20). Offering it alongside its own
block gave one picking two chips, and tapping the wrong one lost the weight quietly. Geometry
decides nothing here: outlines are a convenience for narrowing variety chips, never an
allocation rule.

### 3.2 Trees, varieties, and the graft plan

- **Variety.** Species, name, aliases, scion source (where it was ordered from), traits, notes.

**Traits** (2026-09-22). What a cultivar is like, in the farm's own words: "precocious",
"upright", "vigor: high". A colon makes the part before it a heading, so a trait can carry a
value when comparison matters; nothing requires one.

Deliberately not fixed columns. Persimmons are the variable ones and would want eight fields;
a fig wants none, and every other species would carry the empty boxes forever. A list is
simply empty when there is nothing to say.

Also deliberately **one namespace for the whole farm**, not a vocabulary per species. If
"precocious" on a persimmon were a different record from "precocious" on a pawpaw, filtering
for it would find one species, and the vocabulary would have to be built before it could be
used. Instead the suggestions are ordered: what this species already uses first, then the
rest of the farm. The species-appropriate list is a consequence of working, not a
configuration.

The payoff is the **variety sheet**: species, variety, type, traits, source, trees standing,
first planted, notes, as a CSV from the Varieties page. Traits nobody can get back out of the
app would only be tidier notes.

Search covers traits, and variety and tree notes, which it did not before. Only task notes
were searchable, so anything written about a cultivar was findable only by opening it.
- **Tree.** Occupies one position. Fields: variety, status (alive, struggling, dead, removed),
  planted date, grafted date, first fruit year, rootstock (optional; Threefold ignores it,
  pome and stone fruit farms will not), notes.
- **Tree history.** A list of dated events: planted, grafted to variety X, died, removed,
  scionwood collected, note, photo, status change. The current variety is derived from the
  latest graft. Replacing a dead tree creates a new tree record in the same position; the
  position's page shows both, so "what has happened at PP1-3-12 since 2019" is one screen.
- **Tree id.** The position label (`PP1-3-12`). Stable for the life of the position.
- **Graft plan.** A planned graft is `{ year, varietyId, positionId }`. Plans are made on the
  block grid or the map by painting a variety onto positions ("Gwang Yang, whole row, first old
  berry south row"). The plan shows as a hatched overlay, produces a count per variety (the
  scionwood order), generates the "stake and ribbon" task, and each entry converts to a graft
  event with one tap when the graft is done. Unfulfilled plans roll to the next year.

### 3.3 Tasks

| Field | Notes |
|---|---|
| title | The only required field. |
| bucket | `now` (Monkeys), `soon` (Mini Tasks/Projects), `later` (Long Term), `recurring` (Spinning Plates), or a project. A farm can rename buckets; the defaults are Threefold's. |
| project | Optional parent. A project is a task with subtasks and its own page ("Solar punch list", "Greenhouse changes before fall"). Buckets can hold projects. |
| season | Optional tag: a month range or a phrase ("late fall", "before cold weather", "as trees go dormant"). Surfaces in the weekly review when the window opens. |
| recurring | Optional `{ intervalDays?, seasonMonths?, restUntil? }`. See below. |
| targets | Zero or more places (block, row, tree, feature), or `farm` (whole orchard). |
| category | See §3.5. Inferred from the title when possible. |
| owner | Optional person. Parsed from "(Tim)", "(mostly Tim)", or a trailing "- Tim". |
| needsDiscussion | Optional flag, inferred from a trailing "?" or "needs discussion" or "question for". The weekly review lists these separately. |
| estimatedMinutes | Optional. Becomes the default log duration for recurring tasks. |
| subtasks | Optional checklist. |
| notes | Free text. Parentheticals, links, and material lists from the title land here. |

**Recurring (Spinning Plates).** A standing list of things to keep up with: train kiwis, graft
care, water the gray house, train figs, water the pomegranates, mow over the figs. Checking one
off logs an occurrence and leaves it on the list, showing "last done 3 days ago". The list
sorts by staleness. An optional interval adds a "due" hint and moves the item into This Week.
An optional season greys the item outside it. Nothing nags, and a taper in fall needs no
configuration: you just do it less often.

**Done for the season** (2026-09-30). The last kiwi prune of the year is only known to be the
last one afterwards, and until the season's months run out the plate sits on the week looking
stale, which teaches people to skip the list. Each plate in season has a "Done for the
season" button that sets `restUntil` to the first day of the month its season next starts
(the start of the next run of its months, so May to September finished in August comes back
next May). A plate with no season, or all twelve months, asks for the month instead. Until
that date it counts as out of season everywhere: off This week and the review, greyed and
sorted last on the board. It comes back on its own, and its page says when, with "Bring it
back now". Nothing is logged: it is a decision about the list, not a record of work.

**Title parsing** is rule-based, no model call. It recognizes block, row, tree, feature, and
variety names; row ranges ("rows 1-4"); category keywords; season phrases; owners; and
questions. "prune pawpaw block 1 rows 1-4" lands with targets and category filled. "Hang
electric backup heaters in gray house (late fall after fig harvest)" lands with the gray house
as target, season late fall, and the parenthetical in notes.

**Keep import.** Paste the note. Indentation is usually lost in a paste, so the importer guesses
headings (known bucket names, lines ending in "list", lines followed by several items) and
shows each guessed heading with a choice: bucket, project, or plain task. Confirm, and the
whole list lands at once.

### 3.4 Work logs

| Field | Notes |
|---|---|
| date | Defaults to today. |
| people | One or more. Defaults to the current user. Hours = duration × people. |
| durationMinutes | From a chip: 15m, 30m, 1h, 2h, half day, day. Editable. |
| category | From the task, or chosen. |
| targets | Places, `farm`, or none. From the task. |
| taskId | When created by completing a task. |
| materials | Optional list: product, rate, amount, unit, lot. Shown only for spraying and fertilizing, or on request. This is the organic input record. |
| notes | Free text. |

**Allocation is computed at report time, not at entry.** A log records facts. Rules turn
facts into planting-level hours for the planner comparison:

- a named block, row, or tree → that block;
- `farm` → split across blocks by area (mowing, weeding);
- a feature or no target → overhead (barns, solar, drainage, organization), compared against
  the planner's overhead assumption rather than against any planting.

Default rules per category live in settings and can be changed retroactively.

### 3.5 Categories

Aligned with the planner's labor cost items so the comparison is a straight join:

pruning · trellising and training · fertilizing · mowing · weeding · spraying · watering ·
planting · grafting · greenhouse work · harvest · construction · maintenance · organization ·
admin · other

The planner splits winter and summer pruning; the comparison maps pruning hours by month
(roughly November through March = winter). A farm can add categories. The last five are
overhead categories that the Keep note shows are most of the farm's task volume.

### 3.6 Harvest logs

| Field | Notes |
|---|---|
| date | |
| crop | Species. Determines the unit (lb for pawpaws, persimmons, kiwi berries; half pint for figs). |
| variety | Required for production rows. |
| block | Optional but encouraged; the box label can carry it. |
| row / tree | Optional. Used in trial blocks and test rows. |
| quantity, unit | |
| people | Optional. |

**How Threefold does it on paper** (2026-09-20), which the entry screen copies: each finished
pawpaw box (9–12 lb flats) is weighed as it comes in, the number is written on the box and
tallied beside the variety on the day's sheet, and the box goes to the cooler. Figs are picked
from two greenhouses and sold as mixed half pints, so they are recorded as a count per day
with no variety. Hence: variety and place optional, one entry per box, a running tally.

**Units are per crop and there can be several** (2026-09-20). Figs are sold by the half pint
but go on the scale by the pound when a bin comes in; apples are bushels or pounds depending
on where they are headed. `units` holds a list per crop, the usual one first, and the entry
screen offers the rest in a dropdown. A farm that stored a single unit as a string still reads
correctly, so nothing needed converting. Reports never add one unit to another, so keeping
both is safe, and an entry keeps the unit it was made with for ever.

**Colour follows the fruit** (2026-09-20). A map is read at a glance, so persimmons are
orange, pawpaws light green, figs purple and kiwis deep green by default, which does more work
than any palette order. A crop not in that list takes a palette colour, skipping any hue the
named ones have already used so no two crops match. A farm can overrule any of it, and a
variety can still carry a colour of its own that beats both. Colour is chosen from swatches
with the full picker beside them, because the useful answer is almost always one of a dozen
colours that read clearly against satellite imagery.

A harvest session is a date plus a crop; entries are added rapidly one box at a time. Yield
by variety, by block, by year, and variety-across-blocks (Shenandoah in PP1 versus PP2) are all
group-bys over this table. Rows roll up to variety automatically because trees carry variety.

**Trial blocks.** Harvest is still entered as variety + block. Per-tree yield is derived by
splitting the quantity equally across the living trees of that variety in that block. A
variety with one tree in the block is therefore tracked per tree with no extra effort. The
tree page shows its derived share by year.

### 3.7 People

Name, active flag. Every device has a current user. Logs default to that person and can be
switched with one tap, which covers the owner who will not carry the phone.

**What a tree page offers** (2026-09-22). Three things, because three is what anyone does
standing at a tree: write a note, take a photo, or record a graft. It had ten, and a farm
manager seeing it for the first time could not tell which to press.

Taken out, and why each was safe to take out:

- **First fruit** set a year that nothing read but its own line on the page. The harvest log
  already carries it, with a date.
- **Scionwood collected** had no effect in the reducer at all; it was a dated line. A note is
  the same thing. The real need behind it is a pick list for scionwood orders.
- **Struggling** counted as alive in every calculation, including the yield split. Its only
  effect anywhere was a colour on the status map. The value stays in the model so old records
  still render.
- **Replace tree** only bought a planted date, and the planner takes the earliest date in a
  whole block, so one replacement moved nothing. Marking a tree gone now reveals "Plant a
  tree here", which is the order it happens in anyway.
- **Status**, which could set dead or removed and so duplicated two other buttons.

**Dead or gone stayed**, because the status is load-bearing and a note is not. A harvest
recorded by variety and place is split across the living trees of that variety (`alive()` in
`engine/harvest.ts`), so a tree that is gone and never marked keeps drawing a share and every
survivor reads low: ten trees with three unmarked dead makes each survivor about thirty per
cent short. It sits beside the status on the detail card rather than among the actions,
because it happens once in a tree's life, and it asks the one question that matters: does the
spot stay in the row, or does the gap close. Dead and removed are one state in the UI now;
why it went goes in a note.

The standing description is **About this tree**, so it stops competing with dated notes.

### 3.8 Taking a spot out of a row (2026-09-20)

Rows generate their slots from a count or a spacing. A row also carries `skips`, the slots
that hold nothing: a fig thinned out on the way from twelve trees a row down to two, or a spot
skipped for rocky ground. A skipped slot is left out of the numbering, so the trees that
remain count one upward with no gap, which is what Threefold wants: the number should say
where a tree stands in the row today, not how many neighbours it has outlived.

The slot itself stays, and that is the point. A position's key is `${rowId}:${slot}`, and
trees, harvests, work logs, graft plans, nudges and NFC tags all hold that key. Renumbering
changes what a position is *called*, never what it *is*, so nothing has to be rewritten. This
is also why reversing a row still refuses when it holds trees: that would move the keys.

Two consequences follow:

- `positionByKey` includes skipped slots, so a harvest recorded before the tree came out can
  still say where it came from. Those labels carry `(removed)` so they cannot be read as the
  live tree that has since taken their number.
- `positionByLabel` leaves them out, so a search or a link never lands on a spot that is gone.

Taking a spot out also records the tree as removed. Putting it back returns it to its own
place in the row with its old number, not to the end. Only a tree wanted somewhere that was
never a slot needs the row's count raised, and that one does land at the end.

**Counts and the grid.** A row's summary counts the trees standing, not the slots its layout
makes, and the block grid keeps a line per slot with a gap where one was taken out. Compacting
the grid made the trees look as though they had moved down the row, which is exactly the thing
the numbering is supposed to settle.

### 3.9 NFC tags (2026-09-20)

A tag is written once, with a link carrying the tag's own factory serial:
`https://<origin>/#/tag/<serial>`. Nothing about a tree is in it. What the tag points at lives
in the farm log as a `Tag` whose `target` is the ordinary `Target` union, so a tag can be on a
tree, a row, a block, a building, a crop, or the whole farm.

That split is the whole design. Moving a tag to another tree is a change in the app, never a
rewrite of the tag, which is what Threefold asked for: pair, unpair, pair again. It also means
a tag survives everything that moves a label. Thinning a row renumbers the trees after the
gap, and regrafting changes a tree's variety, but a tag is paired to a position key and
neither touches it. A tag on a tree that dies and is regrafted needs no attention at all.

Web NFC reads a serial and writes a tag, and exists only in Chrome on Android. Neither is
required: a serial can be typed in by hand, and a tag that has been written is an ordinary
link that any phone follows with no app running. The app degrades to typing rather than
pretending the feature is missing.

Hardware note for the orchard: an ordinary NFC sticker will not read through the metal tree
tags, because the metal detunes the antenna. Either buy tags sold as on-metal, which carry a
ferrite layer, or hang a separate plastic tag on the same wire.

### 3.10 The week planner (built 2026-10-05)

A day is a bucket, not a calendar: "what is on my plate today", with no times. Anyone signed
in to the farm can plan, add, or move anything; there are no roles. Threefold expects two or
three tasks a day across a small crew, so the design favours a list everyone trusts over
anything that manages volume. Done or not done is what matters; hours stay optional.

**Days are a view of the same tasks, not a new list.** A task gains one optional field,
`plannedFor`, a date in the current working week. It keeps its bucket: a Monkey planned for
Wednesday is still a Monkey, a project step is still under its project, a plate is still a
plate. Taking a task off a day clears the field and it is back where it always was. There is
no second list to keep in step with the first.

**Rollover is computed, never written.** A task that is not done shows on
`max(plannedFor, today)`: planned for Tuesday and still open on Thursday, it shows on
Thursday. Nothing runs overnight and no device writes "moved to tomorrow" events, so two
phones can never disagree about where a task rolled, and a phone that was off all week is
right the moment it opens. Non-working days are skipped: Friday's leftovers show on Monday.

**The roll count is visible, and it is capped.** A rolled task shows ↻ and how many working
days it has slid (Sunsama does the same). At three it stops riding along on today and waits
at the top of Today under **Still on?**, with *Keep for today* (re-plans it for today, so the
count starts again) and *Back to the list* (clears the day; it is a Monkey again). This is the
guard against the failure that sinks these tools: a day's list that grows by rollover until
nobody believes it. It is the same lesson as Done for the season.

**Who does it.** Each task on a day shows its owner's name, or **Anyone** when it has none,
with **I'll take it** to claim it in one tap. A task added to a day takes an owner named in
its title ("(Tim)", the existing parser), otherwise none: the person who types a task is
often not the person who will do it, and "Anyone" is honest where a wrong name is not.
Tapping the name reassigns it from the people chips. The task records who added it
(`addedBy`, the device's current person), shown small on its page, so "why is this on my
list" has an answer. Nothing shows who checked what off when, or marks anyone's tasks late
in red. The list is a shared whiteboard, not a timesheet.

**Checking off is one tap.** On Today and the week board, the box marks it done and files a
log with the current person and the task's estimate if it has one; the toast offers *Undo*
and *Add time*. The full done sheet is still on the task page. A **project** on a day means
"work on it today", so its box reads *Worked on it*: it logs and clears the day, and the
project stays open. A **plate** on a day logs an occurrence and clears the day, and stays a
plate.

**Rain day.** One button on Today: *Push today to tomorrow*, which re-plans every open task
showing today to the next working day, with Undo. Weather moves whole days, not single tasks.

**Done stays visible.** Tasks done today stay on Today, crossed out, until the day ends.
Seeing the day's progress is one of the more motivating things a list can do, and an empty
list at two in the afternoon reads as nothing happened.

**Load, not limits.** Each day shows its count and, when tasks carry estimates, a total
("3 · ~4 h"). No warnings and no cap: at two or three tasks a day there is nothing to warn
about, and a larger farm can read the number itself.

**Which week.** The working days of the current week, Monday to Friday by default, with
Saturday and Sunday as a farm setting (`workDays`) for harvest season. Once the last working
day is over (Saturday and Sunday for most farms) the board shows next week, so Sunday evening
planning lands on Monday. Nothing further ahead: work that is weeks away belongs in the
lists, and is planned onto a day in the week it happens.

**Where it lives.**

- *Phone home (This week becomes Today).* Today first: **Still on?** if anything is
  waiting, then your tasks, then everyone else's grouped by person, then Anyone, then done
  ones crossed out, with a + to add straight onto today. Below that, **Keep up with** (due
  plates, as now), then the rest of the week as a compact strip (a day's name, its count, its
  first titles; tap to open the day). Below that, the existing sections (Monkeys not on a
  day, Mini Tasks/Projects, Projects), each row with a **Plan** chip that offers the week's
  days, because dragging between days on a phone is clumsy and two taps is not.
- *Desktop Tasks.* A **Week** view beside the existing Lists board: a column per working
  day, today highlighted, each with its count and a +, and an **Unplanned** tray down the
  side holding the lists, so anything can be dragged onto a day, between days, or back off.
  Drag uses the same native drag as the board; the phone's finger grip reorders within a day.
- *Task page.* A **Day** row of chips for the week, and "added by".
- *Weekly review.* Opens with "Plan the week", linking to the Week view, and lists what
  rolled most last week, since a task that slid all week is worth a decision.

**Model.** `Task.plannedFor?: string` (ISO date), `Task.addedBy?: string` (person id), and
`FarmMeta.workDays?: number[]` (ISO weekdays, default `[1,2,3,4,5]`), through the existing
`task.create`, `task.patch`, and `farm.patch` events. The engine gets `workingWeek(today,
workDays)`, `showsOn(task, today)` (the rollover rule), `rolls(task, today)` (working days
slid), and `dayPlan(state, today)` (tasks per day, grouped by person, with the Still-on list).
An older build sets these patches aside rather than misreading them, so both phones need the
update before the planner is used.

**As built** (2026-10-05). The engine is `engine/plan.ts` (`weekPlan` places every planned
task; `settledOn` decides when a plate or project on a day was dealt with, from a log on or
after its day, so "Worked on it" needs no new field either) and the writes are
`state/planActions.ts`. Differences from the design above:

- The plates section on the phone kept its farm name (Spinning Plates) rather than becoming
  "Keep up with", because that is what Threefold calls it. A plate on a day leaves that
  section and lives on the day.
- A phone opens on Today once per launch: a bare start at the map on a touch screen
  (`pointer: coarse`) goes to Today, and the Map tab works as before afterwards. The routes
  did not move, because many links point at the map.
- Tasks pushed past the end of the week (a rain day on Friday) show as **Next week** below
  the week rather than disappearing until the weekend.
- The desktop Tasks page opens on the Week view; a link to one list (`?bucket=`) opens Lists.
- One-tap check-off on a project logs without closing it; doing a plate or project ahead of
  its day moves its day to today, so the log counts for it.
- The task page's Day chips are not a `Field`: that renders a `<label>`, and a tap anywhere
  in it would press the first day.

**A task with steps is a holder** (2026-10-12, 0.9.2). Steps are the real work, so a task with
open steps (`isHolder`) is never on a day itself; its steps are. Planning a task that only
said "work on the fence" logged hours against nothing anyone could read back. So:

- The Plan chip on a holder reads *Plan a step* and opens its open steps, each with day chips.
  The desktop tray shows a holder as a heading over its steps, and only the steps drag; a
  holder dropped on a day is refused with a message. The task page says its steps go on days,
  and each step in its list has a Plan chip.
- A step on a day shows its task's name before its own ("Deer fence · Order posts").
- Checking off the last open step closes the task, projects included (Tim's call): a status
  only, with no log of its own, since the steps carry the logs. Undo, unchecking a step,
  reopening a step, or adding a new step opens it again. Plates are left alone.
- A step logged with no place or category of its own borrows its task's, so hours on a step
  still reach the right block for the planner comparison.
- The first step added to a task that is on a day takes over that day. A holder that carried
  a day from before 0.9.2 simply stops showing on it (`weekPlan` skips any task with steps)
  and shows in its list again.
- A task with no steps, including a project with none yet, plans as itself as before.

The same release fixed dragging a step under a project, which copied the project's bucket onto
the step and hid its checkbox (`placeTask` now leaves a step's bucket alone, and `isProject`
means a top-level task in the project list), and made a check-off on a day reversible at any
time by tapping its box again (`uncheck`).

**First names** (2026-11-17, 0.9.5). A small crew talks in first names, and a full name made the
owner dropdown wider than its day column. `shortName` (`engine/people.ts`) gives the first
name; two people who share one both get a last initial, and the full name only if that still
clashes. It is used wherever the app names people day to day; Settings and the records
exports keep full names. The owner dropdown is also capped at its column's width.

**The plan day is not today** (2026-11-01, 0.9.4). On a day off, `planDay` is the next worked
day, so the board has moved on, but a label must still say what the real date makes it:
`dayLong(iso, today, planToday)` takes both, and on a Sunday the plan day reads "Tomorrow" and
never "Today". `isToday` on a day means the plan day and is not a label. A task done on a day
off settles on the next worked day, so it stays on the plan and can still be unchecked.

**Planning into next week** (2026-10-26, 0.9.3). The farm manager plans the coming week on a
Thursday or Friday, so the week planner reaches one week ahead, and no further: past that, the
lists and a plate's months do the job, and a calendar would bring back the clutter the planner
avoids.

- `weekPlan` returns `next`, the worked days of the week after the plan day's, laid out like
  `days`; `later` is now only what lies past next week ("Further out"). A task on a day next
  week is pencilled in: it does not roll, and its ↻ count starts from its own day.
- The desktop board has two rows, each day under its weekday like a calendar: the days left in
  this week on top (on a Friday, only Friday, in the Friday column), and the whole of next
  week below, drawn with a dashed border. Row names follow the real date, so on a weekend,
  when the board has already moved on, they read "This week" and "Next week" truthfully.
- On a phone, the Plan chip's days end in "Next week ›", which opens next week's days; Today's
  "Next week" row opens into its days, each with its own + like the rest of this week. The task
  page shows next week's days on a second line.
- `dayLong` says "Next Monday" for a day in the week after, so a Friday's "Monday" is never
  read as the Monday just gone.
- From Thursday the review's planning card turns to next week ("Plan next week"): how many
  tasks are on its days, which days are still empty, and how many have no one.

**Not doing, and why.** Times of day (that is a calendar, and the farm does not run on one).
Notifications (decided 2026-09-16: no daily nudge). Planning in weeks is §3.11. Per-person
working days and days off (later, if a crew needs it). Plates placed on days automatically
(they already surface when due, under Keep up with).

### 3.11 The season planner (designed 2026-11-28, not built)

Winter at Threefold is project season: little harvest or upkeep, and most of the crew's time
goes to projects lasting from a day to a few weeks. Some come back every year with the same
steps (winterizing the greenhouse, keeping up the other property); others happen once. The
manager wants to lay the season out ahead of time and see two things at a glance: that all
of the off-season's work is placed somewhere, and that no week is booked well past what the
crew can do. The same holds for farms whose project season is summer, so nothing here is
tied to winter.

**No dates on projects.** A project gets no start or due date. The manager places its work on
weeks, and that placement is the plan: the week its last step sits in is, in effect, its
deadline, and moving work moves it. Typed dates would be a second plan to keep in step with
the first. The app never enforces a deadline; it shows whether the weeks hold what has been
put on them, and the manager decides.

**Estimates are crew time.** A crew talks in "a two-person job, about four hours", so an
estimate is a duration and a crew size, and its size is the product, in person-hours.

- A task keeps `estimatedMinutes` (the duration for each person, which one-tap check-off
  already logs) and gains `crew`, the people it takes, 1 if unset. Its size is
  `estimatedMinutes × crew`.
- Entry is two rows of chips on the task page, with a custom box for anything else:
  duration *1 h, 2 h, 4 h, ½ day, 1 day, 2 days, 3 days, 1 week*, and people *1, 2, 3, 4*. Days
  convert with the farm's **working day length** (`farm.dayHours`, default 8, next to the
  working days in Settings), and a week is the farm's working days. The task shows it as
  said: "2 people · 4 h", "1 person · 3 days".
- Sizes read in hours under a working day and in days above it: "~6 h", "~3½ days". Days of
  crew time are person-days, which the page says once in small print.
- **A project's size** is the sum of its steps' sizes once any step has an estimate, and the
  project's own estimate until then, so a project can be sized roughly before it is broken
  down. It shows what is left ("~2 days left of ~5"), from its open steps, and names steps
  with no estimate ("2 steps not sized"), which count as nothing until they are.
- Logged hours are already person-hours (`hoursOf`), so estimate and actual compare directly,
  on the project page and, for yearly projects, from one year to the next.

**Weeks are where the season is planned.** A task gains `plannedWeek`, the Monday of a week.
It is the coarse form of `plannedFor`, which still puts work on a day.

- Anything that can go on a day can go on a week: a one-off task, a step, or a project with
  no steps. A project with steps is a holder (§3.10): placing it on a week places all of its
  unplaced open steps there, and its steps can then be spread across weeks one by one.
- A task's week is the week of its `plannedFor` when it has one, else `plannedWeek`.
  Putting it on a day in another week clears `plannedWeek`; taking it off a day leaves the
  week it was planned for.
- **Unfinished work rolls**, computed as on days: a step placed on a week now past shows in
  this week, marked with how many weeks it has slid, and counts against this week. Nothing
  is written.
- When its week comes round, placed work shows on the Week board at the top of the tray as
  **Planned for this week**, ready to go on days, and on Today as one line, *Also this week*.
  Week placement replaces nothing in the day planner.

**Each week has a crew-time budget, from each person's own pattern.** Crews change shape with
the season: Threefold works four days a week (Monday off), and a worker who is near full time
in the growing season may drop to two or three days in winter. So capacity is built from
people, not from the farm's working days alone.

- Each person has **the days they usually work** and **hours in their day**, set on their
  card in Settings (`Person.workDays`, `Person.dayHours`). Both default to the farm's: its
  working days and its working day length (`farm.dayHours`, default 8).
- A person can have **a second pattern for some months** ("Nov to Mar: Tue, Wed"),
  `Person.seasonal: { months, workDays, dayHours? }`, using the month picker plates use. In
  those months it replaces their usual one. One extra pattern covers the winter-hours case;
  more can come later if a farm needs them.
- **Days off** for a particular week (Christmas, a week at the other property) are set by
  tapping a week's budget and choosing days per person: `farm.weekCrew`, keyed by the week's
  Monday, then by person, as days available that week.
- A week's capacity is the sum over active people of the days they work that week, from
  their pattern or the week's override, and only on the farm's working days, times their
  hours in a day.
- The farm's working days still decide where unfinished work rolls (§3.10); a person's days
  only size the budget. Who does what stays a matter for days.

**How full a week is**: booked (the sizes of everything on it, rolled work included) over its
capacity. Under 75 % reads *room*, 75 to 105 % *booked*, 105 to 120 % *a little over* in
amber, and above that *overbooked* in red (agreed with Tim 2026-11-28). "Booked up but not
overbooked significantly" is the green band; a bit over is allowed and visible, not refused.

**Upkeep counts where it is scheduled, and nowhere else** (Tim, 2026-11-28). Nothing is set
aside by formula. A plate counts against a week when it is on one of that week's days or has
been placed on the week, like anything else, so weekly planning and season planning together
are the schedule. A plate can be placed on a week in the Season view as "keep up with this
week"; a plate in season with an estimate shows in the tray with how often it usually comes
round, as a reminder that it needs room. The cost is that far weeks look emptier than they
will be, which the *room* band leaves space for.

**The Season view.** A third view beside Week and Lists, desktop first.

- One row per week for the next 20 weeks (about five months), grouped by month: "Week of Dec
  1", its booking bar ("38 of 48 h · booked"), and its work as chips, steps grouped under
  their project's name with a size each.
- A tray down the side holds what is not on a week yet: projects first (with their size and
  how many steps are unplaced), then the other lists, as on the Week board. Drag from the
  tray onto a week, between weeks, or back to the tray.
- A header answers the manager's question in one line: "Next 20 weeks: 14 of 18 projects
  placed · 4 not placed (~9 days) · 2 weeks over · 3 steps not sized". Each part is a link to
  what it counts.
- Dragging shows the effect before the drop: the target week's bar grows as the work is held
  over it.
- On a phone the Season view is the same weeks as a list with their bars; tapping a week
  opens its work. A task page gets a **Week** picker (weeks grouped by month) beside its Day
  chips, so a phone can place work without dragging.

**Projects that come back every year.** A project can be marked **Every year** with the months
it usually happens in (the month picker plates use, stored in `seasonMonths`, and a new
`repeatsYearly`).

- When it is done, nothing changes until a month before its first month (Tim,
  2026-11-28: nearer the time, not as soon as the Season view could show it). Then a fresh
  copy appears by itself, open, with every step unchecked, ready to be placed.
  Last year's copy stays done, with its logs.
- The copy carries an **↻ Every year** chip, saying why it appeared: "Comes back every
  November. Last year: ~26 h over 3 weeks."
- Each step keeps last year's estimate and shows last year's actual beside it ("est. 6 h ·
  last year 9 h"), so estimates for recurring work settle into real numbers within a year or
  two. Steps added or removed last year carry forward, because each copy is made from the
  latest one.
- Copies are made by whichever device notices first, so their ids are derived, not random
  (the latest copy's id with the year), and two phones making the same copy make the same
  task. Turning off *Every year* stops future copies.

**Events.** Task: `crew`, `plannedWeek`, `repeatsYearly`, and `copyOf` (the copy it was made
from). Person: `workDays`, `dayHours`, `seasonal`. Farm: `dayHours`, `weekCrew`. As with the week planner, a build older
than this sets the new fields aside, so every phone must be updated before they are used.

**Not doing, and why.** Start and due dates on projects (placement is the plan). Spreading
one task over several weeks (a task bigger than a week should be broken into steps; the
Season view says so when one is placed). Per-hour scheduling and dependencies between steps
(a Gantt chart is more than a small crew needs, and keeping it true is a job of its own).
Splitting capacity by skill or person: the budget is the crew's, and who does what is
decided on days.

**Settled with Tim 2026-11-28.** A per-person working pattern with one seasonal alternative
and per-week days off; the booking bands; upkeep counting only where it is scheduled; a yearly
project coming back a month before its months.

---

## 4. Phone experience

The phone is for capture and for finding things. Five screens, each one job.

1. **Today** (was This week until the week planner, §3.10). Today's plan by who does it,
   the recurring items that are due, the rest of the week, then the lists. Big checkboxes. Tapping done opens the two-chip sheet (duration, people) and files the log.
   A recurring task with an estimated duration logs with zero extra taps.
2. **Quick add.** One text box at the top of every list. Dictation works. The parser fills
   place and category. Nothing else is asked. On This week, each section also has a **+**
   by its title (2026-09-29) that opens a box for that list in place, so a job remembered
   while looking at Mini Tasks is added there rather than after scrolling back to the top.
   **Reordering** on a phone is by the ⋮⋮ grip at the left of a row: hold it and slide. Touch
   screens do not fire HTML drag events, so the grip follows the finger with pointer events
   and reorders within that list; moving to another list stays on the task page and the
   weekly review. A mouse still uses native drag, which also carries a task between lists.
3. **Weekly review.** Runs whenever you open it, typically once a week, no fixed day. It shows:
   what got done, what is still in `now` (keep, push to `soon`, push to `later`), recurring
   items that are stale, `later` items whose season has opened, items flagged for discussion,
   and "anything you did this week that isn't logged?" with chips suggested from the list and
   the season. An optional weekly reminder on a chosen day, off by default.
4. **Tree page.** Reached by NFC tap, QR scan, map tap, or search. Shows variety, status,
   history, photos, planned graft if any, and the block's numbering convention. One-tap
   actions: collected scionwood, grafted to…, died, note, photo.
5. **Harvest.** Pick crop, then rapid entry of variety + block + quantity per box, with totals.
   Recent varieties and blocks appear as chips. In trial blocks, tap the tree (or its tag) then
   enter quantity.

The map is also available on the phone, with a GPS dot for "which row am I in", but layout
editing is a desktop job.

### Tags

- Phones read **NFC** (NTAG213/215/216), not UHF RFID. Outdoor-rated laminated tags cost tens
  of cents each; metal-backed tags that work when stuck to the existing metal tag cost a dollar
  or two. Read range is about an inch, so it confirms a tree rather than locating it.
- The tag holds a URL to the tree page. Reading needs no app on either platform. Writing tags
  is done once with a free NFC writer app (or in-app on Android Chrome).
- Print the tree id and a QR code on the same laminate as a fallback. Keep the metal tags.
- Open question: tag URL format for a public tool (§10).

---

## 5. Desktop experience

- **Map editor.** Satellite basemap. Draw a block outline, draw rows as lines over the visible
  trees, set the count, adjust. Place loose trees and features by click. Rotate the map so
  rows read straight. Layers: block outlines, rows, trees colored by variety or status or last
  activity or planned graft, features, labels.
- **Block grid view.** A schematic of one block: rows as columns, positions as cells, colored
  by variety, status, last pruned, harvested, or planned graft. Better than the map for seeing
  patterns and for bulk edits ("row 3 positions 1-10 are Shenandoah", "paint Gwang Yang onto
  this row for 2027").
- **Tasks board.** Buckets as columns. Projects page with subtask checklists. Recurring list
  with last-done. Discussion list.
- **Search.** One box across trees, varieties, rows, blocks, features, tasks. "Shenandoah"
  returns every row and tree of it, grouped by block.
- **Reports.** Hours by category, block, month, person. Harvest by variety, block, year.
  Tree list with filters. Graft plan by variety with counts. Certification exports (§7).
  Planner comparison (§6).
- **Data.** Full JSON export and import. CSV of logs, harvests, trees.

---

## 6. Planner link

- **Linking.** Import a planner backup file. Each block picks a planting id (or none).
  Categories map to the planner's labor cost items through a small editable table.
- **Hours comparison.** Per planting, per category, per month: planner estimate (from cost item
  hours per row × rows, timed by the planner's task calendar) beside logged hours after
  allocation. Farm-wide categories split by area. Overhead hours × loaded wage beside the
  planner's overhead assumption. Expect overhead to be the surprise: the task list is mostly
  barns, solar, fences, drainage, and organization.
- **Yield comparison.** Harvested quantity per planting beside the planner's expected yield for
  that year (mature yield per plant × plants × ramp fraction).
- **What can be trued up.** The planner stores rates, not totals, so a measured total is
  divided by the line's own basis before it is compared: eleven hours of mowing over PP1's
  0.29 acres is 37 hours an acre against an estimate of four. Four things can cross over:
  the year planted (from the earliest tree record, and without it the planner ignores
  actuals entirely), the yield realized (harvested weight ÷ mature yield, computed exactly
  as the planner computes expected yield), units picked per hour (harvest weight ÷ harvest
  hours, probably the most valuable number of the lot), and a labor line's hours on its own
  basis. Prices cannot: the field book records no sales. Actual hours have no home in the
  planner's model either, so truing up a line overwrites its estimate; the old value and the
  evidence are appended to that line's notes so the provenance survives inside the planner.
- **Push actuals.** The field book reads a backup, shows the diff, and writes the ticked
  changes back into the same file's raw JSON, preserving every other key, the farm id, and
  the schema version. Restoring it in the planner lands them. Since that import replaces the
  whole farm, the field book shows the backup's export date and warns when it is not today.
- **Coverage.** Every row carries how completely its category is recorded. Only a category
  marked as fully logged can change an estimate; a partly logged one is shown for interest
  and an untracked one is blocked outright.
- **Seed seasonal tasks.** The planner's task calendar (cost item + months) can generate
  `later` tasks per block with a season tag, e.g. "Winter pruning, Pawpaw Block 1, Jan–Feb".

---

## 7. Certification records

Threefold is not currently certified but was, and the certifier asked for input logs, harvest
logs, planting stock sourcing, buffer zones, and equipment cleaning. The tool produces these
from records it keeps anyway:

- **Input application log:** work logs with materials, target, date, person. Optional weather
  snapshot on spray logs (later).
- **Harvest log:** harvest logs.
- **Planting stock:** variety source and tree planted date.
- **Equipment cleaning, buffer zones:** categories and notes, if a farm wants them. Not
  first-class.

Exports: date-range CSV and a printable summary.

---

## 8. Architecture

### 8.1 Stack

Same as the planner where it fits: React 19, TypeScript, Vite, Tailwind 4, zustand,
react-router, vitest, vite-plugin-pwa. Static hosting on Cloudflare Pages.

New pieces:

- **MapLibre GL JS** for the map. Vector rendering, thousands of points, rotation to align
  with rows. Draw tools for lines and polygons.
- **Imagery.** Google satellite tiles through the Map Tiles API are the default basemap
  whenever the device is online and the daily quota has room (set-up and quota in §8.6). The
  basemap is still a configurable raster source with presets, because the app needs a
  fallback the moment Google is unavailable, and because the layout is traced once against the
  sharpest imagery and the drawn geometry is the truth after that. Presets, as measured over
  Threefold on 2026-09-16 (§8.4):
  - **PEMA / PASDA Pennsylvania orthoimagery**: 15 cm imagery flown 2018–2020, free, keyless,
    from `apps.pasda.psu.edu` (`PEMAImagery2018_WEB/MapServer`). Cached tiles to zoom 19
    (0.3 m per pixel) in the standard web tiling scheme, so it works as an XYZ source. The
    `export` endpoint renders the native 15 cm data at any size, and individual plants are
    visible along the rows. The catch is vintage: anything planted or built after 2020 is
    missing. Other states publish similar services; the preset list should grow as farms ask.
  - **Esri World Imagery**: zoom 19 available over the farm (0.3 m), zoom 20 not. Date
    unknown but different from both PEMA and Google. 2 million free tiles per month with a
    free ArcGIS Location Platform account and a referrer-restricted key, MapLibre-native.
    Sensible default outside Pennsylvania.
  - **USGS National Map imagery**: cached only to zoom 16 near the farm (2.4 m per pixel).
    Useless for trees here. Kept only as a coarse, keyless fallback for the overview.
  - **MapTiler**: a farm pastes its own key.
  - **Custom XYZ or WMS URL**, for a state service or a farm's own drone orthomosaic. A farm
    can point this at anything it chooses; the app ships no unlicensed sources itself.
  - **Google (default)**: the most recent imagery over the farm and the only source with
    zoom 20 (0.15 m). Used only through the licensed Map Tiles API (§8.6), with the Google
    logo and the attribution text the API returns kept visible. Its terms forbid pre-fetching
    and caching, so Google tiles never enter the service worker cache; ordinary browser HTTP
    caching of tiles already viewed is fine. Other hobby tools, the orchard planner at
    orchard-planner.pages.dev among them, instead load `mt1.google.com/vt/lyrs=s` directly in
    Leaflet with no key and the attribution hidden. That endpoint is undocumented, unlicensed
    for this use, and can be cut off at any time, so this app does not ship it. Google's
    public-benefit credits (checked 2026-09-16) go only to verified nonprofits, news media,
    crisis responders, transit agencies, and similar, and every production key needs a
    billing account regardless; there is no program for free tools run by individuals or
    businesses.

  **Fallback order.** Google while online and under quota; otherwise the farm's chosen free
  preset (PEMA in Pennsylvania, Esri elsewhere) from the service worker cache if it has the
  area, or live if online; otherwise the drawn blocks, rows, trees, and features over a plain
  background, which is still enough for "which row am I in" with the GPS dot. The switch is
  automatic, with a one-line notice such as "Google imagery limit reached for today".

  **Caching policy, per source.**
  - *Google:* only the browser's ordinary HTTP cache, honoring whatever cache headers Google
    sends on each tile. The app never pre-fetches, never writes Google tiles to the service
    worker cache or IndexedDB, and never serves them offline. Google's terms name
    pre-fetching, storing, caching, and offline use as prohibited, and this is the line
    between a licensed integration and the hobby-tool shortcut.
  - *Free public sources (PEMA, USGS, other state imagery):* "fetch once for the farm". A
    "Save map for offline" action pre-fetches the farm's extent at the zooms that matter into
    the service worker cache and keeps it indefinitely. The app records the source and vintage
    and offers a refresh when the source publishes a newer collection (every two to four years
    for PEMA). Confirm each source's license when adding its preset; state and federal
    orthoimagery is generally published for unrestricted public use.
  - *Esri:* to be checked. If offline caching is not permitted, Esri behaves like Google.
  - *A farm's own imagery* (a drone orthomosaic, a purchased image): stored permanently, the
    farm owns it. This is the best offline basemap a farm can have and the only way to get
    imagery sharper and newer than Google's, so importing a GeoTIFF or a pre-tiled folder is a
    later candidate.
- **Dexie** (IndexedDB) for the local event log, materialized state cache, and outbox.
- **Cloudflare Pages Functions + D1 + R2** for the hosted sync adapter (§8.3), in this
  repository under `functions/` and `server/`, deployed with the site.
- **Google sign-in** (OpenID Connect, basic scopes only) for identity. No Drive.
- **zod** schemas shared by events, state, exports, and the API.

The app is still local-first: every device holds its whole farm and works offline. The server
is the meeting point and the shared copy.

### 8.2 Event log

- Every change is an event: `{ id, farmId, deviceId, ts, type, payload }`. Logs, harvests,
  tree events, task edits, place edits, deletions (tombstones). Events are never modified.
- State is materialized by applying events in `(ts, deviceId)` order. Mutable entities use
  last-writer-wins per field. Appends never conflict.
- The local store holds all events plus the materialized state. The outbox is the set of local
  events not yet uploaded.
- Full export is the event log plus a state snapshot. Import replays.

**Forward compatibility, and the day it failed** (2026-09-21). Unknown event *types* have
always passed through so a newer device's events survive in an older app's log. Unknown
*fields* on a known type did not: `parseEvent` returned zod's parsed copy, and a zod object
drops keys it does not declare, so an older build pulling a newer build's event stored it with
the new field gone. Updating the app afterwards could not repair that, because the damaged
copy was now the device's own. It showed up as a phone still drawing trees that had been taken
out of a row on the desktop, both on the same version.

`parseEvent` now validates and returns the event as it arrived. Extra fields reach the reducer
and are merged onto the entity, which is what makes them work the moment the app understands
them. Settings has "Fetch everything again", which pulls a farm's whole history from the
server and overwrites what is stored, since events are keyed by id. Nothing waiting in the
outbox is touched.

**The general rule that came out of it** (2026-09-21): a device keeps every event it is given
and acts only on the ones it can describe. Three parts:

- **Nothing is discarded on the way in.** A pull or a file import that cannot validate a
  payload stores the event on its envelope alone. The old behaviour skipped it and moved the
  cursor past it, which lost it for good. That was the same permanent, silent shape as the
  stripping bug, and it would have fired on the first new enum value: a new feature kind, a
  new unit, a new tree event.
- **Nothing unrecognised is acted on.** `applyTo` refuses an event whose type is unknown *or*
  whose payload this build cannot validate, so a payload that was never checked cannot reach
  the state. The answer is cached per event, so a replay costs one validation per event per
  load. An event refused today is applied by the build that understands it, straight from
  storage, with no re-sync.
- **The gap is visible.** `FarmState.beyond` counts what was kept and not applied, and the
  update prompt says so. A device that is behind now explains itself instead of quietly
  showing less than the one beside it.

What this does not solve, and no mechanism can: a field that changes meaning, or one that is
removed. Add fields, never repurpose them.

### 8.3 Sync adapter

Every device keeps its full event log in IndexedDB. Sync exchanges events with the server:
push what is in the local outbox, pull what arrived since the last server sequence number,
re-materialize. Events never conflict (append-only, last-writer-wins per field by `ts`), so
there is no merge step. Sync runs on open, a few seconds after each write, when the app
returns to the foreground or the network, every few minutes, and on demand. It is never
required: a device with no account works exactly as in iteration one.

**Hosted adapter (decided 2026-09-17).** Cloudflare Pages Functions in `functions/api/`,
routing to plain fetch-handler code in `server/`, with a D1 database (SQLite) and an R2
bucket bound from `wrangler.jsonc`. Tables: users, sessions, farms, members (owner or
member), invites, events (global `seq` autoincrement, unique per farm and event id), photos
(metadata; bytes in R2 at `farms/<farmId>/photos/<id>`).

- `GET /api/auth/start`, `/api/auth/callback`, `POST /api/auth/session`, `POST
  /api/auth/logout`, `GET /api/me` (account and its farms).
- `POST /api/farms` (turn on sync for a local farm; the creator is owner), `GET
  /api/farms/:id`, `DELETE /api/farms/:id` (owner; removes everything on the server).
- `POST /api/farms/:id/invites` (owner; a link valid seven days, multi-use, revocable),
  `POST /api/join`, `DELETE /api/farms/:id/members/:userId` (owner removes, member leaves).
- `POST /api/farms/:id/events` (idempotent by id, at most 2,000 per call), `GET
  /api/farms/:id/events?after=<seq>` (paged), `PUT` and `GET
  /api/farms/:id/photos/:photoId` (5 MB cap, images only).

**Sign-in.** The app sends the browser to `/api/auth/start`; the server holds the Google
client secret, runs the OAuth code flow with basic scopes (`openid email profile`), reads
the ID token it received directly from Google over TLS (audience, issuer, and expiry
checked), upserts the user, creates a 180-day session, and redirects to
`/#/auth?c=<one-time code>`. The app exchanges the code for the session token within sixty
seconds and keeps it in localStorage, sent as a bearer token. No cookies: no CSRF, no
SameSite questions, and no dependence on which browsing context Safari used for Google's
page inside the installed app. XSS is held off by the strict CSP.

**Protections for the people whose data this is.**
- The privacy note on the About page and in the README says exactly what the server stores:
  account name and email, the farm records and photos synced, nothing else. Export is always
  available; the owner can delete the farm from the server; a member can leave.
- Removing a member refuses that account from the next request on. The copy already on
  their phone stays there, and the app says so when removing.
- Every farm route checks membership. Bodies are capped (2,000 events per push, 32 KB per
  event, 5 MB per photo). Invite tokens and session ids are 192 random bits. The daily
  request allowance is watched rather than capped: no Cloudflare zone, see §8.7 step 5.
- Cloudflare free plan (checked 2026-09-17): 100,000 function requests a day, D1 5 GB and
  100,000 row writes a day (hard stop from September 2026), R2 10 GB with free egress. Room
  for dozens of farms; the paid plan is $5 a month beyond that. D1 keeps thirty days of
  point-in-time restore.

**Why not Google Drive** (the original plan): the `drive.file` scope only exposes files the
app created for the signed-in account or that the user explicitly picked in Google's
Picker, and picking a folder does not cover files added to it later. Sharing a farm with a
worker on their own Google account therefore could not work reliably; broader Drive scopes
require a yearly security assessment. A single shared log file picked once would have
worked for events but not for photos. **Why not Firebase:** heavier SDK, known sign-in
workarounds on Safari and installed iPhone apps, and the log would be re-modeled as
documents; same custody either way.

### 8.4 Risks to spike early

1. **Google sign-in inside an installed PWA on iOS.** Resolved by design on 2026-09-17
   rather than by trial: popups never open inside an installed iOS app, and Google's
   browser-only token model has no refresh. The server-side code flow with a one-time
   handoff code in the return URL (§8.3) depends on neither. Desktop sign-in and turning on
   sync worked on 2026-09-18. Threefold's phones are Android, where the installed app hands
   the redirect through a Chrome tab; the phone check is next. An iPhone check waits for a
   farm that has one.
2. **`drive.file` visibility across accounts.** Answered from Google's documentation and
   community reports on 2026-09-17: not visible, and Picker grants are per file. Drive was
   dropped for a hosted adapter (§8.3).
3. **Imagery comparison.** Done 2026-09-16 with the same zoom-19 tile over the farm from
   each source (about 76 m across). Google: sharp, most recent, zoom 20 available. PEMA:
   sharpest per pixel at native resolution, individual plants visible, but 2018–2020 vintage;
   the area east of the old rows has changed since. Esri: sharp at zoom 19, no zoom 20,
   vintage unknown. USGS: zoom 16 only, unusable for trees. Decision: Google by default (§8.6).
   Still open: Esri's terms on offline tile caching.
4. **Map Tiles API in the browser.** Stand up the key and quota per §8.6, render Google
   satellite tiles in MapLibre with the session flow, show the attribution, then prove the
   guard rails: confirm the Websites key restriction is honored, set the daily quota to a tiny
   number temporarily, exhaust it, and confirm the map falls back to the free preset with a
   notice and no billing.

### 8.5 Routes for tags

`/#/t/<treeId>` opens the tree page in the currently open farm. If the phone has no farm open
it prompts to join one. Tags are written once, so this format must not change.

### 8.6 Google Map Tiles API: set-up, quota, and use

**How the API works** (checked 2026-09-16). The browser POSTs to
`https://tile.googleapis.com/v1/createSession?key=KEY` with `{ mapType: "satellite",
language: "en-US", region: "US" }` and gets a session token valid for two weeks; the app keeps
it in local storage and renews it on expiry. Tiles come from
`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=TOKEN&key=KEY`, 256 px, and plug
into a MapLibre raster source. A `viewport` request for the visible bounds returns the
attribution text to display and the maximum zoom available there; session and viewport
requests are free and do not count against quota. Every tile request is one billable event.
The Map Tiles 2D SKU is in the Essentials tier with 100,000 free requests a month. Google's
own default ceiling is 15,000 tiles a day, which is far above the free tier, so it must be
lowered.

**One-time set-up checklist.**

1. Create a Google Cloud project for the app and attach the billing account.
2. Enable only the Map Tiles API. Nothing else.
3. Create one API key. API restriction: Map Tiles API only. Application restriction:
   Websites, listing the app's domain and `localhost` for development. Spike: confirm the
   Websites restriction is honored for tile and session requests made from the browser; if
   Google only honors IP restrictions for this API, the quota cap below is the real guard and
   the key is treated as public.
4. In Google Maps Platform → Quotas, set the Map Tiles API daily request quota to **3,000**
   (100,000 free per month ÷ 30 days is 3,333). This is the hard stop: when it is reached, tile
   requests fail for the rest of the day and nothing is billed. Lower it further if the free
   tier changes.
5. Set a Cloud Billing budget alert at $1 as a second signal. Alerts notify; only the quota
   prevents charges.
6. Put the key in the app's build configuration, not in the repository.
7. Before trusting the cap, set it to a tiny number such as 50, use the map until Google
   refuses, confirm the fallback imagery and notice appear and the billing page shows zero,
   then raise the cap to 3,000.
8. Once a year, re-check Google's free monthly allowance for the Map Tiles 2D SKU and lower
   the daily cap if the allowance has dropped. Nothing else about this set-up needs
   attention.

Tim will be walked through these steps in the console when the set-up spike happens.

**Quota math.** A desktop tracing session over a block is a few hundred to two thousand
tiles. A phone opening the map is twenty to fifty tiles, less with browser caching. One farm
with two phones uses a few hundred tiles a day. The 3,000 cap therefore covers Threefold with
room to spare and roughly five to ten active farms before the fallback starts kicking in
during the afternoon. That is the signal to revisit: a paid tier, a bring-your-own-key option
per farm, or asking users to donate. The app must degrade gracefully at the cap (§8.1
fallback order), never break.

### 8.7 Cloudflare and Google sign-in: set-up checklist

Everything below is done once, by the operator of the public instance (Tim), in the
consoles. Nothing secret goes into the repository.

**Cloudflare**

1. `npx wrangler login`, then `npx wrangler d1 create fieldbook` and paste the returned
   `database_id` into `wrangler.jsonc`. Commit that; the id is not a secret.
2. Create the R2 bucket `fieldbook-photos` (dashboard → R2 → Create bucket). Cloudflare asks
   for a payment method to enable R2 even though the free allowance costs nothing.
3. Deploys: the Pages project has no GitHub connection of its own. Pushing `main` deploys
   through CI instead, after lint, tests, and the build pass, using the repository secrets
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `VITE_GOOGLE_MAPS_KEY` (set
   2026-09-20). Deploying by hand still works: `npx wrangler login` once, then `npm run
   build` and `npm run deploy`. Either way `wrangler.jsonc` supplies the output directory
   and the bindings. Database migrations are
   applied from a terminal with `npm run db:migrate` whenever `migrations/` gains a file.
   Done for `0001` on 2026-09-18.
4. `APP_ORIGIN` is in `wrangler.jsonc` under `vars`. The Google client id and secret are
   set from a terminal, once each, and survive deploys:
   `npx wrangler pages secret put GOOGLE_CLIENT_ID --project-name=perennial-field-book` and
   the same for `GOOGLE_CLIENT_SECRET` (each prompts for the value). Do not use the
   dashboard's plain-text variables: a deploy driven by `wrangler.jsonc` replaces them
   (learned 2026-09-18). Bindings for D1 and R2 also come from the config.
5. A request cap on `/api/` is not possible today: the domain's DNS lives at Squarespace
   (one CNAME to the Pages project), so there is no Cloudflare zone to attach a
   rate-limiting rule to. The exposure is the shared 100,000 requests a day. If usage ever
   warrants it, either move the domain's DNS to Cloudflare (free; Squarespace stays the
   registrar) and add the one free rule, or add a per-account cap inside the API.

**Google Cloud** (same project as the Map Tiles key)

6. APIs & Services → OAuth consent screen: External; app name "Perennial Field Book";
   support email; authorized domain `theorganicorchard.org`; scopes `openid`, `email`,
   `profile` only. **Publish to Production.** Basic scopes need no verification, and a
   Testing-status app limits sign-in to listed test users and expires grants after a week.
7. Credentials → Create credentials → OAuth client ID → Web application. Authorized
   redirect URIs: `https://fieldbook.theorganicorchard.org/api/auth/callback` and
   `http://localhost:5173/api/auth/callback`. No JavaScript origins are needed. Copy the
   client id and secret into step 4 and into `.dev.vars` locally.

**Local development**

8. Copy `.dev.vars.example` to `.dev.vars` and fill it in. Run `npm run db:migrate:local`
   once, then `npm run api` beside `npm run dev`; Vite proxies `/api` to it.
---

## 9. Iterations

Each iteration is usable on its own.

1. **Map and places.** Draw blocks, rows, loose trees, features on satellite imagery.
   Numbering convention. Tree pages with history events, photos, search. Block grid view.
   Graft plan painting. Tree-page route for tags. Single device, no sync. **In parallel:** the
   three spikes in §8.4, time-boxed, because their outcome could change §8.
   *Done when:* the whole orchard is drawn, every tree is findable by id, variety, or map, and
   the 2027 graft list lives on the grid.
2. **Sync.** Hosted adapter (§8.3): sign-in, farms, outbox, pull, photos, invite links,
   members. Built 2026-09-17 to 09-18 and verified on the desktop and an Android phone:
   sign-in, opening the farm from the account, two-way edits, and offline editing with
   recovery. The GPS dot lands in the right row. Deferred: inviting the second phone with
   its own account and removing it (the server side is tested).
3. **Tasks and logs.** Buckets, quick add with parsing, Keep import, done-sheet with chips,
   standing recurring list with season, projects with subtasks, weekly review, people,
   discussion flag. Built 2026-09-19: Week page (phone home), Tasks board and task page,
   weekly review, work logs page with filters, totals, and CSV, Keep import, people and
   list names in Settings, "Log work here" on tree pages, tasks in search. Allocation of
   hours to plantings waits for iteration five.
   *Done when:* Google Keep is retired.
4. **Harvest.** Sessions, rapid entry, per-tree entry, yield reports by variety and block.
   Built 2026-09-20: the weighing-station page (crop chips, sticky variety and place, a
   number per box, the box number to write on the box, the day's tally), reports by variety,
   place, year, and crop with CSV, per-tree shares on the tree page, and units per crop in
   Settings.
   *Done when:* paper harvest records are retired.
5. **Planner comparison.** Linking, category map, hours and yield comparison, push actuals,
   seasonal task seeding. Built 2026-09-20: allocation of logged hours to plantings, a diff
   per planting (planted year, yield realized, units picked per hour, and a rate per labor
   line) with the evidence and coverage behind each row, write-back into the planner's own
   backup, an overhead summary, and seasonal tasks from the plan's calendar. No planner-side
   change was needed.
6. **Certification exports.** Materials on logs, date-range exports. Built 2026-09-21: a
   Certification section under Records that takes a season or any date range and produces the
   four things a certifier asks for. Input applications are listed one line per product rather
   than per log, because an inspector reads down a product column. Planting stock counts trees
   per variety with its source and planted dates. Harvest and the equipment and buffer logs
   come from the same records. Every section downloads as CSV and the page prints as the
   summary sheet. It also names the gaps up front: varieties with no source recorded, and
   trees with no planted date.
   *Done when:* a certifier's request is answered without opening a spreadsheet.
7. **Week planner.** §3.10: working days as buckets, computed rollover with a visible count
   and a Still-on cap, owners and Anyone, one-tap check-off, rain day, Today as the phone's
   home, a Week view on the desktop, Plan chips on a phone, and the weekly review opening
   with planning.
   Built 2026-10-05 (0.9.0); see "As built" in §3.10.
   *Done when:* the crew opens the app in the morning to see the day.
8. **Season planner.** §3.11, in four parts, each usable on its own: (a) crew-time
   estimates on tasks and projects, project sizes and what is left, and the working day
   length; (b) yearly projects that come back by themselves; (c) the Season view: weeks,
   placement, budgets from each person's working pattern, days off, the header; (d) placed work showing on
   the Week board and Today when its week comes.
   Part (a) built 2026-11-28 (0.9.6): `engine/effort.ts`, the estimate picker on the task
   page, project sizes on the task page and in lists, crew time in the day totals, and the
   working day length in Settings.
   Part (b) built 2026-11-28 (0.9.7): `engine/yearly.ts`. A copy is due from the first of the
   month before its first month (the month whose month before is not in its months, so "Nov
   to Feb" starts in November), counted from at least two months after the last copy was
   done; ids are `<original id>~<year>`; a project with any copy, deleted or not, is not
   copied again. The check runs when the farm opens, after the first sync.
   Parts (c) and (d) built 2026-11-28 (0.9.8): `engine/season.ts` (`seasonPlan`, `crewWeek`,
   `patternOn`, `band`), `placeOnWeek` and `setWeekCrew`, the Season view
   (`ui/plan/SeasonBoard.tsx`), the Week picker on the task page, work patterns under each
   person in Settings, "Planned for this week" and next in the Week board's tray, and "No day
   yet" on Today. As built: a day-planned task left on a past day also slides into this
   week in the Season view, as it does on Today; the week under way counts only its days from
   the plan day on; "Back to the list" now also takes a task off its week.
   *Done when:* the manager can see the off-season laid out, all of it placed, with no week
   badly overbooked.
9. **Later candidates.** NFC tag kit and printing, weather snapshot on spray logs, voice
   entry parsed to a log, Bluetooth scale, box labels with QR for harvest entry, a donation
   link on the About page, a bring-your-own-Google-key option per farm if the shared quota
   gets tight, import of a farm's own drone orthomosaic as a permanent offline basemap.

---

## 9a. Build and deploy notes

**Bump `package.json` version on every deploy**, in the same commit. The minor number is the
last iteration finished and the patch counts deploys within it, so 0.5.3 is the third deploy
since iteration five. The version and the build time show under the Settings heading and on
the About page, which is how to tell whether a device is running the newest code. A device
keeps the version it loaded until it reloads: the service worker updates on prompt, so an
open tab shows the update toast rather than swapping underneath.

## 9b. Iteration one build notes (2026-09-17)

Steps 1 through 12 and 14 of §9 are built and committed; steps 12's console work and 13
(deploy) wait on Tim. Things learned while building, worth knowing before touching the code:

- **MapLibre 6 loads its worker from a separate module file** next to its own script and
  processes every GeoJSON source in it. Under Vite the script moves, so `MapView.tsx` imports
  `maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url` and calls `setWorkerUrl` before creating
  the map. Without this the map draws raster tiles but never fires `load`, and nothing built
  on GeoJSON sources appears.
- **Terra Draw finishes a line on Enter or by clicking the last vertex again**; a double
  click leaves a duplicate vertex, which `draw.ts` removes.
- **Row positions are not entities.** A position is `rowId:index`; its coordinate is
  generated from the row's polyline unless a nudge overrides it. Reversing a row is refused
  while it holds trees, because labels would move.
- **Undo is per bulk action**: the grid's assign and plan actions return inverse events and
  offer them for eight seconds. Deletes are restored from Settings.
- **Outline and fill** generates rows parallel to the outline's first edge, from its first
  corner, with side and end insets and along/across shifts (`engine/fill.ts`). A block keeps
  its fill settings. **Adjust layout** re-lays a filled block: old rows keep their identity when
  a new row lands within 60% of a row spacing, so trees keep labels and history; the plan
  reports stays, moves, and orphans before applying (`engine/relayout.ts`). Orphaned trees
  stay on record and are listed on the block grid.
- **The Google logo in `public/google-logo.svg` is a placeholder.** Replace it with the file
  from Google's brand kit when the key is set up; the attribution overlay already shows it
  with the copyright text from the viewport call.
- **Screenshots of the WebGL map through browser automation are unreliable**; the map's
  own state (`loaded()`, source features, the tile cache) is the thing to check. A hidden
  tab never gets an animation frame, and MapLibre waits for one before loading its style.
- **Deployed 2026-09-17** at https://fieldbook.theorganicorchard.org (Cloudflare Pages from
  github.com/tclymer/perennial-field-book, custom domain by external CNAME). The Google key
  is a Pages build variable; the key's website list carries the domain.
- **Esri World Imagery over the farm is roughly 2023 vintage** by Tim's eye, newer than PEMA.
  It is selectable as the fallback in Settings; offline saving stays PEMA-only until Esri's
  caching terms are checked.

## 10. Open questions

- **Farm-wide split.** By area, or by row-feet? Area is the default.
- **Esri offline caching terms.** Whether Esri World Imagery tiles may be cached by the
  service worker for offline use. If not, PEMA is the offline source in Pennsylvania and
  farms elsewhere get drawn features over a plain background when offline.
- **Donation platform.** GitHub Sponsors, Ko-fi, or similar, for the About page. Later.
- **Google only when zoomed in.** Use Google tiles from about zoom 16 up and the free preset
  when zoomed out, where a pan pulls the most tiles and sharpness matters least. Noted
  2026-09-17; not needed yet.
- **Tag URL format** for a public tool: tree id only (resolved in the open farm) versus a farm
  id in the URL. Tree id only is simpler and is the current plan.
- **Name** for the tool.
- **Planner-side change** for merging actuals: an "import actuals" action on the planner is
  the plan for iteration five (§6). Confirm when that iteration starts.

---

## 11. Reference: the planner's shape

From `../crop-profit-analysis/app/src/model/types.ts`:

- `Planting` has `geometry { rowLengthFt, rowWidthFt, inRowSpacingFt, rows }`, `yield
  { maturePerPlant, unit, unitsPerHarvestHour }`, labor `costItems` (isLabor, hours per row),
  `taskCalendar [{ costItemId, months }]`, `harvestWindow`, `yieldRamp`, and
  `actuals [{ year, yieldRealization, note }]`.
- Labor items are consistent across Threefold's six plantings: plant, trellis, weeding,
  winter pruning, summer pruning, trellising, fertilizing, mowing, spraying, greenhouse work,
  trimming.
- Units in use: lb (kiwi berries, pawpaws, persimmons), half pint (figs).

---

## 12. Reference: what the Keep note showed (2026-09-16)

The current Google Keep task note, pasted flat, had about 53 top-level items and 11 subtasks
under these headings: Catch up activities, Solar punch list, Monkeys, Mini Tasks/Projects,
Spinning Plates, Greenhouse Changes Before Fall, Long Term, Farm Trials, Graft List 2027.

What it taught the design:

- **Targets.** Roughly a quarter of items point at a planting (train kiwis, train figs, mow
  over figs, graft care, pawpaw and persimmon plastic, elderberry posts, jujube removal, the
  windbreak). About half point at a barn, greenhouse, or area. A quarter point at nothing
  (orders, research, a planning meeting, a burn day). Features must be first-class targets and
  "no target" must be normal. Hence the overhead allocation rule.
- **Projects.** Two headings were really projects with subtasks (solar, greenhouse changes),
  and a few single lines were mini projects (build and hang barn doors).
- **Owners** appear as "(mostly Tim)", "(Marissa)", "- Tim", "question for Kat".
- **Seasons** appear as free text: "fall task as trees go dormant", "late fall, early winter",
  "late fall after fig harvest", "before cold weather", "Before Fall".
- **Questions** appear as a trailing "?", "(Needs discussion)", or "question for". Hence the
  discussion flag and its place in the weekly review.
- **Recurring** items had no intervals at all. They are things to keep up with, not schedules.
  Hence the standing-list model.
- **The graft list** is layout planning by variety, count, and row ("whole row, 1st old berry
  south rows"). Hence the graft plan on the grid, and the need for blocks the planner does not
  know about.
- **Notes** carry links, material questions, and alternatives in parentheses. The parser moves
  these to notes rather than leaving them in titles.
