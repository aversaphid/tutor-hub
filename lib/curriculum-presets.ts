export type CurriculumLevel =
  | "KS3"
  | "GCSE_FOUNDATION"
  | "GCSE_HIGHER"
  | "ALEVEL_PURE"
  | "ALEVEL_STATS"
  | "ALEVEL_MECH"
  | "ALEVEL_FULL";

export type ExamBoard = "EDEXCEL" | "AQA" | "OCR" | "OCR_MEI";

export interface PresetTopic {
  category: string;
  topic: string;
}

export const CURRICULUM_LEVEL_LABELS: Record<CurriculumLevel, string> = {
  KS3: "KS3 (Years 7–9)",
  GCSE_FOUNDATION: "GCSE Foundation",
  GCSE_HIGHER: "GCSE Higher",
  ALEVEL_PURE: "A-Level Pure Maths",
  ALEVEL_STATS: "A-Level Statistics",
  ALEVEL_MECH: "A-Level Mechanics",
  ALEVEL_FULL: "A-Level Full (Pure + Stats + Mechanics)",
};

export const EXAM_BOARD_LABELS: Record<ExamBoard, string> = {
  EDEXCEL: "Edexcel",
  AQA: "AQA",
  OCR: "OCR",
  OCR_MEI: "OCR (MEI)",
};

const KS3_TOPICS: PresetTopic[] = [
  // Number
  { category: "Number", topic: "Place value, ordering & rounding (d.p. & s.f.)" },
  { category: "Number", topic: "Four operations with integers & decimals" },
  { category: "Number", topic: "Negative numbers (four operations)" },
  { category: "Number", topic: "Factors, multiples, primes, HCF & LCM" },
  { category: "Number", topic: "Powers, roots & order of operations (BIDMAS)" },
  { category: "Number", topic: "Fractions: simplifying, equivalence & four operations" },
  { category: "Number", topic: "Decimals, fractions & percentages conversions" },
  { category: "Number", topic: "Percentage increase, decrease & reverse percentages" },
  { category: "Number", topic: "Standard form (introduction)" },
  // Algebra
  { category: "Algebra", topic: "Algebraic notation & simplifying expressions" },
  { category: "Algebra", topic: "Substitution into formulae" },
  { category: "Algebra", topic: "Expanding single brackets & factorising" },
  { category: "Algebra", topic: "Solving one-step & two-step linear equations" },
  { category: "Algebra", topic: "Solving equations with unknowns on both sides" },
  { category: "Algebra", topic: "Linear sequences & nth term" },
  { category: "Algebra", topic: "Coordinates & plotting straight-line graphs (y = mx + c)" },
  { category: "Algebra", topic: "Inequalities on a number line" },
  // Ratio & Proportion
  { category: "Ratio & Proportion", topic: "Simplifying ratios & sharing in a given ratio" },
  { category: "Ratio & Proportion", topic: "Direct proportion & unitary method" },
  { category: "Ratio & Proportion", topic: "Speed, distance & time calculations" },
  { category: "Ratio & Proportion", topic: "Converting metric & imperial units" },
  // Geometry & Measures
  { category: "Geometry", topic: "Angle rules: straight lines, points, triangles & polygons" },
  { category: "Geometry", topic: "Angles on parallel lines (alternate, corresponding, co-interior)" },
  { category: "Geometry", topic: "Perimeter & area of rectangles, triangles, parallelograms & trapezia" },
  { category: "Geometry", topic: "Circumference & area of circles" },
  { category: "Geometry", topic: "Volume & surface area of cubes, cuboids & prisms" },
  { category: "Geometry", topic: "Transformations: reflection, rotation, translation & enlargement" },
  { category: "Geometry", topic: "Pythagoras' Theorem (introduction)" },
  { category: "Geometry", topic: "Constructions, bearings & scale drawings" },
  // Probability & Statistics
  { category: "Probability & Stats", topic: "Probability scale, single events & sample space diagrams" },
  { category: "Probability & Stats", topic: "Venn diagrams & relative frequency" },
  { category: "Probability & Stats", topic: "Mean, median, mode & range (including from frequency tables)" },
  { category: "Probability & Stats", topic: "Bar charts, pie charts, stem-and-leaf & scatter graphs" },
];

const GCSE_FOUNDATION_CORE: PresetTopic[] = [
  // Number
  { category: "Number", topic: "Integers, decimals & place value" },
  { category: "Number", topic: "Factors, multiples, prime factorisation, HCF & LCM" },
  { category: "Number", topic: "Powers, roots & laws of indices (integer)" },
  { category: "Number", topic: "Rounding, estimation & error intervals" },
  { category: "Number", topic: "Fractions: four operations & mixed numbers" },
  { category: "Number", topic: "Fractions, decimals & percentages equivalence" },
  { category: "Number", topic: "Percentages: multipliers, change, simple & compound interest" },
  { category: "Number", topic: "Reverse percentages" },
  { category: "Number", topic: "Standard form (converting & calculating)" },
  // Algebra
  { category: "Algebra", topic: "Collecting like terms & laws of indices" },
  { category: "Algebra", topic: "Expanding single & double brackets" },
  { category: "Algebra", topic: "Factorising linear & simple quadratic expressions" },
  { category: "Algebra", topic: "Substitution & rearranging simple formulae" },
  { category: "Algebra", topic: "Solving linear equations & inequalities" },
  { category: "Algebra", topic: "Solving linear simultaneous equations" },
  { category: "Algebra", topic: "Linear & Fibonacci/geometric sequences (nth term)" },
  { category: "Algebra", topic: "Straight-line graphs (y = mx + c), gradient & intercept" },
  { category: "Algebra", topic: "Quadratic, cubic & reciprocal graphs (plotting & roots)" },
  { category: "Algebra", topic: "Real-life & distance-time graphs" },
  // Ratio & Proportion
  { category: "Ratio & Proportion", topic: "Simplifying ratios, 1:n & sharing in a ratio" },
  { category: "Ratio & Proportion", topic: "Combining ratios & ratio/fraction problems" },
  { category: "Ratio & Proportion", topic: "Direct & inverse proportion (numerical & algebraic)" },
  { category: "Ratio & Proportion", topic: "Compound measures: speed, density & pressure" },
  { category: "Ratio & Proportion", topic: "Best buys, exchange rates & recipes" },
  // Geometry & Measures
  { category: "Geometry", topic: "Angle facts: triangles, quadrilaterals & polygons" },
  { category: "Geometry", topic: "Angles in parallel lines & bearings" },
  { category: "Geometry", topic: "Perimeter & area of 2D shapes & compound shapes" },
  { category: "Geometry", topic: "Circles: circumference, area, arc length & sector area" },
  { category: "Geometry", topic: "Surface area & volume of prisms, cylinders, cones & spheres" },
  { category: "Geometry", topic: "Pythagoras' Theorem" },
  { category: "Geometry", topic: "Right-angled trigonometry (SOHCAHTOA) & exact trig values" },
  { category: "Geometry", topic: "Transformations (reflection, rotation, translation, enlargement)" },
  { category: "Geometry", topic: "Congruence, similarity & scale factors" },
  { category: "Geometry", topic: "Constructions, loci, plans & elevations" },
  { category: "Geometry", topic: "Column vectors (addition, subtraction & scalar multiplication)" },
  // Probability & Statistics
  { category: "Probability", topic: "Probability scale, mutually exclusive & exhaustive events" },
  { category: "Probability", topic: "Two-way tables, frequency trees & Venn diagrams" },
  { category: "Probability", topic: "Probability tree diagrams (independent & dependent)" },
  { category: "Statistics", topic: "Averages & range from lists and grouped frequency tables" },
  { category: "Statistics", topic: "Pictograms, bar charts, pie charts & time-series graphs" },
  { category: "Statistics", topic: "Scatter graphs, correlation & lines of best fit" },
];

const GCSE_HIGHER_EXTRA: PresetTopic[] = [
  // Number (Higher)
  { category: "Number (Higher)", topic: "Recurring decimals to fractions" },
  { category: "Number (Higher)", topic: "Fractional & negative indices" },
  { category: "Number (Higher)", topic: "Surds: simplifying, expanding & rationalising the denominator" },
  { category: "Number (Higher)", topic: "Upper & lower bounds in calculations" },
  { category: "Number (Higher)", topic: "Product rule for counting" },
  // Algebra (Higher)
  { category: "Algebra (Higher)", topic: "Factorising harder quadratics (ax² + bx + c) & difference of two squares" },
  { category: "Algebra (Higher)", topic: "Solving quadratics: factorising, quadratic formula & completing the square" },
  { category: "Algebra (Higher)", topic: "Quadratic inequalities" },
  { category: "Algebra (Higher)", topic: "Algebraic fractions (simplifying & equations)" },
  { category: "Algebra (Higher)", topic: "Rearranging harder formulae (subject appears twice)" },
  { category: "Algebra (Higher)", topic: "Non-linear simultaneous equations (linear & quadratic)" },
  { category: "Algebra (Higher)", topic: "Functions: inverse & composite functions" },
  { category: "Algebra (Higher)", topic: "Iteration & solving equations numerically" },
  { category: "Algebra (Higher)", topic: "Quadratic & geometric sequences (nth term)" },
  { category: "Algebra (Higher)", topic: "Equation of a circle & tangent to a circle" },
  { category: "Algebra (Higher)", topic: "Perpendicular lines" },
  { category: "Algebra (Higher)", topic: "Transformations of graphs: f(x + a), f(x) + a, -f(x), f(-x)" },
  { category: "Algebra (Higher)", topic: "Velocity-time graphs: gradient (acceleration) & area (distance)" },
  { category: "Algebra (Higher)", topic: "Algebraic proof" },
  // Ratio (Higher)
  { category: "Ratio (Higher)", topic: "Direct & inverse proportion equations (y ∝ x², y ∝ 1/√x)" },
  { category: "Ratio (Higher)", topic: "Exponential growth & decay" },
  // Geometry (Higher)
  { category: "Geometry (Higher)", topic: "Circle theorems & geometric proof" },
  { category: "Geometry (Higher)", topic: "Sine rule, cosine rule & area of triangle (½ab sin C)" },
  { category: "Geometry (Higher)", topic: "3D Pythagoras & 3D trigonometry" },
  { category: "Geometry (Higher)", topic: "Trigonometric graphs (sin, cos, tan)" },
  { category: "Geometry (Higher)", topic: "Area & volume scale factors for similar shapes" },
  { category: "Geometry (Higher)", topic: "Frustums & composite 3D solids" },
  { category: "Geometry (Higher)", topic: "Negative & fractional enlargements" },
  { category: "Geometry (Higher)", topic: "Vector geometry & collinearity proofs" },
  // Probability & Statistics (Higher)
  { category: "Probability & Stats (Higher)", topic: "Conditional probability & algebraic tree/Venn problems" },
  { category: "Probability & Stats (Higher)", topic: "Capture-recapture method" },
  { category: "Probability & Stats (Higher)", topic: "Histograms (frequency density & estimating frequencies)" },
  { category: "Probability & Stats (Higher)", topic: "Cumulative frequency graphs, quartiles, IQR & box plots" },
];

const ALEVEL_PURE_TOPICS: PresetTopic[] = [
  // Year 1 / AS Pure
  { category: "Pure Year 1", topic: "Proof: deduction, exhaustion & counter-example" },
  { category: "Pure Year 1", topic: "Indices & surds (rationalising & index laws)" },
  { category: "Pure Year 1", topic: "Quadratics, discriminant & completing the square" },
  { category: "Pure Year 1", topic: "Simultaneous equations & linear/quadratic inequalities" },
  { category: "Pure Year 1", topic: "Polynomials, factor theorem & algebraic division" },
  { category: "Pure Year 1", topic: "Graphs & transformations (cubic, quartic, reciprocal)" },
  { category: "Pure Year 1", topic: "Straight lines (parallel, perpendicular & modelling)" },
  { category: "Pure Year 1", topic: "Circles: equation, tangents, normals & chord bisectors" },
  { category: "Pure Year 1", topic: "Binomial expansion (positive integer powers)" },
  { category: "Pure Year 1", topic: "Trigonometric ratios, sine/cosine rules & identities (sin²θ + cos²θ = 1)" },
  { category: "Pure Year 1", topic: "Solving trigonometric equations in a given interval" },
  { category: "Pure Year 1", topic: "Vectors (2D): magnitude, direction & geometric problems" },
  { category: "Pure Year 1", topic: "Differentiation from first principles & polynomials" },
  { category: "Pure Year 1", topic: "Tangents, normals, stationary points & optimisation" },
  { category: "Pure Year 1", topic: "Integration: indefinite, definite & area under curves" },
  { category: "Pure Year 1", topic: "Exponentials (e^x) & logarithms (laws, equations & modelling)" },
  // Year 2 Pure
  { category: "Pure Year 2", topic: "Proof by contradiction" },
  { category: "Pure Year 2", topic: "Algebraic fractions & partial fractions" },
  { category: "Pure Year 2", topic: "Functions: modulus, domain/range, composite & inverse" },
  { category: "Pure Year 2", topic: "Arithmetic & geometric sequences and series (sigma notation)" },
  { category: "Pure Year 2", topic: "Binomial expansion for negative & fractional powers" },
  { category: "Pure Year 2", topic: "Radians, arc length, sector area & small angle approximations" },
  { category: "Pure Year 2", topic: "Reciprocal & inverse trig functions (sec, cosec, cot, arcsin, arccos, arctan)" },
  { category: "Pure Year 2", topic: "Addition formulae, double angle formulae & R cos(x ± α)" },
  { category: "Pure Year 2", topic: "Parametric equations (converting, sketching & calculus)" },
  { category: "Pure Year 2", topic: "Differentiation: chain, product, quotient rules, implicit & parametric" },
  { category: "Pure Year 2", topic: "Integration: substitution, by parts, partial fractions & trapezium rule" },
  { category: "Pure Year 2", topic: "Differential equations (separating variables & modelling)" },
  { category: "Pure Year 2", topic: "Numerical methods: change of sign, iteration & Newton-Raphson" },
  { category: "Pure Year 2", topic: "3D vectors & geometric applications" },
];

const ALEVEL_STATS_TOPICS: PresetTopic[] = [
  { category: "Statistics Year 1", topic: "Sampling methods & Large Data Set familiarisation" },
  { category: "Statistics Year 1", topic: "Measures of central tendency & spread (mean, SD, variance, IQR)" },
  { category: "Statistics Year 1", topic: "Data representation: histograms, box plots, outliers & cumulative frequency" },
  { category: "Statistics Year 1", topic: "Bivariate data: scatter diagrams, correlation & linear regression" },
  { category: "Statistics Year 1", topic: "Probability: Venn diagrams, tree diagrams & mutually exclusive/independent events" },
  { category: "Statistics Year 1", topic: "Discrete probability distributions & Binomial distribution B(n, p)" },
  { category: "Statistics Year 1", topic: "Hypothesis testing for Binomial proportion (1-tail & 2-tail)" },
  { category: "Statistics Year 2", topic: "Conditional probability & set notation" },
  { category: "Statistics Year 2", topic: "Normal distribution N(μ, σ²), standardisation (Z) & inverse normal" },
  { category: "Statistics Year 2", topic: "Normal approximation to the Binomial distribution" },
  { category: "Statistics Year 2", topic: "Hypothesis testing for the mean of a Normal distribution" },
  { category: "Statistics Year 2", topic: "Hypothesis testing for zero correlation (PMCC)" },
];

const ALEVEL_MECH_TOPICS: PresetTopic[] = [
  { category: "Mechanics Year 1", topic: "Modelling assumptions, SI units & vector/scalar quantities" },
  { category: "Mechanics Year 1", topic: "Kinematics: displacement-time & velocity-time graphs" },
  { category: "Mechanics Year 1", topic: "Constant acceleration formulae (SUVAT) & vertical motion under gravity" },
  { category: "Mechanics Year 1", topic: "Forces, equilibrium & Newton's laws of motion (F = ma)" },
  { category: "Mechanics Year 1", topic: "Connected particles: pulleys, lifts & tow-bars" },
  { category: "Mechanics Year 1", topic: "Variable acceleration using differentiation & integration (1D)" },
  { category: "Mechanics Year 2", topic: "Moments, equilibrium of rigid bodies & tilting" },
  { category: "Mechanics Year 2", topic: "Resolving forces & friction on horizontal & inclined planes (F ≤ μR)" },
  { category: "Mechanics Year 2", topic: "Projectiles: horizontal/vertical components, range & trajectory" },
  { category: "Mechanics Year 2", topic: "Static rigid bodies (ladders, rods & hinges)" },
  { category: "Mechanics Year 2", topic: "2D vectors in kinematics & variable acceleration with vectors" },
];

function getBoardSpecificAdditions(level: CurriculumLevel, board: ExamBoard): PresetTopic[] {
  const extras: PresetTopic[] = [];

  if (level === "GCSE_HIGHER") {
    if (board === "AQA") {
      extras.push({ category: "AQA Higher Focus", topic: "Matrices (2×2 transformations)" });
    } else if (board === "OCR") {
      extras.push({ category: "OCR Higher Focus", topic: "Growth & decay with financial maths multipliers" });
    } else if (board === "EDEXCEL") {
      extras.push({ category: "Edexcel Higher Focus", topic: "Turning points by completing the square & sketching" });
    }
  }

  if (level === "ALEVEL_PURE" || level === "ALEVEL_FULL") {
    if (board === "OCR_MEI") {
      extras.push({ category: "OCR MEI Focus", topic: "Small angle approximations & MEI proof styles" });
    }
  }

  if (level === "ALEVEL_STATS" || level === "ALEVEL_FULL") {
    if (board === "EDEXCEL") {
      extras.push({ category: "Edexcel Stats Focus", topic: "Edexcel Large Data Set (weather stations)" });
    } else if (board === "AQA") {
      extras.push({ category: "AQA Stats Focus", topic: "AQA Large Data Set (car emissions / transport)" });
    } else if (board === "OCR") {
      extras.push({ category: "OCR Stats Focus", topic: "OCR Large Data Set (local authority census data)" });
    } else if (board === "OCR_MEI") {
      extras.push({ category: "OCR MEI Stats Focus", topic: "MEI Large Data Set (world countries / CIA data)" });
    }
  }

  return extras;
}

export function getPresetTopics(level: CurriculumLevel, board: ExamBoard): PresetTopic[] {
  if (level === "KS3") {
    return KS3_TOPICS;
  }
  if (level === "GCSE_FOUNDATION") {
    return GCSE_FOUNDATION_CORE;
  }
  if (level === "GCSE_HIGHER") {
    return [
      ...GCSE_FOUNDATION_CORE,
      ...GCSE_HIGHER_EXTRA,
      ...getBoardSpecificAdditions(level, board),
    ];
  }
  if (level === "ALEVEL_PURE") {
    return [...ALEVEL_PURE_TOPICS, ...getBoardSpecificAdditions(level, board)];
  }
  if (level === "ALEVEL_STATS") {
    return [...ALEVEL_STATS_TOPICS, ...getBoardSpecificAdditions(level, board)];
  }
  if (level === "ALEVEL_MECH") {
    return ALEVEL_MECH_TOPICS;
  }
  // ALEVEL_FULL
  return [
    ...ALEVEL_PURE_TOPICS,
    ...ALEVEL_STATS_TOPICS,
    ...ALEVEL_MECH_TOPICS,
    ...getBoardSpecificAdditions(level, board),
  ];
}
