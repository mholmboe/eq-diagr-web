*Note: this file was written while the app was developed, before this repository was started afresh with a single first commit. The commit numbers in its tables refer to that earlier history and are not in this repository.*

# Review feedback: implementation notes

Batch 1, 2026-11-26. Each item was implemented in the order given and committed on its own; the screenshots in `review/` were retaken afterwards (`npm run screenshots`). This file lists what was done, where it deviates from the request, what was found on the way, and the open questions to settle before the next batch.

Before the batch, the two fixes of the previous turn (concentration type switching, stale search result) were committed separately as `8b75ab2`, so that each review item has a clean commit.

## Items and commits

| # | Item | Commit |
|---|---|---|
| 1 | Stale plot: dimmed, with a "Settings changed – Make the diagram" badge | `16b4c1b` |
| 2 | Sticky "Make the diagram" bar in the settings column | `97c6c74` |
| 3 | `checkConcs()`: errors disable Make, warnings do not; type changes reset to the type default | `a12681d` |
| 4 | Chemical system tab: one primary button per state; neutral disabled primary | `db55650` |
| 5 | Reactions with tick boxes, no cut-off selects, "pSat", no empty Comment column | `f5abf89` |
| 6 | Plot cropped to the drawn area | `8568bcb` |
| 7 | `diagram.css` → `theme.css` with spacing, text and font tokens | `f4e2fd8` |
| 8 | Unsaved-changes mark = current `.dat` text ≠ last saved text | `ab53560` |
| 9 | `package.json` and a Playwright UI test in Chromium, WebKit and Firefox | `9c67d12` |
| – | Two fixes found while retaking the screenshots | `529bda9` |

Test status after the batch:
- `npm run test:ui`: 14 of 14 steps pass in Chromium, WebKit 18.4 and Firefox 137 (run twice after the last change).
- `npm run test:engine`: 185 of 185 pass.

## Deviations from the request

1. **Stale plot.**
   - The comparison is against a signature of the last run: the data-file text, the diagram form and the program arguments.
   - So the advanced options (temperature, ionic strength, steps and so on) count as changes too.
   - The colour option only redraws the plot, so it does not.
   - The mode is not part of the signature: switching to advanced mode with default options changes nothing.
   - The badge is a button that makes the diagram.
2. **Sticky bar.** It also works on the diagram page outside the app, where the whole page scrolls.
3. **Type defaults.**
   - The value is reset to the type default on *every* type change, not only varied ↔ fixed, because the units differ between types (total concentration, log, pH, pe, Eh).
   - Moving a component into or out of an axis now uses the same defaults.
   - This replaces the carry-over of values from `8b75ab2`.
   - The defaults follow upstream `DefaultPlotAndConcs`:

     | Type | Defaults |
     |---|---|
     | log activity (fixed) | pH 7, pe 8.5, log *P* −3.5, H₂O 0, otherwise −6 |
     | total concentration (fixed) | 1e-5 for cations, 0.01 for other components, 0 for H⁺ and e⁻ |
     | varied, H⁺ and e⁻ | pH 1–12; pe −15 to 15 or Eh −1 to 1 V |
     | varied, other components | log activity −10 to −1; log total −6 to −1; total 0 to 0.01 |

   - Errors and warnings mirror the checks in upstream `SedCalc`/`PredomCalc`.
     - A varied component outside the axes is an error for Predom, but only a warning for SED, as upstream.
     - "Y min must be below Y max" was added as an error.
4. **Fitting the concentration table into its column.** Two changes were needed in addition to the request:
   - Values below 1e-3 or from 1e6 are shown as `1e-6`.
   - The type "log total conc. varied" is now called "log total varied".
5. **Item 4:** the neutral style of disabled primary buttons applies to all pages, not only the Chemical system tab.
6. **Item 5:**
   - Unticked reactions are listed, struck through, at the end of the reactions table, where ticking them switches them on again. This mirrors the species found in a search.
   - While doing this I found that switched-off reactions were *also* listed among the active ones. That is fixed.
7. **Item 6:** the viewBox already followed the drawn lines; its margin was 0.4 cm and is now about 0.08 cm.
   - The visible white space came from the CSS, which forced the plot to the height of the pane and letterboxed it.
   - The plot now keeps its proportions, up to the pane height.
8. **Item 7, text scale:** it has six steps, not four.
   - `--text-xs` 11, `-sm` 12, `-md` 13, `-base` 14, `-lg` 15 and `-xl` 22 px. 14 and 22 px are used too often to fold into neighbours.
   - 16 px values became `-lg` (15 px); the two 17/18 px values stayed in px.
9. **Item 7, spacing:** values between the scale steps were rounded to the nearest step, ties upwards.
   - So some paddings grew by 2 px: 10 → 12 and 14 → 16.
   - Inline `style=""` attributes and the help-page stylesheet (`help-web/1_web.css`, in pt) were not converted.
10. **Item 7, fonts:** "Formula/code fields" are the fields with the class `formula` or `code` (the list is in `f4e2fd8`), plus all textareas.
11. **Item 8:** for a file not saved in this browser (opened from the computer, or an example), "last saved" is the text it was opened with.
12. **Item 9, browsers:** Chromium is Playwright's Chromium if installed, otherwise the installed Google Chrome (`channel: "chrome"`); only WebKit and Firefox are downloaded (`npm run install-browsers`, about 200 MB in `~/Library/Caches/ms-playwright`).
13. **Item 9, test runner:** the test uses `node:assert` and runs as plain Node, not `@playwright/test`, as `playwright-core` was asked for.
14. **Item 9, screenshots:** `review/make-screenshots.js` was merged into the test (`--screenshots=review`) and removed.

## Found and fixed along the way

- **`form is null`:** a field of a diagram tab changed before its data file had been read threw this error. It was found by the UI test in all three browsers, and such changes are now ignored.
- **Stale value on redraw (Chrome):** Chrome fires a pending `change` for a field while the concentration table is being redrawn, which could write the old value into the new row. This is now ignored.
- **Unsaved after a quick Make:** "Make the diagram" read the unsaved-changes mark to decide whether to save, but the mark follows an edit 120 ms later, so a quick Make could leave the file unsaved. It now compares the texts.
- **Cut-off fields (two regressions):** the new paddings, and then the new select widths, cut off concentration values and type names. The table now has fixed column widths. A check that measures the option text confirmed nothing is cut off in eight examples.

## Open questions

1. ~~**Type defaults vs carry-over.** Resetting on every type change is what you asked for. Should switching between types of the same kind keep the value instead, for example pH 7 → "pH varied" 5 to 9?~~ Settled later: a quantity switched between fixed and varied keeps its value (`changeType` in `spana.js`).
2. **Text scale.** Is the six-step text scale acceptable, or do you want it reduced to four steps (folding 13 and 14 px together)? That would change the look slightly.
3. ~~**Empty plot area.** After a file is opened but before the first diagram, it still says "Open a data file, or make one with the database search". Should it say "Click Make the diagram"? This is a small change I noticed but did not make.~~ Done later: with a file open it says "Click Plot the diagram".
4. **Where to run the UI test.** Since 2026-11-27 a GitHub Actions workflow (`.github/workflows/pages.yml`) runs the engine tests on every push to `main`. The UI test is still a local `npm run test:ui`; whether it should run in the workflow as well is open.
5. ~~Diagram fonts and colours (your question 10).~~ Done in batch 2, below.
6. **Still open from earlier:** whether the bundled eq-diagr release databases may be served publicly. They are public on GitHub Pages since 2026-11-27; the agreement with the upstream author is still to be made.

## Question 10: fonts, font size and curve colours in the diagrams

**Can the font be changed to something more modern?** Yes.
- Today every label is drawn from the line strokes that SED and Predom write into the plot file. That gives the plotter-style lettering.
- The plot file also keeps each label as text, with its position, size (e.g. 0.35 cm), angle (0° or 90°) and alignment (left, centre, right), in `TextBegin … TextEnd` blocks.
- So the web diagram can draw the labels as real SVG text in any font, and skip their strokes.
- The desktop Spana does the same when "Font" is not "None" (Preferences / Diagram windows: serif, sans-serif or monospaced).
- One step is needed: labels are stored as chemical names (`Fe 2+`, `Fe(OH)2(cr)`) with a few codes (`` `TOT' `` for a subscript, `$` for µ). The formatting into sub- and superscripts has to be done when drawing. Upstream has this logic in Java (`DiagrPaintUtility`, class `ChemFormula`, in LibChemDiagr), so it can be compiled into the engine or ported, rather than rewritten.

**Can the user change the font, the size and the colour scheme?** Yes; the desktop program already allows all three.

| Setting | Proposal |
|---|---|
| Font | sans (a modern default, e.g. the system UI font or a bundled open font such as Inter, so exports look the same everywhere), serif, monospaced, or "plotter" (today's strokes) |
| Text size | a scale (e.g. 80–150 %); advanced mode already has SED's "text height" option, which changes the layout itself |
| Curve colours | presets: the eq-diagr palette (today), a colour-blind-safe palette (Okabe–Ito), black and white; optionally the 11 colours one by one, as on the desktop |
| Line width | optional, as on the desktop |

The settings would live in the diagram tab (or a View menu item), apply to all diagrams, and be remembered in the browser.

**Exports, which is the decision needed:**
- SVG and PNG are made from the screen picture, so they would follow automatically.
- PDF and EPS are made by the upstream PlotPDF/PlotPS. These know only Times, Helvetica and Courier (`-f`), black and white or their own palette, and no user colours.
- There are two ways to make them follow:
  - **(a)** Pass the nearest font (`-f`) and accept that colours and font differ slightly from the screen.
  - **(b)** Make the PDF from the SVG in the browser with a small library (e.g. svg2pdf.js + jsPDF, about 300 kB). The PDF then matches the screen exactly, and EPS stays as it is.

**Estimate:**
- About a day: parsing the text blocks, chemical formatting, the settings and their storage, and tests.
- Plus half a day for option (b).

I recommend the sans default with the presets, and (b) for PDF.

## Batch 2: diagram fonts, text size, colours and PDF (question 10)

Not yet committed; done in this order. Engine tests 188/188 and UI test 15/15 in Chromium, WebKit and Firefox.

**What was done**
- **Labels as text.** `webpoc/web/chemtext.js` is a line-by-line port of the desktop label formatting: `chemF` and `replaceMinusSign`, plus the `~ $ ^` substitutions of `PrintFormula`.
  - For all 178 labels of the 15 example plot files, and some extra cases, it gives exactly the result of the Java `chemF`.
  - The reference output is in `webpoc/tests/chemtext/`, and `test-engine.js` (group Style) checks it.
- **Drawing.** `diagram.js` now has `parsePlt()`, which reads lines and labels (TextBegin/TextEnd) from a plot file, and draws from it.
  - With a font, labels are SVG `<text>` with sub- and superscript runs (0.9 × size, as on the desktop).
  - Labels are aligned on the extent of their own strokes, so they sit where the plotter lettering was.
  - The frame includes the measured label boxes.
  - The "plotter" style draws the strokes as before. sed.html and predom.html keep it.
- **Diagram style.** `Style…` above the diagram, or View > Diagram style…, has four settings:
  - labels: sans-serif (default), serif, monospaced, or plotter lines;
  - text size: 80–150 %;
  - curve colours: eq-diagr, colour-blind safe (Okabe–Ito, then Tol), or black and white;
  - lines: thin, normal or thick.
  - The style is the same for all tabs, remembered in the browser, and followed by open tabs at once.
  - The "colour" check box of the Options is replaced by the black-and-white palette.
- **PDF.** `pltToPdf()` writes a one-page PDF in the page itself, with no library. It contains the lines in the style's colours and widths, and the labels in the matching standard PDF font (Helvetica, Times or Courier), with sub- and superscripts as text rise.
  - Checked by rendering the PDFs with macOS `sips`: they look like the screen.
  - EPS still comes from PlotPS (plotter lines; black and white when the style is black and white).
- **Help pages updated:**
  - the diagram, including a new "The diagram style" section;
  - exporting and printing;
  - normal and advanced mode;
  - making a diagram;
  - the titration tutorial;
  - PDF.
- **Overview:** APP_OVERVIEW.md is updated too.

**Deviations from the proposal**
- **No bundled font.** The sans-serif style uses Helvetica/Arial rather than a bundled font such as Inter, and no PDF library was added.
  - The PDF uses the 14 standard PDF fonts, which need no embedding.
  - The screen uses the metric-compatible system fonts: Helvetica/Arial, Times New Roman and Courier New.
  - This keeps the app free of dependencies, and the PDF identical in layout to the screen.
  - A bundled font would need embedding in the PDF (font file plus subsetting, about 300 kB or a library).
- **No per-colour editing.** The 11 colours cannot be edited one by one; there are three palettes.
- **Text size.** It is a factor on the drawn labels. SED's "Text height" option (advanced) still changes the layout itself.
- **Unencodable characters in the PDF.** The PDF fonts use WinAnsiEncoding, plus Symbol for Δ and a few Greek letters. A character outside these would show as "?". No label of the examples has one.

**Open questions**
1. Should the default stay sans-serif, or be the plotter lines, as the desktop programs draw them by default?
2. Should EPS also be written in the page, like the PDF, so that it follows the style too? Or should EPS go, now that SVG and PDF cover vector output?
3. Do you want the 11 colours editable one by one, as on the desktop, or are the three palettes enough?
4. Labels that overlap curves (e.g. "FeOH⁺") sit where SED put them, as on the desktop. Moving them is a matter for SED, or for editing the SVG.

## Batch 3

Batch 2 was already committed (`40a2fc8`) when batch 3 arrived, so there was nothing to commit first. Batch 3 was done in the order given, one commit each. Requests that came in during the batch were committed separately; they are listed after the items.

| # | Item | Commit |
|---|---|---|
| 1 | "Settings changed" badge in the toolbar row, right, next to Style… | `ac5fa97` |
| 2 | Program messages printed once | `435ec8d` |
| 3 | No label cut off: test for 17 examples × 3 fonts × 150 %, and fix | `1282d9a` |
| 4 | Sticky Make bar: border and shadow only while settings scroll under it | `aae7fd0` |
| 5 | Merge: a button with a chooser | `1a17eac` |
| 6 | Type switching keeps the value for the same quantity | `0ecea09` |
| 7 | Empty plot after opening a file: "Click Make the diagram" | `b81f09f` |
| 8 | Help and overview: non-embedded PDF fonts; EPS keeps the plotter lettering | `146f194` |

**Done on request during the batch**
- **Faster start with the KTH database (`71da933`).**
  - The components of text databases are read in the page, so the periodic table no longer waits for the 3.9 MB engine. They are identical to the engine's result, which is now tested.
  - The KTH files are fetched once instead of three times.
  - Through a server limited to 10 Mbit/s, the periodic table is usable after 0.5 s instead of 3.9 s; at 50 Mbit/s, after 0.5 s instead of 1.3 s.
  - A first search still waits for the engine: 0.53 MB if the host serves it gzipped, 3.9 MB otherwise.
- **Periodic table.**
  - e⁻ is a cell, "e⁻", in the H row and the Ti column (`436a8ab`, `03e5d9b`).
  - There is no water button any more (`911ec80`, `83f5a22`). Water is a component only with the advanced option "include H2O as a component".
  - The advanced "other" button under e⁻ remains only for databases with other components not linked to an element, such as Pm³⁺, Cf³⁺, Cm³⁺ and Bk³⁺ in Medusa-Hydra.
- **Water question and warning (`8bc5ed8`).**
  - Choosing water as a component first explains that it is needed only to model the activity of water in concentrated solutions (gypsum).
  - The diagram tab warns when H2O is a component and no ionic strength is given.
- **Sulfate in the KTH database (`fb5b690`).**
  - Every KTH search with SO₄²⁻ stopped, because KD1280.skv has no log K for H2SO4. The desktop DataBase stops in the same way.
  - The search now leaves out species without a log K, with a note, and continues. A UI test step covers it.

**Deviations and notes**
- **Item 1:** the badge is in the toolbar row (the alternative you named), so it can never cover the plot. On narrow screens the row wraps.
- **Item 2:** the cause was a double capture.
  - The desktop SED and Predom print most messages both to their message window and to the console, and the engine sent both streams to the same log.
  - The fix (`DedupLog`, with a rebuilt `engine.js`) keeps the message-window stream. It drops a console line only when it repeats a line just written there.
  - The log therefore equals the text of the desktop message window: the console output, plus a few lines the desktop shows only in the window, such as "Saving plot file…".
  - It was compared with the desktop jar's output. Console-only debug lines are kept.
- **Item 3:** the check found 25–32 labels outside the drawing.
  - All were subscripts at the bottom (for example "Log [Cl⁻]TOT") or superscripts at the top. More in WebKit, whose text boxes are slightly taller.
  - The frame now uses each run's own size and shift, with the font's full ascent and descent, and 3 % extra width.
  - The check runs in all three browsers.
- **Item 4:** the border is shown when settings are hidden under the bar (detected with an IntersectionObserver on a marker after the bar). It is not shown when the end of the settings is in view.
- **Item 6, quantity pairs:** "log total ↔ log total varied" has no fixed counterpart: the data files have no fixed log total concentration, only "log total varied". Changing to or from it therefore resets to the default.
- **Item 6, the rules:**
  - Varied → fixed gives the middle of the range.
  - Fixed → varied gives a range of the default width centred on the value, moved inside these limits:

    | Quantity | Limits |
    |---|---|
    | pH | 0–14 |
    | pe | −25 to 25 |
    | Eh | −2 to 2 V |
    | log activity | −20 to 1 |
    | log *P* | −20 to 2 |

  - A total concentration becomes 0 to twice the value (for H⁺ and e⁻: value ± its magnitude).
  - Moving a component into or out of an axis follows the same rules.
- **Item 7:** opening a file in a tab also clears an earlier diagram of that tab and disables its export buttons.

**Open questions**
1. **Range limits (item 6).** Are the limits above right for teaching, or should, for example, pH be allowed down to −2 (SED warns below that)?
2. **Engine download.** Should the dev server (`serve.py`) also serve gzip-compressed files, to try the speed of a real host locally?
3. **KTH H2SO4.** Should it be reported upstream (eq-diagr-kth), or given a log K in the bundled copy? The bundled copy is unchanged for now.
4. **Medusa-Hydra.** Its Pm³⁺, Cf³⁺, Cm³⁺ and Bk³⁺ have no element in its element file, so they appear under "other". Is that worth a note to the upstream author?

## Batch 4: axes of the diagrams

Requested as "tick steps, tick style and more such options"; done as agreed: tick style, grid and frame in the shared Style dialog, tick steps per diagram in advanced mode. Committed as `1878c72`. Engine tests 193/193; UI test 17/17 in Chromium, WebKit and Firefox.

**What was done**
- **Axes drawn by the page.** The plot file marks its axis block (`-- AXIS --`: frame, ticks, numbers) and records the axis lengths, the origin and the low and high value of each axis.
  - `diagram.js` (`withAxes`) leaves that block out and draws the axes itself. This applies with a font only; the plotter style keeps the program's axes.
  - By default nothing changes visibly: the same tick values (read from the program's numbers), ticks inside, and the program's frame (SED: two axes; Predom: a box).
  - The axis titles move with the numbers, so they never overlap.
- **Style dialog, new "Axes" group** (all diagrams, both modes):
  - tick marks: inside, outside or crossing;
  - minor ticks: none, 2 or 5 per step;
  - grid lines: none, at the numbers, or at all ticks;
  - frame: as the programs, axes only, or a box with the ticks repeated on top and right;
  - axis lines: thin, normal or thick.
- **Tick step per diagram** (Options, advanced mode): a step in the units of each axis, or empty for the program's ticks. It redraws at once without a new calculation, and does not mark the plot as out of date.
- **Exports:** SVG, PNG and PDF follow. EPS and `.plt` keep the program's axes.
- **Tests:**
  - an engine test of the tick values, grid and box;
  - UI test steps for the grid and a tick step;
  - the label-clipping check also runs once with ticks outside, minor ticks, a grid and a box.
- **Docs:** help ("The diagram": style table and a new section on tick steps; making a diagram; exporting) and APP_OVERVIEW.md are updated.

**Deviations**
- **Axis ranges** are not in the Style dialog. They are part of the calculation (the range of the X-axis component, and Y min/Y max) and stay in the diagram settings. The help says so.
- **Tick steps are kept in the browser for the data file** (IndexedDB `settings`, key `ticks:<file name>`), not in the `.dat`. The data-file format has no field for them, and the files should stay readable by the desktop programs. A downloaded `.dat` therefore does not carry them.
- **Tick steps are ignored in normal mode**, like the other advanced options.
- **A step that would give more than 200 ticks** is ignored (the program's ticks are used).
- **Number format** (decimals, 10ⁿ) is not a separate option. With a given step, the numbers get the decimals of the step (2.5 → −7.5, −5.0, …). Otherwise the program's own numbers are used.
- **Axis-title size** follows the text size of the style; there is no separate setting.

**Open questions**
1. Should tick steps also apply in normal mode once they are set (the diagram then looks the same in both modes), or stay advanced-only?
2. Is a separate number format (fixed decimals, or scientific notation on linear concentration axes) needed?
3. Grid colour and style are fixed (light grey, solid). Is a dashed or darker grid wanted for printing?

## Overnight pass (2026-11-27): review of the app, colour themes, live mode and other additions

Requested as an open brief: go through the app, fix bugs, update the documentation and help, consider new features (a live view with sliders was named), and add colour themes (light, dark, original). All of it is committed locally in six commits and nothing is pushed. Engine tests 193/193; UI test 22/22 in Chromium, WebKit and Firefox.

| Commit | What |
|---|---|
| `43c8017` | Review pass: one-click elements, marked selection, Predom defaults, round range limits, remembered search options |
| `bfe3b19` | Colour themes: as the computer, light, dark, original |
| `07da6a4` | Live mode with sliders; coordinates and cross-hair on the diagram |
| `bc3525c` | Species at the pointer; files dropped on the window; printing the diagram |
| `af7e481` | A link to a diagram that carries the data file |
| `0ad020e` | Live mode on narrow screens: the diagram stays above the settings |

**Review pass: what was found and changed**
- **Selecting components took two clicks for every element**, also for the elements that have a single component in the database (Na, Cl, e⁻). Such an element is now selected by the click on the element. Elements with several components (Fe, Cu, C, S) still list them.
- **The periodic table did not show what was selected.** Elements with a selected component are now filled with the accent colour.
- **Switching to a predominance diagram with e⁻ in the system** left a metal on the Y-axis. e⁻ now goes to the Y-axis (the Pourbaix arrangement), and the main component is the one with most species rather than the first in the list (which was often Na⁺).
- **A fixed value turned into a range** gave limits such as Eh −0.497 to 1.503 V. The limits are now rounded (0.1 V for Eh, half a unit otherwise), and Eh is shown with three decimals.
- **On a phone the diagram was made out of sight**, below the settings. The page now scrolls to it.
- **The search options** (temperature, pressure, solids, redox) were forgotten on reload; they are now kept in the browser.

**New: colour themes** (View > Colours)
- "As the computer" (the default, as before), "Light", "Dark" and "Original".
- Original uses colours read from the Java sources of Spana and DataBase: grey panels, dark blue (`#000099`) titles and accent, purple (`#990099`) for warnings, square buttons with the light gradient of Swing, Tahoma, and the periodic table on the yellow (`#ffff99`) panel of DataBase.
- Text on accent-coloured buttons was white in the dark theme, on a light blue (contrast about 2.6:1). It is now dark there (token `--on-accent`).

**New: live mode** (the "Live" tick beside Make the diagram)
- Every change of a setting makes the diagram again; the stale badge and the dimming are kept for settings in error.
- A slider under each fixed value: pH, pe, Eh, log *P* and log activity between the limits of the quantity; total concentrations on a logarithmic scale from 10⁻⁹ to 10 mol/kg; H⁺ and e⁻ totals linearly around zero.
- One calculation runs at a time, and the wait before the next follows the time of the last (40 ms to 1 s). The examples tried (first diagram, fixed CO₂ pressure, the Cu Pourbaix diagram) take 15 to 60 ms per diagram on the development Mac, so the diagram follows the slider while it is dragged (16 diagrams during a one-second drag in the test).
- The data file is saved two seconds after the last change, not for every diagram.
- On a narrow screen the diagram stays in the upper half of the tab and the settings scroll under it.

**New: reading values off the diagram**
- The pointer (or a touch) shows the coordinates in the units of the axes under the diagram, with a cross-hair on the screen only.
- For SED diagrams of fractions, solubilities, log concentrations and log activities a second line lists up to six species at the pointer's X, interpolated from the table of results.

**New: smaller additions**
- **A link to a diagram** (File > Copy a link to this diagram): the data file travels in the URL fragment, compressed. Opening the link opens the file and makes the diagram. Meant for handing a prepared system to a class.
- **Drag and drop**: `.dat` files and database files dropped anywhere on the window.
- **Printing** (File > Print the diagram, Ctrl/⌘+P): the diagram alone.
- A favicon for the app window.

**Documentation**
- Help: "Making a diagram" has a section on live mode; "The diagram" describes the readout; "Files in the browser" describes the link; "Working with the app" has the colours, dropping files and the print shortcut; "Exporting and printing" describes printing; the first-diagram tutorial ends with the readout and the slider; "Searching the database" and the two redox tutorials follow the one-click selection.
- `APP_OVERVIEW.md`: workflow, menu table, form inputs, state table, tests, known issues and the verbatim appendices (menu array, `theme.css`, `app.html`, the Chemical system form) follow the code.
- `README.md` is new: what the repository holds, how to run and test the app.

**Deviations and decisions made without asking**
- **The diagram stays black on white in the dark theme**, and so do the help pages. The diagram is a document that is exported and printed as shown; its colours belong to the diagram style.
- **Sliders are shown in live mode only.** Without live mode a slider would only raise the stale badge, and the table stays as compact as it was for students.
- **Sliders exist for fixed values only**, not for the two ends of a varied range or for Y min and Y max.
- **Slider ranges are the limits of the quantity**, not a window around the current value. For pH this is 0 to 14 in steps of 0.1; for log activities −20 to 1, which is coarse on a short slider (the arrow keys move one step).
- **Live mode saves the file** (after two idle seconds), in line with Make, which always saved. Dragging a slider therefore changes the stored file.
- **A shared link makes the diagram at once** on opening, although an opened file normally waits for Make.
- **The species readout is interpolated** from the table (51 points by default) and is left out when the table is not in the units of the axes. Predom diagrams show coordinates only.
- **The readout sits under the diagram**, not in a tooltip at the pointer, so that it never covers a curve and works with touch.
- **The single-click selection applies to H⁺-like cases too**: an element with one component that is already selected only shows its component.
- The request named "light, dark, original"; "As the computer" was kept as a fourth choice and remains the default, since it was the behaviour until now.

**Not done (considered, left for a decision)**
- A normal-mode control for the ionic strength (none, fixed, calculated). It changes the chemistry shown to students and deserves a decision on the default.
- The predominant species at the pointer in Predom diagrams. It needs either a point calculation per pointer position or the grid of the calculation, which the plot file does not carry.
- Zoom by dragging a rectangle on the diagram (it would rewrite the axis ranges and recalculate).
- Sliders for temperature and for the ends of the axes.
- A dark variant of the diagram and of the help pages.

**Open questions**
1. Should "Original" imitate the desktop programs more closely (the exact button and panel colours on Windows), or is the present approximation enough? It was built from the colour constants in the Java sources, not from a side-by-side comparison.
2. Should live mode be on by default for new users? It is off, so that the first diagram of the tutorial is still made with a click.
3. Should live mode save the data file at all, or only Make and File > Save?
4. Is the link format acceptable for the course (a long address, data in the fragment), or would a short link through a server be wanted later? The present form needs no server.
5. Should the slider of a total concentration cover a narrower range around the value (finer control) instead of 10⁻⁹ to 10 mol/kg?

## Text editor for the data file (2026-11-27)

Advanced mode has a button `Edit .dat…` beside the export buttons, and the same command under File > "Edit the data file as text…". It opens the text of the data file, with the settings of the form written into it, in a text box.

- **Apply** reads the text with the same two engine calls as File > Open (`datDefaults`, then `datRead`). The data file of the tab is replaced only when both succeed; otherwise the message of the programs is shown under the text and the line they name is selected.
- **The file is rewritten by the engine**, as on opening. Comments after the reactions survive; the comment of the first line is regenerated by the programs.
- **Not saved on Apply.** The tab is marked as changed and the diagram shown is marked out of date (or made again in live mode); the file is saved by Make or File > Save, as after the other changes of the chemical system.
- **Cancel and Escape ask** before discarding a changed text.
- The read-only "Data file (.dat)" section under the diagram is kept as it was.

Tests: one new UI step (read error, discard question, apply, hidden in normal mode); 23 of 23 pass in Chromium, WebKit and Firefox. Screenshot `review/17-edit-data-file.png`.

The button is in both places since the question was put: `Edit .dat…` in the export row and "Edit the data file as text…" beside "Merge with another data file…" in the Chemical system section, both opening the same editor.

## GUI pass: sizes, placement and normal mode (2026-11-27)

Every screen was photographed in normal and advanced mode at 1360, 1024 and 390 px, and all visible buttons, lists and fields were measured (height, width, text that does not fit).

**Found and fixed**
- **Three control heights in one row.** Lists were 36 px, text fields 29 px and number fields in tables 24 px, so "X-axis component" stood taller than "Y min" beside it. Fields and lists are now 32 px, those in tables 28 px.
- **Secondary buttons as heavy as the main one.** "Load your own files…", "Download .dat", "Merge with another data file…", "Download Statistics.txt" and others were 40 px and bold, as "Search" and "Make the diagram". Only the main action of a form keeps that size (38 px); other buttons are 32 px in medium weight.
- **Buttons that were too small.** The ↑ ↓ × buttons of the database list were 25 × 18 px, the move arrows of the components 20 × 23 px and "delete" 23 px high; all are now at least 26 px. On touch screens every control is 4 px higher.
- **Text cut off in lists.** "default (simplified HKF)", "as the programs (SED: axes, Predom: box)" and the HaltaFall debugging levels did not fit; the first two are shorter, the debugging list has the full width.
- **Labels of two lines** ("Tolerance for activity coefficients", "Comment lines start with") pushed their field below its neighbour. The labels are shorter and the fields of a row are aligned at the bottom.
- **Settings below the diagram at 1024 px.** With the file list open, a 1024 px window stacked the two columns as on a phone. They now stay side by side down to a tab width of 701 px, and the settings column narrows from 380 to 300 px.
- **Concentration table.** The header "Value or from" took two lines and a fixed value showed an empty, disabled "to" field. The header is one cell, "Value, or from – to", and the unused field is hidden. The five-line note is one line, with the details in its tooltip and in the help.
- **Buttons shown too early.** "Download .db and .elb" and "Use it instead of the databases above" were visible before any merge, because `.row { display: flex }` overrode the `hidden` attribute. A global rule fixes this for all elements.
- **Empty controls.** Without a binary database the conversion tool showed an empty list; it now says so and is disabled. An empty "Program messages" box is not drawn.
- **Tables of the Chemical system section** were laid out as a grid by the shared class name `grid`; they are tables again, and the log *K* fields have a fixed width.

**Fewer controls in normal mode**
- Chemical system tab: "Load your own files…" (still in the file list and the Database menu), "Download .dat" (still under File) and the pressure are shown in advanced mode only. Normal mode has the database, the periodic table, the temperature, Search and "Make a diagram…".
- Diagram tab: "allow reversed axes" is an option of advanced mode. Normal mode keeps the ionic strength under Options.

**Considered and left**
- The export row keeps one button per format. A single "Export" list would be more compact but costs a click for the most common action.
- The Options box of the Chemical system tab now holds the temperature alone in normal mode; it was kept as a box so that the place of the options is the same in both modes.
- Several blue buttons in the Database tools ("Make the statistics", "Search", "Merge"): each is the main action of its own section.

Tests after the pass: 193 engine tests, 17 examples, 23 UI steps in Chromium, WebKit and Firefox. Screenshots 01 to 17 retaken.

Open questions: (1) should the temperature also move to advanced mode, since the default KTH database has data for 25 °C only? (2) Should "Download .dat" return to normal mode on the Chemical system tab if students hand in data files?

## Features of the desktop programs not in the browser version (2026-11-27)

The menus, dialogs and options of the desktop Spana, DataBase and DataMaintenance were listed from the Java sources (`MainFrame`, `Disp`, `Select_Diagram`, `OptionsGeneral`, `OptionsDiagram`, `OptionsCalcs`, `DiagrExport`, `DiagrConvert`, `ModifyChemSyst`, `LogKchange`, `FrameDBmain`, `ShowDetailsDialog`, `DataMaintenance`) and each item was looked up in the web app. Calculations, diagram types (all nine), the database search with its options, the changes of a chemical system, the database tools and the references are covered and are not repeated here.

**Missing, and possible in a browser**

| Desktop feature | Where in the desktop | State in the web app |
|---|---|---|
| Open and display a plot file (`.plt`) | Spana, File > Plot file > Open; list of plot files in the main window | Added afterwards, see the next section. |
| Copy the diagram to the clipboard | Diagram window, Copy as (image, EMF, WMF/EMF in RTF, MacPict) | A PNG copy was added afterwards, see the next section; EMF and WMF are not possible. |
| Size and format of the bitmap export | Diagram window, Export to bitmap file (formats of Java ImageIO, width and height in pixels) | The size was added afterwards, see the next section; PNG is the only format. |
| Page options of the PDF and PS conversion | Diagram window, convert to (size in %, margins, portrait or landscape, font, header line, PS or EPS) | PDF as on the screen and EPS with the defaults of PlotPS; none of the page options. |
| Pen colours and background | Preferences > Diagram windows (a colour for each pen with reset, colour / black on white / white on black, "print colours", line thickness for printing) | Three fixed palettes and three line widths; no custom colours, no white on black, printing uses the screen style. |
| Free aspect ratio | Preferences > Diagram windows, "Keep diagram's aspect ratio", "Constant size (21x15)" | The diagram always keeps its proportions. |
| Diagram name | Diagram setup, "Diagram name" | The diagram and its files are named after the data file. |
| Save as defaults | Diagram setup, "Save as defaults"; the preferences are kept in an ini file | The diagram style, the mode, the theme and the search options are remembered; the calculation options of a diagram tab (steps, tolerances, activity model, table format) are not. |
| Table of results on or off | Diagram setup, "write a file with table of results" | SED always writes the table (the readout on the diagram needs it). |
| Details of a reaction | DataBase, right-click > show Details (reaction, log *K*° at 25 °C and at *t*, *p*, Δ*H*°, Δ*C*p°, highest temperature for extrapolation, references in full, comment) | Added afterwards (click a species name), see below. |
| Delete reactions for good | Modify chemical system, "Delete reactions" (several at once) | Reactions are switched off with a tick box and stay in the file with a "*"; removing them needs the text editor. |
| The list of database files in normal mode | DataBase, Data > Database files (add, remove, order) | Normal mode replaces the whole set with "Load…"; adding, removing and ordering are in the Database tools of advanced mode. |
| Session files | DataMaintenance, Open session / Save session | The set of databases is remembered in the browser; there is no session file to hand to somebody else. |
| Search and index of the help | JavaHelp window | A search was added afterwards, see below; there is no index of keywords. |
| Two diagrams side by side | One window per diagram | One tab is visible at a time; two browser windows work. |

**Present in another form**
- Ionic strength "fixed / calculated": one field, where −1 means calculated.
- "Edit" a data file in a text editor: the text editor of advanced mode.
- "Add name to list" and "Save as": the file list and File > Save data file in this browser.
- "Show messages and errors", "Verbose output": the "Program messages" section and the debugging options.
- "Search and Exit": "Make a diagram…".

**Not applicable in a browser**
- Run > file Explorer and command Prompt; the paths to SED and Predom, to the program for new data files and to the text editor; file associations for `.dat` and `.plt`; a single running instance; running the jar files in a separate process and keeping their windows open; window sizes; antialiasing; locating the diagram-making program from DataBase.
- Batch mode and the command-line options of SED and Predom. The desktop jar files remain the way to run those.

**Not in the desktop either** (listed earlier as missing by mistake): zooming in the diagram.

Suggested order if these are taken up: opening plot files, the clipboard copy and the PNG size are small and useful in a course; the details of a reaction and a help search come next; the page options of the PDF conversion and custom pen colours are larger.

## Three of the missing features added (2026-11-27)

- **Plot files.** File > "Open data or plot file…", the "Open…" button of the file list and dropping a file accept `.plt`. The file opens in a tab with the drawing alone (no settings column); SVG, PNG, PDF, EPS, `.plt`, Copy, printing, the readout of coordinates and the diagram style work. A text that is not a plot file gives a message and no tab. Plot files are not kept in the browser: the desktop Spana lists them beside the data files, here they are opened from the computer each time.
- **Copy.** A "Copy" button above the diagram and File > "Copy the diagram as an image" put a PNG on the clipboard. Vector formats on the clipboard (EMF, WMF) are not possible in a browser.
- **PNG size.** The diagram style has "PNG image, size (long side)": 800, 1200, 1600 (as before), 2400, 3200 or 4800 pixels, for the PNG file and for the clipboard.

Tests: one new UI step (24 in all). The clipboard is replaced by a recorder in the test, since WebKit and Firefox give a test no clipboard access; in Chrome the real clipboard was read back by hand (1600 × 1402 and 800 × 701 pixels for the Cu Pourbaix example, from the button and from the menu).

Not done: other bitmap formats (JPG, BMP, GIF), since PNG serves the same uses.

## Details of a reaction and a search in the help (2026-11-27)

- **Details of a reaction.** A species name in the result of a search is a link. It opens a window with the reaction, log *K*° at 25 °C, log *K*° at the temperature and pressure of the search when these differ from 25 °C and 1 bar, Δ*H*° and Δ*C*p° (or a note that a six-parameter function or a table of values is used), the temperature and pressure up to which the data are valid, the reference keys with the full references, and the comment. This is the content of "show Details" in the desktop DataBase. The engine was rebuilt for it: `WebSearchResults.details` now also returns `equation`, `logK25`, `deltaH`, `deltaCp`, `analytic`, `lookUp`, `tMax` and `pMax`.
- **Pressure in normal mode.** Since the pressure field is shown in advanced mode only, a search in normal mode now always uses pSat, also when another pressure was chosen earlier in advanced mode.
- **Search in the help.** A field above the contents lists the pages that contain all the words typed, with the pages that have the words in their title first and a line of text around the first match. The index (`web/help/search.json`, 130 pages, 238 kB) is written by `make_help.py` and read at the first search. Whole words are not required ("precip" finds "precipitation"); there is no index of keywords as in JavaHelp.

Tests: one new engine test (194) and two new UI steps (26), passing in Chromium, WebKit and Firefox. Screenshots `19-reaction-details` and `20-help-search`.

Still open from the list above: the page options of the PDF conversion, custom pen colours and white on black, a free aspect ratio, a diagram name, saved defaults for the calculation options, the table of results on or off, deleting reactions for good outside the text editor, the list of database files in normal mode, session files, and two diagrams side by side.

## Kept diagrams, log K sliders and the rest of the desktop features (2026-11-27)

**Kept diagrams (what if)**
- "Keep" above the diagram keeps the diagram shown; the next diagrams of the tab are drawn over it. Up to six are kept. Kept curves have broken lines (one pattern per kept diagram), lighter colours and no labels, and are clipped to the axes.
- A kept diagram is mapped to the present axis ranges, so the pH range or the Y range may change between the diagrams. A diagram with other quantities on the axes is not drawn, and the legend says so.
- The legend under the diagram is generated from what differs: concentrations, log *K*, reactions switched on or off, ionic strength, temperature, steps, activity model. A click on a name under the drawing replaces it with a typed one.
- The kept diagrams and the legend are in the SVG, PNG and PDF files, the clipboard image and the print. EPS and PS files do not have them, since PlotPS draws the plot file alone.
- They belong to the tab and are not saved.

**Sliders for log K**
- In live mode each log *K* of the Chemical system section has a slider: three units to each side of the value the file was opened with, steps of 0.05. The table is not redrawn while a slider moves.
- A changed log *K* is bold, and a ↺ button takes it back to the value the file was opened with. The original values are remembered for the open tab only.
- The changed value is saved with the data file, as a typed value is. This is the main thing to decide: see the open questions.

**Desktop features added**
| Feature | Where |
|---|---|
| Page of PDF and PostScript files: diagram alone, A4 or Letter; portrait or landscape; margins; size in %; header line; EPS or PS | Style… > PDF and PostScript page |
| Own colours for the eleven pens, and white on black | Style… > Curve colours |
| Proportions of the diagram | Style… > Width (75 to 150 %); the lettering keeps its shape |
| Diagram name for the exported files | Diagram section (advanced) |
| Saved defaults for the calculation options | Options > Save as defaults, Program defaults (advanced) |
| Table of results on or off | Options > Table of results (advanced) |
| Deleting reactions for good | Chemical system > Delete the unticked reactions… (advanced) |
| Adding database files in normal mode | Loading files asks: add, or use instead |
| Session files | Database tools > Save session…, Open session… |

**Left out, with the reason**
- Bitmap formats other than PNG: PNG serves the same uses.
- Separate colours and line width for printing: the print is the diagram as shown, with the diagram style.
- Two diagrams in separate windows: the kept diagrams compare them in one drawing, and two browser windows work.
- An index of keywords in the help: the search covers it.
- Removing and ordering database files in normal mode: this stays in the Database tools, to keep normal mode small.

**Decisions made without asking**
- The width changes positions along X only; the desktop option stretches the diagram to the window instead.
- "Save as defaults" does not include the temperature, the title, the diagram name or the tick steps.
- The page options of the PDF live in the diagram style and are reset by "Default style".
- Loading database files now always asks "Add" or "Use instead" when databases are in use (one more click than before).
- A session file holds the database files themselves (base64 in JSON), since a list of paths means nothing in a browser.

Tests: 194 engine tests, 17 examples, 31 UI steps in Chromium, WebKit and Firefox (five new steps). Screenshots `21-kept-diagrams` and `22-white-on-black`.

**Open questions**
1. Should a log *K* changed with a slider be saved with the data file at all? An alternative is to keep slider changes out of the stored file until the user saves explicitly.
2. Are six kept diagrams enough, and should the labels of the kept curves be drawn as well (smaller, in the lighter colour)?
3. Should "Keep" be in the Run menu only, to keep the row of buttons above the diagram short? It is in both places now.

## Designer comments and the saving of log K (2026-11-27)

- **Names.** "Search" is "Search reactions", "Make a diagram…" is "Create a diagram", and "Make the diagram" is "Plot the diagram" (button, Run menu, the badge "Settings changed – Plot the diagram", status texts and help). The diagram types are listed without "(SED)" and "(Predom)".
- **Both axes in the table.** The row of the component in the X-axis was marked "X-axis" while the Y-axis of a SED diagram, which is not a component, was not shown there. The table of concentrations now ends with a "Y-axis" row that says what the axis shows (log concentration, log solubility, pH calculated, …) and holds the two range fields, which were "Y min" and "Y max" in the Diagram section. A fraction diagram has the row without a range. In a predominance diagram both axes are components and are marked as before.
- **A changed log K is a trial.** The saves that the app makes by itself (when a diagram is plotted, and in live mode) leave out the log K values changed in the tab, whether by slider or typed. The status line says so, and the tab stays marked as changed. File > "Save data file in this browser", or "Save" when the tab is closed, writes them; they are then the values of the file. The downloaded `.dat` and a link carry the values as shown. A log K changed in the text editor is part of the file.
- **Tables of kept diagrams.** With kept diagrams, the `.csv` file has the table of the diagram shown followed by the tables of the kept ones, each under a comment line with its legend name. The `.dat` file remains the present data file; the data files of kept diagrams are not exported.
- The buttons above the diagram are a little narrower, so that "Style…" stays in the row at a pane width of about 500 px.

Tests: 32 UI steps in Chromium, WebKit and Firefox. The pointer readout step polls now: in Chromium the first pointer move after a diagram appeared was not delivered in some runs (two of five here), which made that step and the two after it fail.

## Sliders for the ionic strength and the temperature (2026-11-27)

- In live mode the ionic strength (0 to 1 mol/kg, under Options) and, in advanced mode, the temperature of the calculation (0 to 100 °C) have a slider under their field. A note under the table of concentrations says where the other sliders are (log *K* under Chemical system, ionic strength under Options).
- The temperature slider changes the activity coefficients and the Eh scale only. The log *K* values of a data file belong to the temperature of the database search and do not follow it; the field has a tooltip that says so, and the help explains it.

Not done: a temperature slider that recalculates the log *K* values. It needs the database search to run again for every position (with a database that has enthalpy data, which the default KTH database has not), and the result would replace the data file of the tab.

## Button bar at the top, a steady drawing in live mode, and the texts above the diagram (2026-11-27)

- **"Plot the diagram" and "Live" are at the top** of the settings column, above the Chemical system section, and stay there while the settings are scrolled under them (before: at the bottom of the column).
- **The drawing does not jump in live mode.** When an ionic strength is given, the programs write the temperature on a new line above the diagram, so the drawing got taller and the axes moved. In live mode the frame of the drawing now keeps room for that line from the start, and it never shrinks while the axes stay the same (`steadyFrame` in `diagram.js`; the page keeps the frame of the drawings of the file so far). Without live mode the drawing is as tight as before. The texts themselves stay where the programs put them: the temperature still moves up a line when the ionic strength appears, into the room kept for it.
- **Texts above the diagram can be left out.** Style… has three tick boxes: concentrations, temperature, ionic strength (both modes; the question asked for advanced mode at least). They apply to the screen and to the SVG, PNG and PDF files; EPS, PS and `.plt` keep all texts, since they are the plot file of the programs.

Decision made without asking: the heading options are in the diagram style, which is shared by all diagrams of the browser, not a setting of one diagram.

- **The temperature keeps its place** (added after a comment on the above): with an ionic strength, the programs write "I=" where the temperature was and move "t=" to a new line. In the drawing of the app the two change places (`headingOrder` in `diagram.js`): the temperature stays where it is without an ionic strength, and "I=" is on the new line above the concentrations. Checked on six examples (SED and Predom, one to four concentrations), where the programs always follow that rule. EPS, PS and `.plt` files keep the order of the programs.

## Constants as individual steps (2026-11-27)

The data file holds accumulated constants (H₃PO₄ from 3 H⁺ and PO₄³⁻: 21.702), while students know an acid by its steps (pKa 2.15, 7.21, 12.35). Above the reactions table, "Constants shown as" now chooses between "accumulated log K" and "individual steps (pKa)".

- In the individual view each species that is a step of an acid shows the pKa of that step, marked "pKa" with the reaction in its tooltip. For the phosphate system of the KTH database: 2.149, 7.207, 12.346, and pKw 14 for OH⁻. Hydrolysis of a metal ion is shown the same way (Fe²⁺ + H₂O ⇌ FeOH⁺ + H⁺, 9.1 in the first example file).
- The field, the slider of live mode and the ↺ button work on the step. A changed step moves the accumulated log K of its species and of those further out in the chain, so the other steps keep their values.
- Species that are not a step (a metal–ligand complex, a solid, a gas, two species with the same stoichiometry) keep their accumulated log K, marked "log K".
- The data file is unchanged in format: it always holds accumulated values. The choice is remembered in the browser.

Decision made without asking: the steps are always written as acid dissociation (pKa). A view in base constants (pKb) or in stepwise formation constants of metal complexes (log K₁, log K₂ for ligands other than H⁺) was not added.

- **Wording** (after a comment): the choice reads "accumulated log K" and "stepwise pKa". The values are pKa = −log Ka; "log Ka" would have the opposite sign (−7.207 for H₂PO₄⁻), and pKb values are not shown.

- **"Create a diagram" beside "Search reactions"** (after a comment): the two buttons of the Chemical system tab are in one row above the species found, so the second one is in view without scrolling past a long result. Before a search it is there but disabled.

- **pKb as a third choice** (asked for): "stepwise pKb" shows pKw − pKa for each step, the pKb of the base of that step, with pKw from the reaction of OH⁻ in the data file. Phosphate in the KTH database: 11.851, 6.793 and 1.654 in the rows of H₃PO₄, H₂PO₄⁻ and HPO₄²⁻. The row of OH⁻ is marked "pKw" in both stepwise views. Fields, sliders and the reset button work on the pKb.

## Phone pass: Chemical system and diagram tabs (2026-11-27)

Checked at 390 × 844 with touch emulation in Chrome, and in the UI test at that size in Chromium, WebKit and Firefox. Not checked on a real phone.

- **Elements.** At phone width the periodic table had cells of 19 × 23 px with 9 px text. Below 521 px the elements that the database has are now a wrapped grid of buttons of 46 × 42 px, in the order of the table with H and e⁻ first (34 buttons for the KTH database). The periodic table itself is not shown at that width.
- **Explanations on tap.** Texts that carry an explanation as a tooltip (the reaction of a species, the pKa mark, a reference, a table header) show it in a bubble when tapped. Buttons, lists, fields, links and the labels of fields keep their own action and show no bubble, so the explanations of field labels remain out of reach on a touch screen.
- **Full screen.** A "Full screen" button above the diagram (small or touch screens) shows the diagram alone, without the menus, tabs and status bar; turning the phone gives a wider diagram. "Close full screen" and the Escape key leave it.
- **No zoom on focus.** With a touch screen the fields have 16 px text, since iOS Safari zooms the page when a field with smaller text gets the focus.
- The hint under the diagram says "Touch the diagram…" on a touch screen.

**Not done in this pass:** a bottom bar in place of the menus and tabs; sheets in place of the long settings column and the style dialog; the system share sheet for exports; installation to the home screen with offline use; a phone layout of advanced mode.

Open question: is the grid of elements the right start for students on a phone, or should a search field for components ("iron", "sulfate") come first?

## Visit counter for the hosted app (2026-11-27)

The app window can report a page view to GoatCounter when it starts. It is switched off until the site code is written into `COUNTER` in `webpoc/web/app.js`, and it never counts on addresses of the own computer, so local use and the tests are not counted. One view is counted per start of the app, not per tab. The script (`gc.zgo.at/count.js`, read on 2026-11-27) reports the path of the page, the referring page, the page title and the screen width, and not the part of the address after "#", where a link to a diagram carries its data file. When the counter is on, the About box says so; the README, the development document and the help page on files mention it.

## A data file of the user's own (2026-11-27)

Checked with hand-made files opened through the file dialog and by dropping them on the window, then plotted: a system written by hand without a diagram (LF and CRLF line ends, tabs between the columns), the endings `.DAT` and `.txt` and no ending, UTF-8 with and without a byte order mark, UTF-16, a file in the Windows encoding (windows-1252), a file made by the desktop DataBase, and three files that are no data files (free text, an empty file, a file that ends after the components). The valid files all opened and gave a diagram. Four things were wrong and are corrected.

1. A file in the Windows encoding was read as UTF-8, so that FeSO4·7H2O(cr) became "FeSO4�7H2O(cr)" in the reactions table and in the data file saved from it. Two of the bundled examples (06 and 11) had the same fault. Text files of the user are now read by `EqText` (`textfile.js`): as UTF-8 when the bytes are valid UTF-8, otherwise as windows-1252, and as UTF-16 when the file starts with its mark.
2. A file that could not be read left an empty tab named after it, with the reason hidden under "Program messages". The tab is now closed and the reason shown in a dialog and in the status bar, for example: "notes.dat" is not a data file the program can read: could not read an integer from input string: "this" when reading: Nbr of components (Na) in line: "this is not a data file".
3. A data file with the ending `.txt` dropped on the window was taken for a text database ("Add system.txt to them, or use it instead?"). The first line now decides: four whole numbers make it a data file. Opened through the dialog, such a file was named `system.txt.dat`; it is now `system.dat`.
4. On the diagram page on its own (`spana.html`, not in the app window), "Open .dat…" and "My files…" did nothing as long as no file was open, because the guard that ignores changes of the form fields before a file is read also stopped the event of the file field. The row that opens a file is now let through.

Not changed: a file from the computer with the name of a file already stored in the browser is plotted but not saved automatically, so that the stored file is not overwritten without a question ("File > Save data file" asks for the name). The data file downloaded from the app is written in UTF-8, as the desktop programs read and write it (`ReadDataLib` and `WriteChemSyst` name UTF8), so a name read from a windows-1252 file comes back to the desktop Spana intact.

## Databases in the CHESS format (2026-11-28)

Eight databases in the format of CHESS (`chess.tdb`, `eq36.tdb`, `minteq.tdb`, `nea.tdb`, `nea2.tdb`, `phreeqc.tdb`, `tdbvit0.tdb`, `wateq4f.tdb`; not in the repository) were the test material. The app could not read them. `chess-tdb.js` now converts such a file when it is loaded (Database > Load database files, the Load buttons, a file dropped on the window, and the list of the Database tools) to a text database and element file named after it (`minteq-chess.txt`, `minteq-chess.elt`), which are stored and used as the user's other files.

| File | Components | Aqueous species | Gases | Solids | Left out |
|---|---|---|---|---|---|
| `chess.tdb` | 84 | 1169 | 90 | 1114 | 75 surface sites, 3 colloids, 3 species of organic matter, 13 reactions |
| `eq36.tdb` | 81 | 1671 | 92 | 1116 | 24 reactions |
| `minteq.tdb` | 73 | 978 | 13 | 514 | 42 surface sites, 2 colloids, 3 reactions |
| `nea.tdb` | 35 | 149 | 70 | 197 | 27 reactions |
| `nea2.tdb` | 37 | 237 | 104 | 289 | 4 reactions |
| `phreeqc.tdb` | 25 | 161 | 8 | 57 | 47 surface sites, 3 reactions |
| `tdbvit0.tdb` | 46 | 655 | 10 | 636 | 12 reactions |
| `wateq4f.tdb` | 35 | 323 | 8 | 309 | 61 surface sites, 3 reactions |

The reactions left out have no log K at 25 °C, are defined twice in the file, or use a reactant that the file does not define.

Checks. Each converted database was searched in the engine with all its components at once: every reaction was read and passed the checks of the search (charge balance, components in the element file). Against the Wateq4F database of eq-diagr, 107 aqueous reactions have the same name and the same reactants; 103 agree within 0.01 in log K and 4 within 0.1, which also covers the redox reactions rewritten from O2(aq) to e- (Fe 3+: -13.03, eq-diagr -13.02). Against MintEQ-v4 about half of the 118 comparable reactions differ by more than 0.1; the CHESS file is a conversion of an older MINTEQ, which was not verified further. At 60 and 100 °C the searches give the values of the tables of `minteq.tdb` within 0.005 (OH-, H3SiO4-, calcite, CO2(g)).

Temperature. Log K at several temperatures is written as the analytic expression of eq-diagr, through the value at 25 °C, with the fewest terms (1/T; then log T; then T; then 1/T²) that reproduce the table within 0.005, valid up to the last temperature of the table. For five of the eight files all tables are reproduced within 0.03. The largest differences are 0.22 (nesquehonite in `chess.tdb`), 0.23 (2-octanone in `eq36.tdb`) and 2.9 for SnF4 in `tdbvit0.tdb`, whose table has 1.0401 at 25 °C between 11.50 at 0 °C and 11.97 at 60 °C, probably a misprint in the file; the conversion keeps the value of the file.

Found on the way: a text database with a reactant that is in no element file (water, in the first trial) ended the search with "Cannot read properties of null". The fault is in the upstream `DBSearch` and is corrected at build time (`build-web.sh`); the search now names the component and asks whether to go on.

Open: the minerals keep the names of the CHESS files with "(s)" added, so they do not replace the solids of another database loaded together with them, which have chemical formulas as names. A reaction with log K at 25 °C only stops a search at another temperature, as for every database ("Temperature-pressure data are missing for…"); with a converted database this happens often, since many of their reactions have no table. A JCHESS input script (`.chs`) is not read.

## Manual input of a chemical system (2026-11-28)

The question was whether a user can enter constants of their own, such as stepwise K values, and get a proper data file. Before this, a reaction could be added to a text database in the Database tools (advanced mode, one reaction at a time, accumulated log K only), and a log K could be changed in a diagram tab; a data file could not be built from constants without a text editor.

`File > New chemical system (manual input)…` (and a link under the periodic table of the Chemical system tab) now opens a tab "Manual input" (first called "By hand"; renamed the same day, since "manual input" is the usual term and "Manual" alone would be read as the user manual) with three kinds of entries: an acid or base (the base and the pKa or pKb values), a metal ion with a ligand (stepwise log K or cumulative log β), and a solid or other reaction (product, reactants with coefficients, log K of formation or log Ksp). `byhand.js` converts them while they are typed, and the table beside the entries shows each species as it is written to the file, with the accumulated log K and the step that was entered. "Create a diagram" has the engine read the file, saves it in the browser and opens a diagram tab. In advanced mode "Use as a database…" hands the same reactions to the Chemical system tab as a text database with its element file.

Conversions: the acid with *n* protons gets the sum of the *n* largest pKa values (pKa = pKw − pKb for pKb values); stepwise constants are added up; log Ksp changes sign; each OH⁻ among the reactants becomes H2O − H⁺ with pKw subtracted, so that hydroxide complexes and hydroxide solids can be entered as the tables give them; H2O is left out. With the water option (on by default) H⁺ is a component and OH⁻ is added with pKw.

Checks: the engine tests (group ByHand, 5) compare the data file of a mixed case with a reference file, read it with the engine, and search the text database made from it (13 species, the same log K). The UI test enters phosphoric acid with decimal commas, the ammine complexes of copper and Cu(OH)2(s) from log Ksp, makes and corrects a wrong value, changes a name, reloads the view, creates the diagram, reads the pKa values back in the stepwise view of the diagram tab (2.15, 7.2, 12.35) and plots. 37 of 37 steps pass in Chromium, WebKit and Firefox.

Limits. The names of acids and complexes are made by simple rules (`H2PO4-`, `CH3COOH`, `NH4+`, `Cu(NH3)4 2+`), which give `H2EDTA 2-` and `HC2O4-`, but `H2NH2CH2COO+` for the glycinium ion; a name can be changed in the table. pKa values are sorted, so an acid whose steps are not in the usual order cannot be entered as an acid entry (the general reaction can). Every reactant became a component at first, and the form refused a species that was a reactant in one entry and a product in another (changed the same day, see the next section). All components are soluble: a solid as a component, as in example 8, needs the exchange of a component for a reaction product in the diagram tab. The constants are taken as they are; nothing checks that they refer to the same ionic strength and temperature, which the help page states.

## Manual input: redox and products as reactants (2026-11-28)

Two questions on the form. The number of ligands or protons has no limit: one species is made for each value, and 40 of each (81 species) were read by the engine. Redox worked only with `e-` written as a reactant of a single reaction, with log K, and with every species written from the same oxidation state, since Fe 2+ could not be the product of one entry and a reactant of the next.

Both limits are removed. (1) The reaction entry (now "Solid, redox or other reaction") has a third kind of constant, "E° (V), reduction": log K = n E° F/(RT ln 10), where n is the coefficient of `e-` among the reactants (n E°/0.05916 V at 25 °C; the temperature of the form is used). E° without electrons among the reactants is an error. (2) A species formed in one entry may be a reactant in another: `resolve` in `byhand.js` puts its reaction in its place and adds the constants, also over several steps, so that the components are the reactants formed in no entry. Fe(OH)2(s) entered with log Ksp −15.1 from Fe 2+ and OH⁻ is written as Fe 3+ + e⁻ + 2 H2O ⇌ Fe(OH)2(s) + 2 H⁺ with log K 13.0326 + 15.1 − 28 = 0.1326, and H2CO3 as the acid of the base HCO3⁻ becomes 2 H⁺ + CO3 2⁻ with 16.68. Two species formed from each other, and a species among its own reactants, are errors in the entry. The charge check now reads the reaction as it was entered, so that a warning names the entry at fault and is not repeated for the species that depend on it.

The form has a second example ("an example with redox": Fe 3+/Fe 2+ from E° = 0.771 V, two hydroxide complexes of Fe(III), Fe(OH)3(s) and Fe(OH)2(s)); its values are typical textbook numbers that were not checked against a source, as the status line says. The list of known names offered for a reactant now holds the products and `e-` too.

Checks: two new engine tests (ByHand 7 of 7, 207 in all): the iron case with its coefficients and constants, the carbonate chain, MnO4⁻/Mn 2+ (5 × 1.51 V gives 127.6214), the oxidation written with −e⁻ (−13.0326), the new errors; the redox file read by the engine and its text database searched (7 species; DataBase writes three decimals). One new UI step (38 in all): the redox example, the E° error, a cycle, the data file created and the predominance diagram against Eh and pH with the labels Fe 2+, Fe(OH)3(s) and Fe(OH)2(s).

Limits that remain: the reaction has one product with the coefficient 1, so a half-reaction that gives two of the product is divided by two (the help page gives Cr2O7 2⁻/Cr 3+); E° is the standard potential at the temperature of the form, with no correction for temperature; a step of a series cannot be skipped in the acid and complex entries (single reactions can be entered).

## Tests of the manual input (2026-11-28)

The question was whether the manual input has proper tests. It had seven engine tests and two UI steps, which covered the conversions of one mixed case, the redox case and a few messages. Not covered: the rules for the names, the number formats, the options (water, pKw, temperature, own names), most messages, the element file, and in the browser the pKb choice, the download, the question on an existing file, "Use as a database", "Start again" and the page opened on its own. Nothing compared a file of the form with the chemistry it stands for.

Added: `webpoc/tests/byhand/tests.js` (14 tests, run by `test-engine.js`; ByHand 21 of 21, 221 in all) and one UI step (39 in all, 39 of 39 in Chromium, WebKit and Firefox). Six of the engine tests run SED on a data file made by the form and read the table: at pH = pKa the acid and its base are equal (three steps of phosphoric acid, and ammonia from pKb); the complexes n−1 and n of Cu 2+ with NH3 are equal at log [NH3] = −log Kn; Cu(OH)2(s) from log Ksp gives log [Cu 2+] = −5.66 at pH 7; Fe 3+ and Fe 2+ are equal at pe·0.05916 V = 0.771 V; Cu 2+/Cu(s) (two electrons) and MnO4⁻/Mn 2+ at pH 1 (five electrons, eight protons) follow the Nernst equation with the textbook constant; Fe(OH)2(s) entered from Fe 2+ keeps its solubility product at pe 0. The table of SED has pe on the axis also when the diagram shows Eh, so Eh is calculated in the test.

To see that the tests can fail, twenty faults were put into `byhand.js` one at a time (a missing change of sign for log Ksp, pKb not converted, pKa values not sorted, the coefficient dropped when a product is put in as a reactant, a wrong Nernst factor, the number of electrons ignored, a decimal comma read as a separator, and others). Nineteen were caught at first; the number of electrons was not, since the new file had no case with more than one electron, which the Cu(s) and MnO4⁻ cases now give. All twenty are caught. The script that does this changes the source file in place and is not kept in the repository.

Two things found on the way. A UI step that opens a second page resets the stored mode to normal, through the init script of the test, and the steps after it that need advanced mode then fail: the new step sets advanced mode again at its end. And with `--screenshots` the UI test fails five steps in Firefox, also on the commit before these changes; the cause is not known, and the normal run and `npm run screenshots` (Chromium) are not affected.

Still without a test: the layout of the form at phone width (checked by hand: no horizontal overflow at 390 px), and the automatic file name for unusual component names.

## Documentation against the code (2026-11-28)

All documents were read against the code: `README.md`, `APP_OVERVIEW.md`, `docs/DEVELOPMENT.md`, the small READMEs, and the 38 help pages of `webpoc/help-web/`. The generated help (`webpoc/web/help.html`, `help/`) was the same as its sources, and no link or anchor of the 38 pages was dead.

`APP_OVERVIEW.md` had drifted most. It still said that the app was not deployed and that nothing is sent anywhere, although the app is on GitHub Pages with a visit counter since 2026-11-27; it described the question on loading database files as an inconsistency that has since been removed, and the saved defaults as missing. The tables of §5 lacked the session files, the diagram name, the table switch, "Save as defaults", "Delete the unticked reactions…" and the fields of the manual input form, and the diagram style was described with 9 of its 15 selects. Counts were old (lines of the page modules, help pages, files of the help, screenshots). The verbatim appendix differed from all five files it quotes; it is now written by `webpoc/make_overview_appendix.py`, which finds the parts by landmarks and has a `--check` option.

`docs/DEVELOPMENT.md` had the UI test at 32 steps (39), four other bundled databases (five), and older sizes of the code and the help. `README.md` did not mention the manual input, the CHESS format, the details of a reaction, the search in the help and the session files. A link that chooses the bundled database (`app.html?db=release`) was documented nowhere; it was tried in a browser and is now in the README and in the help page on databases.

In the help, 23 of the 38 pages were changed. The corrections that matter to a student: the acetic acid titration of the tutorial needs the eq-diagr database, which the page did not say (the KTH database has no acetate); the two versions of examples 05 and 06 were described wrongly; the solids named in the proton affinity tutorial are those of the eq-diagr database; and "File > Download data file (.dat)" was described as working in normal mode on the Chemical system tab, where it is greyed out because its button belongs to advanced mode. The rest are labels that have changed ("Open data or plot file…", "Edit as text…", "Show, add or edit references"), options of advanced mode missing from the table of what that mode adds, the manual input missing from three lists, Soltherm missing from the supplied databases, and two broken tags inherited from the desktop pages.

Not changed: the 93 upstream pages. A scan found passages in them that fit only the desktop programs: `SIT-coefficients.dta` in the installation folder (`SP_Act_Coeff_SIT.htm`), units and notation through command-line arguments or Spana's ini file (`SP_Concentrations.htm`), 100 steps for Predom where the web version uses 50 (`SP_PREDOM_How.htm`), plot files shown and printed with Spana (`SP_Plot-Files.htm`), EC as a console program (`SP_EC.htm`), the examples "in subdirectory .\EXAMPLES" (four pages on file formats), the example files EX5.DAT and EX7.DAT (`SP_Species_Zero_Conc.htm`, `SP_Strange_Results.htm`), DatabaseMaintenance (`SP_Failures.htm`), and the file encoding of Java (`1_File_Encoding.htm`). Whether to write web versions of these pages is open.

Settled on 2026-11-29: "File > Download data file (.dat)" works in normal mode on the Chemical system tab as soon as there is a search result (the command no longer depends on the button, which is shown in advanced mode only). On the same day: ticking Live opens the Chemical system section of the diagram tab, where the sliders of the log K values are; unticking it closes the section again, unless it was open before Live was ticked. Live is no longer remembered by the browser: every diagram tab starts with it unticked, and ticking it holds for that tab only.

## The diagram toolbar and the panels (2026-11-29)

Changed on request: (1) the borders between the panels can be dragged, namely the file list of the app window and the two columns of every tab, with the widths remembered per kind of tab; the tables of components and reactions of the diagram tab can be dragged higher or lower at their corner; horizontal scrolling is as before. (2) "Edit .dat…" is no longer above the diagram; the button of the Chemical system section is named "Edit .dat file…", and File > Edit the data file as text… opens the same editor. (3) "Keep" is the toggle "Hold": it is coloured while on, each "Plot the diagram" then holds the diagram that was shown (a seventh replaces the oldest), live runs hold nothing by themselves ("Hold this one too" adds the diagram shown), and a second click lets the held diagrams go. (4) The seven export buttons and "Copy" are one "Export" button with a menu (figure: copy, SVG, PNG, PDF, PostScript, plot file; data: table of results, data file). (5) The diagram can be zoomed on the screen (− 100 % +, Ctrl/⌘ with the wheel at the pointer, drag, double click), with constant line widths and label sizes and a finer readout; exports and prints show the whole diagram.

Not done, and open: a pinch with two fingers on a touch screen does not zoom (the buttons do); the dragged height of a table is not remembered; the border of the help tab and the corner of the tables were tried with a script in the three browsers (the help tab in Chromium only) and are not steps of the UI test.

## Widths of the fields (2026-11-29)

Changed on request: fields and lists were as wide as their panel, which is excessive in a wide panel (a temperature of "25" in a field of 300 px). Now a number field is at most 10 em wide, a text field at most 24 em, and a list is as wide as its longest choice with a least width of 12 em, so that short lists in a column are equally wide; in a narrow place they are as wide as the place, as before (`theme.css`). In the diagram tab the table of concentrations stops at 36 em, the table of components is as wide as its contents, and the columns of fields of the Options stay together (`spana.html`); the same for the Options of the Chemical system tab (`database.html`). Checked with pictures of every tab (Chemical system, diagram with all sections open, diagram style, manual input, database tools) at the usual and at wide panel widths.

## Widgets that moved (2026-11-29)

Reported: in live mode the fields and sliders of the table of reactions moved a little when a constant was changed. Measured with a script that records the place of every widget of the diagram tab before and after an action, in Chromium, WebKit and Firefox. Found and removed: (1) the button back to the value of the file (↺) appeared in the row of the changed constant only, which made the column 19 px narrower and moved all fields 4 px; it now has its room in every row. (2) The badge "Settings changed – Plot the diagram" made the toolbar wrap in a window narrower than about 1100 px, which moved the buttons and pushed the diagram 35 px down until the diagram was plotted; it now lies in the free room of the toolbar, with its text cut short when there is little room. (3) An unticked reaction left its row and was listed at the end of the table, as in the data file; it now stays in its row, struck through, with the height of the other rows.

After this, changing a log K, a pKa, a concentration or the ionic strength by slider or by typing, unticking and ticking a reaction, zooming and opening the Export menu move no other widget. What still changes the layout, on purpose: switching between accumulated and stepwise constants (the mark pKa or log K takes room before the field), ticking Live (the sliders), and Hold (the legend makes the diagram higher, and the names of the held diagrams under it change width while a slider moves).

## An outside review of the code (2026-11-29)

A second AI agent read the repository at commit 78d052f and reported five points. Each was checked against the code before anything was changed.

1. The workflow ran only the engine tests. Confirmed. The example test could not run on GitHub as it was, since it needs Java and the desktop jars, which are not in the repository; the reference plots of the 17 examples are now kept in `webpoc/tests/examples-ref/` (228 kB), and the test uses the jars where they are and the kept plots elsewhere. The workflow runs it in the job `test`. The UI test in Chromium is a job of its own, `ui`, which for now neither holds back the publishing nor fails the run: it could not be tried on Linux here (no Docker daemon), and the test was written on macOS.
2. `engine-client.js` did not look at the answer of a file write before it ran a program. Confirmed: after a failed write, `run()` went on to remove the old results and run the program, and `datRead`, `datDefaults`, `datSet`, `datMove` and `datMerge` did the same. In the app this could happen when Stop was clicked while the input file was written: the run then went on in the new worker without its file, and ended as "The diagram was not made" in place of "Stopped". All of them now return the failure and start nothing; a result that cannot be removed also stops the run.
3. One engine worker per tab. Measured in Chromium (resident memory of the renderer processes, macOS): 320 MB for the app with the Chemical system tab, and 378, 449, 522 and 714 MB with 1, 3, 5 and 10 diagram tabs, about 40 MB for each tab. A new tab is ready after about 0.2 s and has its diagram after about 0.3 s, whatever the number of tabs. Closing the tabs ends their workers and removes their frames; ten tabs opened again need the same memory as the first ten (724 MB), so nothing accumulates. No change: a shared worker would save memory that is not short, at the price of one tab waiting for another.
4. Handling of a worker that fails. Partly confirmed: the waiting operations were answered, but the worker was left as it was, and a worker whose script does not load left every later operation waiting for ever. Now a failed worker is replaced, with the persistent files, and one that fails before it has answered anything is given up, so that every later operation is answered at once with the reason. A time limit for operations was not added: a large Predom diagram may take minutes, and Stop is there for the user.
5. `DatModel.set` wrote values it had not checked. Confirmed with the engine: `diagram.plotType=42` or `concs[0].cLow=Infinity` gave a data file without its diagram, `diagram.yLow=NaN` a file with NaN in it, and `diagram.compX=99` a JavaScript TypeError as the error text. Now plot type, component numbers and the kind of concentration are checked against their ranges, and every number must be finite; the refusal names the assignment and nothing is written. The values 0 for the kind of concentration and -1 for the plot type stay allowed, as "not given": the example test uses them to remove the diagram of a file, which the first version of the check refused and that test caught.

Tests added: 8 of the client with a stand-in for the worker (`webpoc/tests/client/tests.js`; five of them fail on the old client) and 2 of `datSet`, so the engine tests are 231.

## Sharing with a class (2026-11-29)

The README has a section "Sharing with a class", and the help page on files in the browser a part "Links for a class": the app with a given database (`?db=`), a chemical system with its diagram (File > Copy a link to this diagram), and both in one link (`app.html?db=release#dat=...`). The three forms were tried in Chromium with an empty profile; the links of the 17 examples are 232 to 1369 characters beyond the address.

Found while writing it: a link held the data file only, so a teacher who shared a diagram made at I = 0.1 handed out a diagram at I = 0. Changed on request the same day: a copied link also holds the options of the calculation that are in effect and differ from those of the programs (`&o=`), and the name of the database when it is one that comes with the program (`?db=` before the `#`). Where the link is opened, all these options are set, those not in the link to the values of the programs, so that saved defaults of the receiver do not change the diagram; they are used also in normal mode, a line above the settings names them, and "Use my own options" puts the receiver's options back. The values of a link are taken only when they are a known option with a number, a choice of its list or a tick. A link of the earlier form, without `&o=`, opens as before.

Still not in a link, on purpose: the diagram style, which is one for all diagrams of a browser and would be changed for the receiver's other diagrams; the tick steps; held diagrams; normal or advanced mode; live mode; database files of the user's own.

## Reporting problems, and version 0.1 (2026-11-29)

Help > Report a problem… opens the issue form of the repository on GitHub in a new tab, after a question that says what is needed (a GitHub account) and what is sent (the version of the app and the name of the browser, as parameters of the address; no files). The form (`.github/ISSUE_TEMPLATE/problem.yml`) asks for what happened, the steps, a link to the diagram, the kind of problem, the version and the browser. The About box shows the version, `VERSION` in `app.js`, which is to be raised with each release, and a link to the repository. Both come from the constant `REPO` in `app.js`; a copy of the app hosted elsewhere sets its own or leaves it empty, and the menu item is then greyed.

## A fixed ionic strength had no effect (2026-11-29)

Reported by the user: changing the ionic strength did not change a logarithmic diagram of phosphate. Confirmed, and not a fault of the web version: the desktop release 0.4.0 gives the same, all activity coefficients 1 at a fixed ionic strength with the Davies and HKF models, in SED and Predom. The cause is in the cumulative update of 2025-11-10 (`bdb150d`): `HaltaFall.haltaInit` (lines 1336 to 1342) calls `Factor.factorStart`, which calculates the coefficients, and then sets them to zero, and `Factor.factor` (line 499) returns at once for a fixed ionic strength, so they are never calculated again.

Compared: SED built from the sources of 2018 (`cfaf14e`) and 2020 (`486d355`), the installed release 0.4.0, and the KTH packages 0.1.1 and 0.4.0 downloaded from GitHub, on H⁺ and PO₄³⁻ (0.01 M) at 25 °C. Crossings of H₃PO₄/H₂PO₄⁻ and H₂PO₄⁻/HPO₄²⁻: at I = 0 all versions pH 2.15 and 7.21; at I = 0.5 with HKF the versions of 2018, 2020 and KTH 0.1.1 give 1.98 and 6.63, with Davies 2.01 and 6.80; release 0.4.0 and KTH 0.4.0 (identical jars) give 2.15 and 7.21 whatever the ionic strength. With a calculated ionic strength all give 2.11 and 7.02.

Corrected in the web version on the user's decision (`patches/0003`: `Factor.factor` calculates the coefficients at every call), which makes it differ from the desktop 0.4.0 in this one case. With the correction: 1.93 and 6.63 (HKF), 1.96 and 6.80 (Davies); the first crossing is 0.05 lower than in 2018 because 0.4.0 gives neutral species log f = 0.1·I. With Davies at I = 0.5 the coefficients are −0.135, −0.539 and −1.213 for charges 1, 2 and 3, the values of the Davies equation. The two references with a fixed ionic strength were made again with jars built from the corrected source; two new tests compare with the Davies equation itself and fail on the engine of release 0.1. The SIT model at a fixed ionic strength was not looked at. To be reported to the author, with the fault of `DBSearch` (line 589: `msg.length()` on a message that is null).

## The SIT model (2026-11-29)

Asked by the user after the correction of the fixed ionic strength. Two findings.

A fixed ionic strength with the SIT model is refused by SED and Predom of 0.4.0, on purpose ("the effective ionic strength has to be calculated at each point. Use -i=-1"), so the fault of the Davies and HKF models cannot arise there. The KTH package 0.1.1 still allowed it. In the web version the run ended with "The diagram was not made"; the form now says before the run that the SIT model needs an ionic strength of -1.

With a calculated ionic strength the SIT model did nothing in the web version, and this was a fault of the web version and not of eq-diagr: the file `SIT-coefficients.dta`, which the desktop programs find in their installation folder, was not there, SED wrote "no SIT data file found. Activity coefficient calculations will not be performed" in its messages, and the diagram was that of I = 0 with a green status line. The test case with SIT (`CO3_fract_tola`) had passed all along, since its desktop reference was made without the file too. Now the file of the release 0.4.0 (25 kB) is bundled and written to the engine when the model is chosen; the reference of the case is made again with the file; and the status line turns red when an ionic strength was given but the program says that it calculated no activity coefficients. With the file the web engine gives the values of the desktop 0.4.0 on the phosphate case (log f: H⁺ −0.0618, H₂PO₄⁻ −0.0632, HPO₄²⁻ −0.2500, PO₄³⁻ −0.5611). Not covered by the UI test: the red status line itself, which needs a run without the file.

## Temperature (2026-11-29 and 30)

Reported by the user: the temperature of the Options did not change a phosphate diagram. That is as in eq-diagr: the temperature changes the activity coefficients and the Eh scale, and the log K of the data file are those of the database search. A note at the field now says so, and the help explains the change of the concentration unit of the label above 45 °C.

Built on request: a temperature correction of log K, off by default (Options, advanced mode: "Temperature correction: log K at this temperature"). The diagram is then made with the constants of the file changed to the temperature of the Options. The change of each log K is the difference of two searches of the eq-diagr database, at the temperature of the file and at the new one, which is the van't Hoff equation with a constant heat capacity where the database has one (`web/tempcorr.js`). It is added to the constant of the file, so files of the KTH database, which has no temperature data, and constants changed by the user are corrected too. Components that were exchanged for species (CO2(g) for CO3 2-) are traced back. While the correction is on, a marked line above the settings and a badge beside "Plot the diagram" say so; the line names the reactions left as they are, without temperature data or not in the database as that reaction, and lists the constants used. The data file, its table, the saved and the exported file are not changed. A link carries the option.

Found on the way, a third fault of eq-diagr 0.4.0 (after the fixed ionic strength and the null pointer of DBSearch): the database search at another temperature than 25 °C gives a wrong log K, by tens of units, for a reaction that it rewrites through a redox reaction when the reaction has an enthalpy but no heat capacity (`DBSearch.java`, the loop that adds the a[] terms). Corrected in the source (`patches/0004`) and to be reported with the others. Of 1257 reactions of the database with temperature data, 7 were found wrong before the correction (five U species, two iron formate species); a test now checks all of them against the van't Hoff equation.

Limits, stated in the help: a diagram with some constants corrected and others not is not consistent; the correction is an extrapolation from 25 °C; manual input has no enthalpies; the exported data file is the uncorrected one. Not done: an export of the data file at the new temperature; the red status line of a failed correction in the UI test.

Also on request: the sections of the diagram tab are in the order Diagram, Concentrations, Chemical system, Options. The screenshots in `review/` are from before these changes.

Changed on request (2026-11-30): the temperature field of the Options shows the temperature of the data file, or 25 °C when the file has none, in place of an empty field with a placeholder. A value moved to 0 with the slider of live mode had looked like a default. The argument "-t" is given to the programs only when the field differs from the temperature of the file, or the file has none, so the diagrams are as before; a link does not carry a temperature that is that of the file.

## A component taken for water, and the default mode (2026-11-30)

Reported by a teacher who tried a lab exercise (barium oxalate, total oxalic acid 0 to 50 mM on the X-axis, [H+]TOT = 0, log {Ba(ox)(s)} = 0): after ox 2- was exchanged for H2ox, the diagram tab refused the total concentration with "H2ox: give the log activity of water, not a total concentration". A fault of the web version and not of eq-diagr: `spana.js` tested for water with `/^H2O/i`, the start of the name without regard to case, so H2ox (oxalic acid) and also H2O2 (a component of the eq-diagr database) passed as water. The same test chose the default concentration of a new type (log activity 0) and counted the components that allow a predominance diagram. All four places now use `isWater`, the rule of the programs (`Util.isWater`: the name is `H2O`, or `H2O(l)` in any case). `database.js` and `tempcorr.js` already tested the whole name.

Tested by a new step of the UI test with the exercise as given: the system of the eq-diagr database, both exchanges, and the three diagrams asked for (logarithmic, fractions, log solubilities). The step fails with the old code. `ui-test.js` has a new option `--only=text` to run chosen steps.

On request: advanced mode is the default. Until version 0.2.0 the app wrote the mode to `eqdiagr.advanced` at every start, so that key says "normal" for everyone who has opened the app, whether they chose it or not. The mode is therefore kept under a new key, `eqdiagr.mode`, written only when the user chooses a mode; the old key is not read and is removed. The consequence is that every browser starts in advanced mode once, also one where normal mode had been chosen on purpose. A link does not hold the mode, so students who open a link from a teacher get advanced mode too unless they have chosen normal mode before. Not looked at: whether the default should stay normal on a phone, where advanced mode is laid out for a larger screen.

Also reported by the user (2026-11-30): with Hold on, the names of species lost their sub- and superscripts. The labels of the curves were not affected; the fault was in the texts that name a diagram by what differs ("PO4 3- total 0.01", "log K H2PO4- = 19.5", "without Fe(OH)3(s)"), which the legend under the drawing and the list of held diagrams above it wrote as plain text. The names in these texts are now marked (`NM` in `spana.js`, the characters U+0001 and U+0002 around a name), and `diagram.js` writes the marked parts as chemical formulas with `ChemText.format`, as the labels of the curves: in the SVG (and so in the PNG and in print), in the PDF, and as `<sub>`/`<sup>` in the list. The table of results and the prompt for a name of one's own get the text without the marks. A name that the user gives a held diagram is written as typed. Tested in the Hold step of the UI test (the charge of Cu 2+ is a raised part in the legend, the list and the PDF).

## Reading, zooming and moving the diagram; the mode in the View menu (2026-11-30)

Reported by the user: over a zoomed diagram the pointer was a hand, which covered the point being read. Reading and moving are now kept apart. Over the diagram the pointer is a cross at every magnification. A button **Pan** beside the zoom buttons (off at the start, coloured while on, unavailable at 100 %) turns the pointer into a hand, and only then does a plain drag move the zoomed diagram; Shift with a drag and the middle button move it too. Without Pan, a drag marks a rectangle and the part inside it fills the diagram when the button is let go, at 100 % as well; a rectangle of less than 8 pixels a side does nothing. A finger on a touch screen moves the zoomed diagram as before. The labels of the drawing can no longer be selected as text with the mouse. Not built: a rectangle zoom or a Pan choice for touch screens.

On request: the choice of mode is in the View menu, as two items under "Mode" with a check mark on the one in use, and the two buttons at the top right of the window are gone. The status line still names the mode.

The menus were looked at on the same occasion; nothing else was moved. Noted for a later decision: "Pages for testing the programs" is under Help, the zoom and Pan have no menu items, and "Open an example…" is in both File and Help.

## Progress of a calculation, and a file without a temperature (2026-11-30)

On request: a calculation that takes a while shows its progress. SedCalc and PredomCalc already take a listener for the number of each point (SED) or of each step along the X-axis (Predom), which the desktop windows use for their "now calculating loop" line. The adapters (`webpoc/adapters/SedWeb.java`, `PredomWeb.java`) give them one that calls `WebEngine.progress`; eq-diagr itself is not changed. The worker passes the numbers on as `{id, progress: {done, total}}`, at most one message in 80 ms, the client hands them to `opts.onProgress` of `run`, and the diagram tab shows a box over the diagram (part done in per cent, the point or column, a bar and a Stop button) once the calculation has lasted 500 ms. A diagram made faster shows nothing, so live mode does not flicker. SED is rarely that slow (300 steps at most); the case in practice is a predominance diagram with several hundred steps (1001 x 1001 calculations at 1000 steps, about 3 s here). The plot files are unchanged (engine tests against the desktop references). Not covered: the database search and the two searches of the temperature correction show no progress.

Found while looking at the screenshot of the progress box, a fault of version 0.2.0: for a data file without a temperature on its first line (a file written by hand, or the test files of eq-diagr), the model has `temperature: null`, and `isFinite(null)` is true in JavaScript. The Temperature field therefore showed 0 and not 25, and the temperature correction took the file to be at 0 °C, so its change of log K was counted from the wrong temperature. Files made by the database search have a temperature and were not affected. Corrected with `hasTemp` in `spana.js` and the same test in `tempcorr.js`; the summary of the chemical system now says "no temperature in the file (25 °C is used)". The explanation given to the user on 2026-11-30 for a field showing 0 (the slider at its left end) may have been wrong for such a file.

## A predominance diagram on several processor cores (2026-11-30)

On request, after the question whether the calculations could be made faster. The times of the desktop programs and of the web engine were measured first: SED needs milliseconds for its largest diagram, and Predom is the one slow case, since it makes (steps + 1)² equilibrium calculations. With 1000 steps the Fe Eh-pH test input took 4.8 s on the desktop, 2.5 s in Chromium, 2.1 s in WebKit and 4.3 s in Firefox, and the Au diagram at 250 °C of the examples 24 s, 11 s, 7.6 s and 13.6 s.

`PredomCalc` starts every column of the diagram with `cont = false`, so the columns do not depend on each other. A change to eq-diagr (`patches/0005`, branch `calc-split`) lets an instance of `PredomCalc` calculate a part of the columns and hand over the result of each point, and lets another instance make the area limits, the messages and the plot file from such results. Without the new fields set the class does what it did; the HaltaFall part of a point has moved to a method of its own. In the browser `EqDiagrEngine.runShared` starts one engine for each processor core, at most eight, hands blocks of columns to them and lets the engine of the page put the results together. The diagram page uses it for predominance diagrams with 300 steps or more, without the debugging output. The progress box then tells the columns done and the number of engines, the status line names the engines, and Stop ends all of them.

The plot file and the program messages are the same as with one engine, which the tests check (engine tests: the six Predom cases with three engines against the reference files; UI test: the same drawing and messages with one engine and with those of the computer, and a stop). With eight engines and 1000 steps the first Fe diagram takes 0.67 s in Chromium, 0.93 s in WebKit and 1.1 s in Firefox, and the Au diagram 1.8 s, 1.7 s and 2.5 s; a later diagram is faster still, since the engines are kept for two minutes.

Seen on the way, and not changed: the Fe Eh-pH test input with the SIT model and a calculated ionic strength takes about 0.25 s for each point in the Node test harness, where the Davies and HKF models take well under a millisecond. The messages show why: the activity coefficients do not converge at most points of this diagram ("Activity factors did not converge"), and Predom then tries each such point again with smaller tolerances. This belongs to that input and not to the model in general, and several engines shorten it as any other diagram. In one timing run WebKit under Playwright closed its page during a diagram shared among engines; the same sequence ran twice afterwards without it, as did fourteen rounds of starting and ending eight engines.

## The names of the databases, and the curves shown in a diagram (2026-11-30)

On request: the paragraph on the databases under the list of the Chemical system tab is gone, and what it said is in the help page on databases and in the README. The name of each database that comes with the program now tells the temperature of its log K values and how far its temperature data reach, in the list, in the Database menu and in the line under the list. The texts come from a count of the database files: of the 4446 reactions of the eq-diagr database 1471 have an enthalpy (100 °C) and 459 also a heat capacity (300 °C); Wateq4F has an enthalpy for 394 of 619 reactions and MintEQ v4 for 859 of 1414; all 110 reactions of the sample and all 1066 of Soltherm have temperature data. "25 °C only" is not exact for two databases: two of the 902 reactions of the KTH database and six of the 3415 of Medusa-Hydra have an enthalpy.

A suggestion from a user of the course: to choose which species a diagram shows, since the H+ and OH- curves of a diagram of oxalate, or the HS- curve of the solubility diagram of NiS(s), are of no interest there. The Diagram section of a diagram of SED now has a list "Curves shown" under the axes, with a tick for each species (in a solubility diagram: each component; in a fraction diagram: the species of the chosen component), and "Show all" and "Show none". The curves and labels of the unticked species are left out of the plot file; the calculation and the table of results are those of all species, and the readout at the pointer names the species shown only. This is another thing than unticking a reaction in the chemical system, which changes the calculation. The choice holds for the file of the tab, is named in a held diagram ("without the curves of ..."), and goes with a link to the diagram; it is not written to the data file, whose format has no place for it.

In the engine the names go to SED as the argument `-hide` (tab-separated), which `adapters/SedWeb.java` takes off the command line: after the calculations it shortens `Plot.speciesInPlot` before `drawPlot`. For the names it needs the chemical system, which was private in `SedCalc`; `patches/0006` adds a package-private method for it and changes nothing else. Predom has no such choice (its areas are those of one main component), and the diagrams with a single curve (calculated pH or pe, H+ affinity) ignore the argument.

Not done: a diagram where every curve is unticked is drawn with its axes only, without a remark; and a curve cannot be left out by clicking on it in the diagram.

## A storage connection that the browser closed (2026-12-02)

Reported by a user on a Mac with Safari, and not reproduced on the author's Mac: after a search, "Create a diagram" answered "Could not save the file in this browser: Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing", and no diagram was opened. `store.js` opened one connection to IndexedDB for each page and kept it for as long as the page was open. Safari closes such connections on its own when it loses its storage process (a tab that was long in the background, a computer that slept), and every transaction on the old connection then fails with this message. Nothing opened a new one, so the page had no storage until it was reloaded; the list of data files of the window was empty for the same reason. Whether it happens depends on how long the page was open and on what Safari did meanwhile, which is why it does not show on another computer.

Corrected in `store.js`: a connection that the browser closes (`close`, `versionchange`) is forgotten, an operation that fails with a lost connection (InvalidStateError, UnknownError) is made once more on a new connection, an opening that failed is tried again the next time, and an aborted transaction now ends the operation with its error where it left the caller waiting. "Create a diagram" of the Chemical system tab and of the manual input no longer stops when the file cannot be saved at all: the diagram is opened from the text, and the status line says that the file was not saved.

The new step of the UI test closes every IndexedDB connection of the page before "Create a diagram", which gives the reported message, word for word, in Chromium and WebKit without the correction; and it makes the save fail to see the diagram opened unsaved. Not tested: the loss of the storage process itself in a real Safari, which the test stands in for by closing the connections. The README has a new section "Troubleshooting", and the help page on problems the same case.

## The app works without the storage of the browser (2026-12-02)

The same user tried version 0.3.1 and had "the same problem", in Safari but not in Chrome on the same Mac. The first correction assumed that a new connection to IndexedDB works once the old one is lost. Reports in the WebKit bug tracker say otherwise: after the loss of the connection, new `indexedDB.open()` calls can fail in the same way until the page is reloaded, or until Safari is quit and started again (bugs 197050, 273827 and 309386). With every connection dead, 0.3.1 opened the diagram from the text but showed a red line with the same words, listed no files, and could not reopen one. An opening that never answers, which Safari has also shown, left the Chemical system tab at "Loading the database" for good.

`store.js` no longer lets a caller fail. What cannot be written to IndexedDB is kept in the memory of the page, in one place for all tabs of the app window (the frames share the object of the top window), and is read from there; an opening without an answer is given up after 4 s and not tried again by any tab for a minute; when an operation succeeds again, the files in the memory are written to the storage. `Store.temporary()` gives the reason while files are in the memory, and the app says so under the list of files, in the status line after "Create a diagram", and in the status line of the diagram tab.

Tested with three stand-ins for a storage that does not work, in Chromium and WebKit: every new connection closed at once, an opening that never answers, and an opening that is refused. In all three the search result is opened and plotted and the file is listed. The UI step also lets the storage come back and finds the files in IndexedDB. Not known: what the user's Safari does. If the line under the list of files appears there, its tooltip has the answer of the browser; if it does not appear and the app works, the first correction was enough and the user had not reloaded the page.

## The eq-diagr database is the default (2026-12-02)

On request. Without a choice in the browser and without `?db=` in the link, the app starts with the database of the eq-diagr release (169 components, with the organic ligands, the literature references and the temperature data) and no longer with the KTH course database (58 components, 25 °C only). The eq-diagr database is first in the list of the Chemical system tab and in the Database menu. A browser in which a database was chosen keeps that choice, so those who used the app before see no change unless they had never chosen one. A class that should start with the KTH database gets the link with `?db=kth`.

Two things follow. The first start takes longer: the element file of the KTH database is text and is read by the page at once, while `Reactions.elb` is binary and is read by the engine, so the periodic table waits for the engine (3.9 MB) to load. And the lists of species are longer: iron(II) with H+ gives more hydrolysis products and solids than in the KTH database.

The UI test checks the start with the eq-diagr database in its first step and then chooses the KTH database, for which most of the later steps were written.

## 300 steps for SED without a number (2026-12-02)

A suggestion from the teacher of the course, with a case: H+ and oxalate from the eq-diagr database, ox 2- exchanged for H2ox, a logarithmic diagram against the total concentration of H2ox from 0 to 50 mM. With the 50 steps of the programs the curves begin at 1 mM, 1.9 % of the X-axis from the Y-axis, since the point at 0 has no oxalate and the curves fall to minus infinity there; with 300 steps they begin at 0.3 % and the gap is not seen. Measured in the page: 1.9, 0.97, 0.5 and 0.3 % with 50, 100, 200 and 300 steps; at 200 the gap can still be made out.

The diagram tab now gives SED `-n=300`, the most SED takes, when the Steps field is empty, also in normal mode; a number in the field is used as before, and Predom keeps 50, since its time grows with the square of the steps. The cost, measured with four examples in WebKit and Firefox: 80 to 180 ms for the first tutorial diagram, 146 to 469 ms for the logarithmic example, and for the slowest example ("Eh calculated", logarithmic) 0.33 to 1.2 s, or 0.56 to 2.9 s with a calculated ionic strength. The progress box shows from half a second. In live mode the slowest systems follow a slider less closely than before; 50 in the Steps field brings the old speed back.

This is a second place where a diagram of the web version differs from one made by the desktop programs with the same file and no options, here in smoothness only. The examples test compares the engine with the desktop programs at the same number of steps and is not affected.


## Help: why the redox options are for N, S and P (2026-12-02)

The question was why the options of the search have boxes for nitrogen, sulfur and phosphorus. The help had one sentence on them. "Searching the database" now has a section "Redox equilibria of nitrogen, sulfur and phosphorus": what the search adds when e- is a component, why this is often not wanted for these three elements (sulfate is not reduced without bacteria, nitrate not without bacteria or a catalyst, phosphate not at all in practice), and a table of what is left out of a search in the eq-diagr database.

The searches for the table showed that the old sentence was wrong on one point. It said that the option keeps N2(g) from forming in a nitrate solution. The option leaves out the other components of the element (NO2-, NH3) with their species, and nothing more: the eq-diagr database writes N2(g), dissolved N2, NO2 and N2O4 as formed from NO3- in one reaction, so they stay in the result with nitrogen unticked, as P(cr) stays with phosphate. The help says so, and that these species are unticked in the result of the search. For sulfate nothing of another oxidation state stays. Two more things are stated from the searches: with an element unticked, two of its components (SO4 2- and HS-) are found together without the warning about redox reactions; and in the KTH database the option for nitrogen changes nothing, since no reaction joins nitrate and ammonia there.

The statements on where the reduced forms are stable were checked against the log K values of the database at pH 7: N2 between pe -3.7 and 12 (1 mM nitrogen, 1 bar N2) where water is stable from -7 to 13.8, sulfide below pe -3.7, phosphite below pe -11.7 and hence only where water is not stable. No diagram was calculated for them.

## A tab that did not load (2026-12-13)

Reported by the user with a screenshot: the window of the app with its menus and file list, and in the Chemical system tab the error page of GitHub ("We're having a really bad day"). GitHub Pages had answered the request for `database.html` with an error page of its own, and the frame of the tab showed it as it was. The site answered normally a little later, and a reload had been the only way out.

The window now tells a tab that did not load from one that did. A page that has come has connected itself to the window (`EqView`, `app-view.js`) when its frame reports `load`; a frame with anything else (the error page of the host, a browser's own error page) has not. `app-view.js` also reports a script or a style sheet of the page that the server did not send, so a page that is there but cannot work counts as not loaded. In place of the frame the tab shows "This tab did not load" with a button **Try again**, which loads the frame once more; the line under the button says what is known: the error number that the server gives for the page now, the file that did not come, that the server was not reached, or that nothing came in 20 s. The status line says the same in red. `tab.ready` now waits for the page itself, so a file opened into a tab that failed is handed over when Try again succeeds.

WebKit and Firefox report nothing for a frame whose server is not reached (Chromium reports `load` at once). After 4 s without a report the window asks the server for the page itself, and shows the message if it is not reached; in the first trial, without this, the message came after the 20 s.

Tested in a script outside the test steps, in Chromium, WebKit and Firefox: the page answered with 503 and an error page, with 500, and with 502 and no content; a script answered with 503; the connection cut; the first tab at the start; a file from the computer opened into a tab that fails. The new UI step covers the error page, a second failure, a script that does not come, and the file and diagram after Try again. Not tested: a real failure of GitHub Pages, which the tests stand in for; a failure of the window's own files (`app.html`, `app.js`), which leaves a window that does not start and is not handled; the engine file (`engine.js`, loaded by the worker after the page): with it answered by 503 the tab counts as loaded, and the Chemical system tab says "Could not load the files; see the messages" in Chromium and WebKit, which does not tell the cause and has no way to try again (in Firefox the test could not withhold the file from the worker).

## The proton condition (2026-12-13)

Asked for by the user for the course, in four messages: set up and use the proton condition, and derive a reduced one; for several acid-base pairs in the same system and for gases; with helplines for known additions (an alkalinity, added acid or base); and with a zero level that can be replaced. Built as a panel of the diagram tab, tried locally first and not published.

The condition is the mass balance of H+ in the basis of the zero-level species, so the same bookkeeping covers every case. `web/protcond.js` takes the coefficients of the data file, solves for the number of protons of each species relative to the zero level (a small matrix inverse, so a complex of two components can be a zero level), and adds up the two sides along the table of results of a logarithmic diagram with pH on the X-axis, which has the concentration of every species at every point. The engine is not changed for the feature. Each component has the species it was added as (its total concentration is that of the table of concentrations) and a zero level, which is the species added until another is chosen; another zero level gives a constant, worked out by the program. A component with a fixed activity is its own zero level, since the amount that dissolves is not known. Known additions are constants on a given side. In the diagram the two sides, a helpline for each constant and the pH are drawn through a new stage of `diagram.js` (`withExtras`), so they are in the SVG, PNG and PDF files; EPS and plot files are made by the programs and do not have them.

Two faults were found on the way.

1. The first version found the pH with the zero level at the species added. At an equivalence point this is a small difference of large terms, and the five digits of the table are too few: for 0.01 M NH3 with 0.01 M strong acid the two large terms differ by 2.4e-6. The pH is now found with the zero level at the species that predominate at the pH (found in a few turns), where only minor species are left. The comparison with EC first seemed to contradict this (5.62 against 5.69); the difference was EC's default tolerance of 1e-4 on the totals, and with `-tol=1e-9` EC gives the same pH.
2. With water as a component and activity coefficients calculated, the table of SED stopped at the column of the water activity, with an error in the messages: `webec.Fmt` refused the space flag of `"% 9.4f"` (Table.java). This was in the web version before, and also cut the table that is exported. `Fmt` now writes the space and plus flags, and the engine was rebuilt (ten lines of `engine.js` differ).

3. A gas that is a reaction product (CO2(g) formed from CO3 2-, as the database search writes it) was first a term of the condition and a choice of zero level. The programs leave such a gas out of the mass balances (ReadChemSyst sets `noll` for gases and liquids among the soluble species of an aqueous system) and give its concentration as zero, so the term was always zero and only misleading. Gases and liquids among the soluble reaction products are now left out, as the programs do. In this check EC, also with `-tol=1e-9`, stopped 1.4e-4 from the total of carbonate, 0.003 in pH from the condition, whose two sides are equal to 1e-3 at the pH it gives; that case is tested against the condition itself and not against EC.

Checked: `test-protcond.js` (42 tests) compares the pH with EC for five systems within 0.003, and the written and reduced conditions with those worked out by hand. The UI step runs the panel in the three browsers. The engine and example tests were run on the rebuilt engine.

Not done, and limits: systems with e- have no condition (the panel says so); the settings are not saved with the data file and are not part of a link; a buffer of two salts of one acid is given as one species and a strong base, since a component has one "added as" species; the pH of the reduced condition is read from the table in the chosen zero level, so it is as exact as the table allows there; the feature needs the csv table of the run, which advanced mode can switch off. The teacher has not seen it: the wording of the panel, the default limit of 1 % and the way constants are named (C(HCO3-), C(acid), Alk) are my choices.

Tried locally by the user, who asked for it to be published as version 0.3.6 with the panel named "Proton condition (beta)" and the option of the Options named "Temperature correction: log K at this temperature (beta)". Both labels, the help and the README say so; the help page of the proton condition explains the mark.

After a first use (2026-12-14) the user asked for thinner lines: the two sides were 1.7 times and the helplines 1.2 times as wide as the line of the pH, and they covered the curves of the species near them. All are now as wide as the line of the pH (version 0.3.8); the dash patterns and the colours tell them apart.

## A note when the ionic strength is beyond the range of the activity model (2026-12-13)

The user asked whether the program should say when a range goes outside what the models hold for, with the Davies equation as the example, and then asked for it to be built. Neither SED nor Predom, nor the app until now, said anything.

The limits are those of the help of the programs, "Comparisons between calculated and measured mean ionic activity coefficients": the Davies equation to about 0.1 mol/kg, the simplified HKF model (the default) to about 0.2 mol/kg, and the SIT model at 25 °C only. In the discussion I had first given 0.5 M for the Davies equation, a common textbook figure; the app follows the help of the programs.

Three cases. A fixed ionic strength above the limit gives a warning under the table of concentrations before the run, and a note under the diagram made with it. The SIT model at another temperature than 25 °C does the same. With a calculated ionic strength the note is written after the run from the column "I (molal)" of SED's table of results: the stretches of the X-axis above the limit (in the units of the axis; pe becomes Eh when the axis shows Eh) and the highest value. Nothing stops the diagram. Nothing is said without an ionic strength, where no model is in use.

Limits. Predom writes no table, so for a predominance diagram with a calculated ionic strength the note says only that the ionic strength is calculated and what the limit of the model is; telling where would need the ionic strength of each point from PredomCalc, a change of the engine that was not made. The same sentence is used when the table of SED is switched off in advanced mode. No limit of ionic strength is given for the SIT model, since the help of the programs states none. The note is on the page only: it is not drawn in the diagram or in the exported files.

Checked in a trial and in a new UI step: no ionic strength, 0.5 and 0.15 with the default model, −1 on an axis from pH 0 to 14 (above 0.2 mol/kg from pH 0.00 to 0.84 and from 13.11 to 14.00, highest 1.49 mol/kg; the step compares the stretch and the highest value with the table), the same on pH 3 to 11 (nothing), the Davies limit, the SIT model at 60 °C, and a predominance diagram.

## A movie that tours the app (2026-12-17)

The user made a movie of five minutes, "Eq-Diagr | A tour of the interface" (1920 x 1080, H.264 and AAC, 18.6 MB, with English subtitles), and asked whether it could be shown in the README or in the help of the app.

In the app it is a help page, `Tut_Tour.htm`, second in the contents and in the Help menu ("A tour of the interface (video)"). The movie, its subtitles and the picture shown before it starts are in `webpoc/web/media/`. The page asks for the movie only when it is started, so the app loads as before; the subtitles were written out of the movie as a WebVTT file, since browsers do not show a subtitle track inside an mp4. A list of eleven times under the movie starts it at that point, and puts what the movie shows into the search of the help.

GitHub does not play a movie that lies in the repository inside a README, so the README has a picture of the first frame with a play mark, which links to the help page on the site. A player inside the README needs the file to be uploaded through the web editor of GitHub (limit 10 MB without a paid plan); the user has a 720p version of 8.4 MB for that.

The local server did not answer requests for a part of a file, which Safari needs to play a movie at all and every browser to jump ahead; `serve.py` now does, as GitHub Pages does.

Checked: from the Help menu in Chrome on the local server the movie is not asked for before it is started, a click on 3:22 starts it there (1920 x 1080, 307 s), and the 49 subtitles load. A new UI step checks the page, that only the picture is loaded at first, that the server gives a part of the movie, and that each time of the list is where a subtitle starts; it does not play the movie, since Playwright's Chromium cannot decode H.264. Open: the page says that the movie shows version 0.3.8, which is taken from its date, and the repository grows by 19 MB with every version of the movie.
