package simpleEquilibriumDiagrams;

/** Browser build, when eq-diagr has the Swing-free SedCalc class: the small
 * interface that webec.WebSED uses, on top of SedCalc. (Without SedCalc,
 * build-web.sh generates a SedWeb class from SED.java instead.)
 * <p>
 * One argument, taken off the command line before SedCalc reads it, is of the
 * browser build: <code>-hide=name</code>, with several names separated by
 * tabs. The curves of these species are not drawn (in a solubility diagram:
 * the curves of these components). The calculations and the table of results
 * are those of all species. A diagram with a single curve (calculated pH or
 * pe, H+ affinity) is drawn as without the argument. */
public class SedWeb {
  private final SedCalc calc;
  private final java.util.Set<String> hide = new java.util.HashSet<String>();
  public SedWeb(java.io.PrintStream out, java.io.PrintStream err) {
    SedCalc.pathApp = "";
    calc = new SedCalc(out, err, null) {
      // the number of each point is reported to the page before it is calculated (progress bar)
      @Override boolean calculate(java.util.function.IntConsumer progress) {
        return super.calculate(progress != null ? progress : new java.util.function.IntConsumer() {
          @Override public void accept(int i) {webec.WebEngine.progress(i - 1, nSteps + 1);}});
      }
      // the list of the species to plot is made shorter after the calculations (the table is
      // written during them, with all species) and before the diagram is drawn
      @Override void finishCalculations() {
        lib.kemi.chem.Chem ch = chem();
        int type = ch == null ? 0 : ch.diag.plotType;
        if (!hide.isEmpty() && calculationsOK() && ch != null && Plot.speciesInPlot != null && type != 5 && type != 6 && type != 8) {
          lib.kemi.chem.Chem.ChemSystem.NamesEtc namn = ch.chemSystem.namn;
          int n = 0;
          for (int k = 0; k < Plot.nbrSpeciesInPlot; k++) {
            int i = Plot.speciesInPlot[k];
            String name = type == 2 ? namn.identC[i] : namn.ident[i];
            if (name != null && hide.contains(name.trim())) {continue;}
            Plot.speciesInPlot[n++] = i;
          }
          Plot.nbrSpeciesInPlot = n;
        }
        super.finishCalculations();
      }
    };
    calc.doNotStop = true;   // no dialogs in the browser
  }
  /** @return true if the plot file was written */
  public boolean run(String[] args) {
    java.util.List<String> rest = new java.util.ArrayList<String>();
    for (String a : args) {
      if (a.startsWith("-hide=")) {
        for (String name : a.substring(6).split("\t")) {if (name.trim().length() > 0) {hide.add(name.trim());}}
      } else {rest.add(a);}
    }
    return calc.run(rest.toArray(new String[0]));
  }
  public long calcMillis() {return calc.calculationMillis();}
  public int pointsCalculated() {return calc.calculationsOK() ? calc.nSteps + 1 : 0;}
  public int pointsFailed() {return calc.failedPoints();}
}
