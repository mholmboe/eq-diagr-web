package predominanceAreaDiagrams;

/** Browser build, when eq-diagr has the Swing-free PredomCalc class: the small
 * interface that webec.WebPredom uses, on top of PredomCalc. (Without
 * PredomCalc, build-web.sh generates a PredomWeb class from Predom.java instead.)
 * <p>
 * A diagram with many steps can be shared among several workers, each with its
 * own engine (engine-client.js, runShared). Three arguments, taken off the
 * command line before PredomCalc reads it, are for that:<ul>
 * <li><code>-cols=first:last -colsOut=file</code>: only the steps first to last
 * along the X-axis are calculated (from 0), and the result of each of their
 * points, the predominating species and the error flags of HaltaFall, is
 * written to the file; no plot file is made.</li>
 * <li><code>-colsIn=file</code>: no equilibrium calculations are made; the
 * results of all points are read from the file, put together from the files
 * of the workers, and the area limits and the plot file are made from them
 * as after a calculation.</li></ul>
 * The file is text: a first line "predom-columns" and the number of steps,
 * then one line for each column, with the number of the column and its points
 * from the bottom as pairs "result count" (runs of equal results).
 * <p>
 * HaltaFall prints messages while it calculates (a line for each point with
 * unreasonable concentrations, for example). With <code>-colsOut</code> they
 * are printed between two lines {@link #MARK}, and with <code>-colsIn</code>
 * one such line is printed where they belong: the page puts the messages of
 * the workers there, in the order of the columns, and the messages of the
 * diagram are then those of a calculation made in one piece. */
public class PredomWeb {
  private final PredomCalc calc;
  private final java.io.PrintStream out;
  private int first = 0, last = Integer.MAX_VALUE;
  private String colsOut = null, colsIn = null;
  private boolean colsWritten = false;
  private long colsMillis = 0;
  private int colsDone = 0;
  private static final String HEAD = "predom-columns";
  /** a line of the messages: where those of the calculations begin and end */
  public static final String MARK = "#predom-columns#";

  public PredomWeb(java.io.PrintStream out0, java.io.PrintStream err) {
    out = out0;
    PredomCalc.pathApp = "";
    calc = new PredomCalc(out, err, null) {
      @Override boolean calculate(java.util.function.IntConsumer progress) {
        if (colsIn != null) {          // the points were calculated by the workers
          pointsIn = readColumns(colsIn, nSteps);
          if (pointsIn == null) {return false;}
          out.println(MARK);
          return super.calculate(null);
        }
        if (colsOut != null) {         // a part of the columns, for another engine to put together
          firstColumn = Math.max(0, first);
          lastColumn = Math.min(nSteps, last);
          pointsOut = new int[nSteps + 1][];
          for (int i = firstColumn; i <= lastColumn; i++) {pointsOut[i] = new int[nSteps + 1];}
          final int f = firstColumn, n = lastColumn - firstColumn + 1;
          long t0 = System.currentTimeMillis();
          out.println(MARK);
          boolean ok = super.calculate(new java.util.function.IntConsumer() {
            @Override public void accept(int i) {webec.WebEngine.progress(i - 1 - f, n);}});
          out.println(MARK);
          colsMillis = System.currentTimeMillis() - t0;
          return ok;
        }
        // the number of each step along the X-axis is reported to the page before it is calculated (progress bar)
        return super.calculate(progress != null ? progress : new java.util.function.IntConsumer() {
          @Override public void accept(int i) {webec.WebEngine.progress(i - 1, nSteps + 1);}});
      }
      @Override void finishCalculations() {
        if (colsOut == null) {super.finishCalculations(); return;}
        if (!calculationsOK()) {return;}
        colsWritten = writeColumns(colsOut, nSteps, firstColumn, lastColumn, pointsOut);
        if (colsWritten) {colsDone = lastColumn - firstColumn + 1;}
      }
    };
    calc.doNotStop = true;   // no dialogs in the browser
  }

  /** @return true if the plot file was written (with <code>-colsOut</code>: the file of the columns) */
  public boolean run(String[] args) {
    java.util.List<String> rest = new java.util.ArrayList<String>();
    for (String a : args) {
      if (a.startsWith("-colsOut=")) {colsOut = a.substring(9);}
      else if (a.startsWith("-colsIn=")) {colsIn = a.substring(8);}
      else if (a.startsWith("-cols=")) {
        int k = a.indexOf(':');
        try {first = Integer.parseInt(a.substring(6, k)); last = Integer.parseInt(a.substring(k + 1));}
        catch (RuntimeException ex) {out.println("Error: \"" + a + "\" is not \"-cols=first:last\"."); return false;}
      } else {rest.add(a);}
    }
    if (colsOut != null && colsIn != null) {out.println("Error: both -colsOut and -colsIn."); return false;}
    boolean ok = calc.run(rest.toArray(new String[0]));
    return colsOut != null ? colsWritten : ok;
  }
  public long calcMillis() {return colsOut != null ? colsMillis : calc.calculationMillis();}
  public int gridSteps() {return calc.nSteps;}
  /** @return the number of equilibrium calculations asked for */
  public int points() {
    int n = calc.nSteps + 1;
    return colsOut != null ? colsDone * n : n * n;
  }

  private boolean writeColumns(String path, int nSteps, int from, int to, int[][] p) {
    StringBuilder b = new StringBuilder();
    b.append(HEAD).append(' ').append(nSteps).append('\n');
    for (int i = from; i <= to; i++) {
      b.append(i);
      int[] c = p[i];
      for (int j = 0; j < c.length; ) {
        int k = j + 1;
        while (k < c.length && c[k] == c[j]) {k++;}
        b.append(' ').append(c[j]).append(' ').append(k - j);
        j = k;
      }
      b.append('\n');
    }
    java.io.File dir = new java.io.File(path).getAbsoluteFile().getParentFile();
    if (dir != null) {dir.mkdirs();}
    try (java.io.OutputStream os = new java.io.FileOutputStream(path)) {
      os.write(b.toString().getBytes("UTF-8"));
      return true;
    } catch (java.io.IOException ex) {
      out.println("Error: the file \"" + path + "\" could not be written: " + ex.getMessage());
      return false;
    }
  }

  /** @return the results of all points, [step along X][step along Y], or null
   * (with a message) if the file does not have every point of a diagram with nSteps */
  private int[][] readColumns(String path, int nSteps) {
    String text;
    try (java.io.InputStream is = new java.io.FileInputStream(path)) {
      java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
      byte[] buf = new byte[8192];
      for (int n = is.read(buf); n > 0; n = is.read(buf)) {bo.write(buf, 0, n);}
      text = new String(bo.toByteArray(), "UTF-8");
    } catch (java.io.IOException ex) {
      out.println("Error: the file \"" + path + "\" could not be read: " + ex.getMessage());
      return null;
    }
    int[][] p = new int[nSteps + 1][];
    String[] lines = text.split("\n");
    try {
      if (lines.length < 1 || !lines[0].trim().equals(HEAD + " " + nSteps)) {
        throw new IllegalArgumentException("the first line is not \"" + HEAD + " " + nSteps + "\"");
      }
      for (int l = 1; l < lines.length; l++) {
        String line = lines[l].trim();
        if (line.length() == 0 || line.startsWith(HEAD)) {
          if (line.length() > 0 && !line.equals(HEAD + " " + nSteps)) {throw new IllegalArgumentException("line " + (l + 1) + ": another number of steps");}
          continue;
        }
        String[] w = line.split(" ");
        int col = Integer.parseInt(w[0]);
        if (col < 0 || col > nSteps || p[col] != null || w.length % 2 != 1) {throw new IllegalArgumentException("line " + (l + 1) + ": column " + col);}
        int[] c = new int[nSteps + 1];
        int j = 0;
        for (int i = 1; i < w.length; i += 2) {
          int v = Integer.parseInt(w[i]), n = Integer.parseInt(w[i + 1]);
          if (n < 1 || j + n > c.length) {throw new IllegalArgumentException("line " + (l + 1) + ": too many points");}
          for (int k = 0; k < n; k++) {c[j++] = v;}
        }
        if (j != c.length) {throw new IllegalArgumentException("line " + (l + 1) + ": " + j + " points");}
        p[col] = c;
      }
      for (int i = 0; i <= nSteps; i++) {
        if (p[i] == null) {throw new IllegalArgumentException("column " + i + " is missing");}
      }
    } catch (RuntimeException ex) {
      out.println("Error: the file \"" + path + "\" does not have the points of this diagram: " + ex.getMessage());
      return null;
    }
    return p;
  }
}
