# Eq-Diagr in the browser

A browser version of **eq-diagr** (Chemical Equilibrium Diagrams, by Ignasi Puigdomènech, https://github.com/ignasi-p/eq-diagr, GPL-3): the programs DataBase, Spana, SED, Predom and HaltaFall with their database tools, compiled from Java to JavaScript with TeaVM and run in a Web Worker. The calculations are those of the desktop programs; the plot files of the 17 example diagrams are identical to the ones the desktop jars write. Files and databases stay in the browser, and nothing of them is sent to a server. The hosted app can count its visits with GoatCounter (`COUNTER` in `webpoc/web/app.js`; off when empty and on local addresses).

The app is written for teaching. Normal mode shows what a student needs to go from a periodic table to a diagram; advanced mode adds the remaining options of the desktop programs. The app starts in advanced mode, and remembers the mode once one is chosen (**View > Normal mode** or **Advanced mode**).

## Use it

The app is at https://mholmboe.github.io/eq-diagr-web/ and needs no installation.

A movie of five minutes goes through the app with one question, when copper metal dissolves and when an oxide is stable: from the periodic table to an Eh-pH diagram, and on to the other types of diagram, the live mode, the proton condition and the effect of the ionic strength. Click the picture to see it, with subtitles and a list of what it shows; in the app it is under **Help > A tour of the interface (video)**.

[![A tour of the interface: the first picture of the movie, with a play mark](docs/tour.jpg)](https://mholmboe.github.io/eq-diagr-web/help/Tut_Tour.htm)

## Sharing with a class

A link can hand students the app with a given database, a chemical system with its diagram, or both. No account and no server is involved: the link itself holds what is shared.

### The app with a given database

Add `?db=` and a name to the address of the app:

```
https://mholmboe.github.io/eq-diagr-web/?db=kth
```

| Name | Database |
|---|---|
| `release` | the eq-diagr database, 169 components, log *K* at 25 °C with data for other temperatures for a part of the reactions (up to 100 or 300 °C), and the literature references (the database without a link) |
| `kth` | KTH course database KD1280, 58 components, log *K* at 25 °C only |
| `sample` | the small sample of the eq-diagr source: H, C, N, F, Na, P, S, Cl, Ca |
| `wateq4f`, `minteq`, `hydra`, `soltherm` | Wateq4F, MintEQ v4, Medusa-Hydra and Soltherm (in the Database menu these are shown in advanced mode) |

The database of the link is used in place of the one the student used last. It is not used when the student's browser holds database files of the student's own, which then stay in use.

### A chemical system with its diagram

1. Make the diagram as the students should see it.
2. Choose **File > Copy a link to this diagram**. The link is on the clipboard.
3. Post the link, for example on the course page.

Whoever opens the link gets the data file in a new diagram tab, with the diagram plotted as you had it. The link holds, in the part after the `#`, which browsers do not send to the web server:

- **the data file**: the components, the reactions with their log *K* as shown (also the ones you changed), the diagram type, the axes, the concentrations and the title;
- **the options of the calculation** that differ from those of the programs: the ionic strength, a temperature other than that of the file, the number of steps, the activity coefficients, the tolerances, the units and notation, the text height, the fraction threshold, and the three tick boxes of the Options. They are used where the link is opened also in normal mode, which does not show most of them. A line above the settings names them ("Options from the link: 30 steps; ionic strength 0.1"), and **Use my own options** beside it puts the student's own options back;
- **the database**, when you use one that comes with the program: the link then has `?db=` and its name before the `#`, so that the students also search in the database the diagram was made with.

The links of the 17 bundled examples are 240 to 1400 characters long.

### What a link does not hold

- the diagram style (font, colours, line width), the tick steps and held diagrams;
- normal or advanced mode, and live mode;
- database files of your own.

For these, tell the students what to set, or send files instead of a link:

- **A data file**: **Export > Data file** above the diagram. The students open it with **File > Open data or plot file…** or drop it on the window. Use this also when a mail or chat program cuts a long link.
- **Databases of your own**: in advanced mode, open the Database tools tab (any item under Maintenance in the **Database** menu). **Save session…** there writes all the database files in use to one file (`databases.eqsession`), which the students open in the same place with **Open session…**.

A link is a copy: what a student changes stays in that student's browser, and a link copied earlier does not follow your later changes. The link works for as long as the app is at the same address.

## Where the results differ from the desktop release 0.4.0

In two cases, on purpose; the account of both is in `docs/DEVELOPMENT.md`.

- **A fixed ionic strength.** The desktop release 0.4.0 (and the KTH package 0.4.0) does not apply a fixed ionic strength with the Davies and HKF models: the diagram is labelled with the ionic strength but calculated at I = 0. The web version applies it, as the desktop versions before 0.4.0 did (`patches/0003`). Without an ionic strength, and with a calculated one (−1), the results are those of the desktop.
- **A database search at another temperature than 25 °C.** For a reaction that the search rewrites through a redox reaction (a formate complex searched with carbonate and the electron, a U(VI) species searched with U⁴⁺), and that has an enthalpy but no heat capacity, the desktop 0.4.0 gives a log *K* that is wrong by tens of units. The web version gives the value that follows from the enthalpies (`patches/0004`). At 25 °C the results are those of the desktop.

## Troubleshooting

The app runs in the browser alone, so most problems come from the browser: its storage, its cache, or its age. The version of the app is shown under **Help > About Eq-Diagr**; say which one you have when you report a problem.

| What you see | Why, and what to do |
|---|---|
| The page stays empty, or nothing happens | The app needs JavaScript and Web Workers. Use a recent Firefox, Chrome, Edge or Safari, and reload the page. |
| "This tab did not load", with a button **Try again**, in place of a tab | The server did not send the page of that tab, or a file of it, or the connection was lost; the line under the button says which. The host of the site (GitHub Pages) has short failures now and then. Click **Try again**, at once or a little later. The window, the other tabs and your files are not affected. Before version 0.3.6 the tab showed the error page of the host instead ("We're having a really bad day"), and the page had to be reloaded. |
| A line in ochre under the list of files: "The storage of this browser cannot be used now, so the files are kept only until this page is closed or reloaded" | The browser does not let the page use its storage (IndexedDB), and the app keeps the files in the memory of the page meanwhile. Everything works, but the files are gone when the page is closed, so download the ones you want to keep (**File > Download data file (.dat)**). Point at the line to see what the browser answered. Known causes: Safari loses its connection to the storage when a page was open for long (a tab in the background, a computer that slept) and can stay in that state for new connections too; some private windows have no storage; the disk is full. In Safari, quit the browser (Cmd-Q) and start it again. If the line is still there, remove the stored data of the site (Safari > Settings > Privacy > Manage Website Data, search for `github.io`), which also removes the files saved there. When the storage answers again, the app writes the files it kept to it and the line goes away. |
| "Could not save the file in this browser: … The database connection is closing." in red at the bottom, and no diagram | The same cause, in versions up to 0.3.0, which stopped there; 0.3.1 opened the diagram but could not list or reopen files. Reload the page to get version 0.3.2 or later (**Help > About Eq-Diagr**). |
| The data files of last week are gone | They are kept in one browser on one computer, not in a private window, and they go when the site data of the browser are cleared. Safari also deletes the stored data of a site that was not visited during seven days of use. Download the files you want to keep, and open them again with **File > Open data or plot file…**. |
| The app looks as before after a new version was announced | The browser shows its stored copy. Reload the page, with Shift held down if needed, and check the version under **Help > About Eq-Diagr**. |
| A search or a diagram stops with a message | Open **Search messages** (Chemical system tab) or **Program messages** (diagram tab): they show what the programs wrote, as the message windows of the desktop programs do. |
| Parts of a diagram are missing | The calculation failed at some points; the status line says how many, and **Program messages** which. In a predominance diagram with gaps in its lines, try more steps (advanced mode). |
| A calculation takes long | Click **Stop** in the box over the diagram, and use fewer steps. A predominance diagram with 1000 steps is about a million equilibrium calculations. |
| The diagram differs from that of the desktop programs | See "Where the results differ from the desktop release 0.4.0" above. Otherwise compare the options: the temperature, the ionic strength and the activity model. |

The help of the app has a page on this too: **Help > Help contents**, then "problems?".

## Reporting problems

Report a problem with the web version at https://github.com/mholmboe/eq-diagr-web/issues (a GitHub account is needed, and the report is public), or with **Help > Report a problem…** in the app, which opens the same form with the version of the app and the browser filled in. A link to the diagram (**File > Copy a link to this diagram**) pasted in the report lets anyone open it as you had it.

The calculations are those of the desktop programs. If the desktop programs give the same result, the question is one for eq-diagr itself.

## Run it locally

```bash
python3 webpoc/serve.py 8765
```

Then open http://127.0.0.1:8765/app.html. Any static file server works, since `webpoc/web/` has no build step of its own, but the pages need HTTP (not `file://`) for the worker and `fetch`.

## What it does

- **Chemical system tab** (DataBase): choose components in a periodic table, search the database (the eq-diagr database by default; the KTH course database KD1280 and others can be chosen or loaded, also databases in the CHESS format, `.tdb`), leave species out, and make a data file (`.dat`). A click on a species shows its reaction with log *K*, the enthalpy data and the references. Three databases come with the app: the database of the eq-diagr release (the default, with its literature references and data for other temperatures), the KTH course database (log *K* at 25 °C only) and a small sample. The name of each database in the list tells the temperature of its log *K* values and how far its temperature data reach. A database of your own is loaded as a `.db` file with its `.elb` file, or as a text database (`.txt` or `.skv`) with its `.elt` or `.elm` file, and a references file (`References.txt`) shows the literature references.
- **Manual input**: p*K*a or p*K*b values, stepwise or cumulative stability constants, solubility products and standard potentials from a textbook, written as a data file or as a text database.
- **Diagram tabs** (Spana, SED, Predom): diagram type, axes and concentrations, with pH, pe or Eh entered directly; logarithmic, fraction, solubility, predominance (Pourbaix) and titration diagrams; exchange of components and switching reactions off.
- **Curves shown**: under the axes of a diagram of SED, a list of the species (in a solubility diagram: of the components) where the curves not wanted in the diagram are unticked, for example H⁺ and OH⁻ in the diagram of an acid. The calculation and the table of results are those of all species.
- **Steps**: without a number in the Steps field a diagram of SED is calculated at 301 points (the desktop programs take 51), which removes the corners of the curves and the gap at the Y-axis of a logarithmic diagram with a total concentration from 0; a predominance diagram keeps 50 steps.
- **Live mode**: with "Live" ticked the diagram follows every change, and each fixed concentration has a slider.
- **Progress:** a calculation that lasts more than half a second shows a bar over the diagram with the part done, and a Stop button.
- **Several processor cores:** a predominance diagram with 300 steps or more is calculated by several engines at once, one for each core that the browser tells of and at most eight. The plot file and the program messages are the same as with one engine. With 1000 steps and eight engines the Fe Eh-pH test diagram takes 0.7 s in place of 2.5 s in Chromium, and the Au diagram at 250 °C 1.8 s in place of 11 s.
- **Reading the diagram**: the coordinates at the pointer, and for most SED diagrams the species at that X-value; the diagram can be zoomed up to 3200 % to read a point more exactly.
- **Diagram style**: font, text size, curve colours, line widths, tick marks, grid and frame; tick steps per diagram.
- **Output**: one Export menu with SVG, PNG, PDF, EPS, the plot file, the table of results and the data file; printing; and a link that carries the data file, the options of the calculation and the database (see "Sharing with a class").
- **Colours** of the program: as the computer, light, dark, or "original" after the desktop programs. The borders between the panels can be dragged.
- **What if:** with Hold on, up to six earlier diagrams stay in the drawing with broken lines, named by what differs; in live mode the concentrations, the log *K* values, the ionic strength and the temperature have sliders.
- **Temperature correction (beta)** (advanced mode): the diagram can be made with the log *K* of the data file changed to another temperature, with the enthalpy and heat capacity data of the eq-diagr database (the van't Hoff equation with a constant heat capacity). A marked line says that the correction is on and names the reactions it could not correct. See "The temperature correction" below.
- **The range of the activity models:** the programs calculate activity coefficients at any ionic strength without a message. The app tells when a diagram goes beyond the range that the help of the programs gives for the model (about 0.1 mol/kg for the Davies equation, 0.2 for the simplified HKF model, 25 °C for the SIT model): a warning before the run for a fixed ionic strength, and for a calculated one a note under the diagram that says where along the X-axis the limit is passed and what the highest value is.
- **Proton condition (beta):** for a system with H⁺, a panel of the diagram tab writes the proton condition of the solution, with the species each component was added as, a zero level of your choice and known additions (a strong acid or base, an alkalinity). In a logarithmic diagram with pH on the X-axis it draws the two sides, a helpline for each constant and the pH where the sides are equal, and it gives the reduced condition with the pH that follows from it. Several acids and bases, gases at a fixed pressure and solids are handled; systems with e⁻ are not. See "The proton condition" in the help.
- **pKa or log K:** the constants of the reactions are shown as the accumulated log *K* of the data file or as the stepwise pKa or pKb of each acid, and can be changed in either form.
- **Phones:** the elements as large buttons, explanations on tap, and the diagram in full screen.
- **Plot files and images:** a plot file (`.plt`) opens on its own; the diagram is copied to the clipboard as an image; the PNG size is chosen in the diagram style.
- **Data file as text** (advanced mode): the open data file can be edited in a text box and is read again by the programs, with their error messages.
- **Database tools** (advanced mode): statistics and checks, conversion, merging, adding data, references, and all database files saved as one session file.
- **Help**: the help system of the desktop programs with a search field, and with the pages on using the programs rewritten for the browser (`webpoc/help-web/`). A movie of five minutes tours the app (**Help > A tour of the interface (video)**); it is downloaded only when it is started.

## The temperature correction

A data file holds log *K* for one temperature, that of the database search it was made with, and the temperature in the Options of a diagram changes the activity coefficients and the Eh scale only. With **Temperature correction** ticked (advanced mode), the diagram is made with the constants changed to that temperature. The values come from the database search of eq-diagr (DataBase) and the eq-diagr database, which holds log *K* at 25 °C and, where they are known, the enthalpy Δ*H*° and the heat capacity Δ*C*p° of the reaction. The search calculates the constant at the absolute temperature *T* as

log *K*(*T*) = log *K*(*T*₀) + Δ*H*°/(*R* ln 10) · (1/*T*₀ − 1/*T*) + Δ*C*p°/(*R* ln 10) · (*T*₀/*T* − 1 + ln(*T*/*T*₀))

where *T*₀ = 298.15 K, which is the van't Hoff equation with a constant heat capacity of reaction. What is used for a reaction depends on the data that the database has for it:

| Data of the reaction | What the search uses |
|---|---|
| enthalpy only | the equation without its last term (van't Hoff with a constant enthalpy), up to 100 °C |
| enthalpy and heat capacity | the whole expression, up to 300 °C |
| an analytic expression or a table of log *K* | that expression or table, in place of the equation |
| no enthalpy | nothing: the reaction keeps the constant of the data file |

The app does not evaluate the equation itself. It searches the eq-diagr database twice with the components of the data file, at the temperature of the file and at the one of the Options, and adds the difference in log *K* of each reaction to the constant of the file (`webpoc/web/tempcorr.js`). A constant changed by the user, or one from another database, therefore keeps its own value at the temperature of the file and gets the change with temperature of the eq-diagr database. The reactions that could not be corrected (no enthalpy, data that do not reach the temperature, or a reaction that the eq-diagr database does not have) are named in a marked line above the settings, since a diagram with some constants corrected and others not is not consistent. The test suite checks the changes for the whole database against the equation above (`webpoc/tests/tempcorr/tests.js`).

## Layout of the repository

| Path | Content |
|---|---|
| `webpoc/web/` | everything that is served: `index.html` (opens the app), `app.html` (the app window), the tab pages, `engine.js` (TeaVM output, committed), data, examples, help, and the movie of the tour with its subtitles (`media/`) |
| `webpoc/src/`, `webpoc/src-db/`, `webpoc/adapters/` | the Java bridge between the eq-diagr sources and the browser |
| `webpoc/build-web.sh` | rebuilds `engine.js`; needs the eq-diagr sources with the patches in `patches/` and the TeaVM 0.14.1 jars (both git-ignored) |
| `webpoc/help-web/`, `webpoc/make_help.py` | help pages for the web app, and the script that overlays them on the upstream help |
| `webpoc/tests/` | engine tests, example tests and the UI test |
| `patches/` | the changes to upstream eq-diagr: two that separate the calculations from the Swing windows, one that applies a fixed ionic strength again, one for the database search at other temperatures, one that lets Predom calculate a part of the columns of a diagram, and one that gives the chemical system of SED to a subclass |
| `APP_OVERVIEW.md` | a detailed description of the app for a reviewer: architecture, menus, state, tests, known issues |
| `REVIEW.md` | review feedback: what was done in each batch, deviations and open questions |
| `eq-diagr-review.md`, `eq-diagr-split-proposal.md` | engineering notes and the proposal for upstream |

## Tests

```bash
node webpoc/tests/test-engine.js
```

259 tests of the engine through the worker code in Node: EC and HaltaFall against reference results, SED and Predom plot files against the desktop jars, the database search, the plot converters, data-file edits, the diagram rendering, the conversion of CHESS databases and the manual input.

```bash
node webpoc/tests/test-examples.js
```

The 17 bundled examples against the plots of the desktop programs. With Java and the git-ignored `jars/` the desktop programs make the plots; without them the plots kept in `webpoc/tests/examples-ref/` are used.

```bash
node webpoc/tests/test-protcond.js
```

42 tests of the proton condition: the pH against a single equilibrium calculation of the same solution (EC), and the written and reduced conditions against those worked out by hand, for six systems.

```bash
npm install && npm run install-browsers
```

```bash
npm run test:ui
```

54 steps of the main flow in Chromium, WebKit and Firefox with Playwright (the test starts its own server; Chromium is Playwright's, or the installed Chrome where that is missing). `npm run screenshots` retakes the pictures in `review/`.

## Documentation

- `docs/DEVELOPMENT.md`: how the browser version was made, what is upstream code and what is new, how it is verified, how to rebuild the engine and how to publish the app on GitHub Pages.
- `APP_OVERVIEW.md`: the app in detail (architecture, menus, state, tests, known issues).
- `REVIEW.md`: the review batches with decisions and open questions.
- In the app: Help, with tutorials.

## Licence

GNU General Public License, version 3 (`LICENSE`), as eq-diagr. `webpoc/web/engine.js` contains the TeaVM runtime (Apache licence 2.0).

## Status

The bundled databases and examples come from the desktop release 0.4.0 and from the eq-diagr-kth repository; their place in this repository is to be agreed with the upstream author. The engine patches are a proposal and are not upstream. Known issues are listed in `APP_OVERVIEW.md`, section 9.
