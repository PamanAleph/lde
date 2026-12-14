/** Question bank for the seed: every wrong option carries a misconception tag. */

export type BankOption = { text: string; tag: string | null };
export type BankQuestion = {
  id: string;
  subtopicId: string;
  difficulty: 1 | 2 | 3;
  text: string;
  hint: string;
  explanation: string;
  /** First is the keyed answer, the rest are wrong. */
  options: BankOption[];
};

export const TOPICS = [
  { id: "t_frac", name: "Pecahan", weight: 1.2 },
  { id: "t_neg", name: "Bilangan bulat negatif", weight: 1.0 },
  { id: "t_lin", name: "Persamaan linear satu variabel", weight: 1.1 },
];

export const SUBTOPICS = [
  { id: "st_frac_1", topicId: "t_frac", name: "Penjumlahan dan pengurangan pecahan" },
  { id: "st_frac_2", topicId: "t_frac", name: "Perkalian dan pembagian pecahan" },
  { id: "st_frac_3", topicId: "t_frac", name: "Menyederhanakan dan membandingkan pecahan" },
  { id: "st_neg_1", topicId: "t_neg", name: "Penjumlahan dan pengurangan bilangan bulat" },
  { id: "st_neg_2", topicId: "t_neg", name: "Perkalian dan pembagian bilangan bulat" },
  { id: "st_neg_3", topicId: "t_neg", name: "Urutan dan garis bilangan" },
  { id: "st_lin_1", topicId: "t_lin", name: "Persamaan satu langkah" },
  { id: "st_lin_2", topicId: "t_lin", name: "Persamaan dua langkah" },
  { id: "st_lin_3", topicId: "t_lin", name: "Persamaan dengan kurung dan dua ruas" },
];

const TAG_ROWS: [string, string, string, string][] = [
  ["frac_add_across", "t_frac", "Menghitung pembilang dan penyebut secara terpisah", "Penyebut harus disamakan dulu, bukan ikut dijumlahkan."],
  ["frac_no_common_denom", "t_frac", "Lupa menyesuaikan pembilang saat menyamakan penyebut", "Saat penyebut diubah, pembilang harus dikali angka yang sama."],
  ["frac_denom_add", "t_frac", "Menjumlahkan penyebut saat seharusnya mengalikan", "Penyebut hasil kali adalah hasil kali kedua penyebut."],
  ["frac_mul_cross", "t_frac", "Mengalikan silang pada perkalian pecahan", "Perkalian pecahan: pembilang kali pembilang, penyebut kali penyebut."],
  ["frac_div_no_flip", "t_frac", "Tidak membalik pecahan pembagi", "Membagi pecahan sama dengan mengalikan kebalikannya."],
  ["frac_partial_simplify", "t_frac", "Berhenti menyederhanakan terlalu cepat", "Bagi terus sampai tidak ada faktor bersama."],
  ["frac_subtract_same", "t_frac", "Mengurangkan angka yang sama untuk menyederhanakan", "Menyederhanakan dilakukan dengan membagi, bukan mengurangkan."],
  ["frac_bigger_denom", "t_frac", "Menganggap penyebut besar berarti pecahan besar", "Untuk pembilang sama, penyebut besar berarti bagiannya lebih kecil."],
  ["neg_sign_drop", "t_neg", "Menghilangkan tanda negatif", "Tanda bilangan harus ikut dibawa sampai hasil akhir."],
  ["neg_double_minus", "t_neg", "Keliru pada pengurangan bilangan negatif", "Mengurangi bilangan negatif sama dengan menambah lawannya."],
  ["neg_add_abs", "t_neg", "Menjumlahkan angkanya tanpa melihat tanda", "Tentukan arah setiap bilangan di garis bilangan."],
  ["neg_product_sign", "t_neg", "Keliru menentukan tanda hasil kali atau bagi", "Tanda sama menghasilkan positif, tanda beda menghasilkan negatif."],
  ["neg_mul_as_add", "t_neg", "Menukar operasi kali atau bagi dengan tambah", "Perhatikan operasi yang diminta soal."],
  ["neg_bigger_abs", "t_neg", "Menganggap angka besar selalu bernilai besar", "Di garis bilangan, makin ke kiri makin kecil."],
  ["neg_line_direction", "t_neg", "Terbalik arah di garis bilangan", "Naik berarti ke kanan, turun berarti ke kiri."],
  ["neg_magnitude_add", "t_neg", "Menambah besaran saat mengurangi", "Cek arah gerak di garis bilangan."],
  ["lin_move_no_flip", "t_lin", "Pindah ruas tanpa mengubah operasi", "Saat pindah ruas, operasinya dibalik."],
  ["lin_wrong_inverse", "t_lin", "Memakai operasi kebalikan yang keliru", "Lawan kali adalah bagi, lawan tambah adalah kurang."],
  ["lin_sign_drop", "t_lin", "Kehilangan tanda saat menghitung", "Periksa tanda setiap suku."],
  ["lin_subtract_coeff", "t_lin", "Mengurangi koefisien, bukan membagi", "Koefisien dihilangkan dengan pembagian."],
  ["lin_forget_divide", "t_lin", "Lupa membagi dengan koefisien", "Langkah terakhir: bagi dengan koefisien x."],
  ["lin_divide_one_side", "t_lin", "Membagi hanya sebagian ruas", "Semua suku di kedua ruas harus dibagi."],
  ["lin_distribute_partial", "t_lin", "Kurung hanya dikalikan ke suku pertama", "Kalikan setiap suku di dalam kurung."],
];

export const MISCONCEPTIONS = TAG_ROWS.map(([code, topicId, label, explanation]) => ({
  id: `mc_${code}`,
  topicId,
  code,
  label,
  explanation,
}));

export const EXPECTED_SEC = [30, 42, 55];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** Reduced fraction. */
function red(n: number, d: number): string {
  const g = gcd(n, d) || 1;
  const sign = d < 0 ? -1 : 1;
  const [x, y] = [(sign * n) / g, (sign * d) / g];
  return y === 1 ? String(x) : `${x}/${y}`;
}
const raw = (n: number, d: number) => (d === 1 ? String(n) : `${n}/${d}`);
const value = (s: string) => {
  const [n, d] = s.replace("x = ", "").split("/");
  return Number(n) / Number(d ?? 1);
};

type Draft = Omit<BankQuestion, "id" | "subtopicId" | "options"> & { key: string; wrong: [string, string][] };

/** Drops distractors that repeat a value and fills up with near misses of the same tags. */
function options(key: string, wrong: [string, string][]): BankOption[] {
  const seen = new Set([String(value(key))]);
  const out: BankOption[] = [{ text: key, tag: null }];
  for (const [text, tag] of wrong) {
    let candidate = text;
    let step = 1;
    while (seen.has(String(value(candidate)))) {
      const shifted = value(key) + step++;
      candidate = `${key.startsWith("x = ") ? "x = " : ""}${Number.isInteger(shifted) ? shifted : red(Math.round(shifted * 60), 60)}`;
    }
    seen.add(String(value(candidate)));
    out.push({ text: candidate, tag });
  }
  return out;
}

const HINT = {
  add: "Samakan penyebutnya terlebih dahulu.",
  mul: "Ingat aturan kali dan bagi pecahan.",
  simple: "Cari faktor bersama terbesar.",
  neg: "Bayangkan garis bilangan.",
  sign: "Tentukan tanda hasilnya dulu.",
  lin: "Lakukan operasi yang sama pada kedua ruas.",
};

function fracSum(a: number, b: number, c: number, d: number, difficulty: 1 | 2 | 3, minus = false): Draft {
  const s = minus ? -1 : 1;
  return {
    difficulty,
    text: `Hasil dari ${a}/${b} ${minus ? "-" : "+"} ${c}/${d} adalah ...`,
    hint: HINT.add,
    explanation: `Samakan penyebut menjadi ${b * d}, lalu hitung pembilangnya.`,
    key: red(a * d + s * c * b, b * d),
    wrong: [
      [raw(a + s * c, minus ? Math.abs(b - d) || b + d : b + d), "frac_add_across"],
      [raw(a + s * c, b * d), "frac_no_common_denom"],
      [raw(a * d + s * c * b, b + d), "frac_denom_add"],
    ],
  };
}

function fracMul(a: number, b: number, c: number, d: number, difficulty: 1 | 2 | 3): Draft {
  return {
    difficulty,
    text: `Hasil dari ${a}/${b} x ${c}/${d} adalah ...`,
    hint: HINT.mul,
    explanation: "Kalikan pembilang dengan pembilang dan penyebut dengan penyebut.",
    key: red(a * c, b * d),
    wrong: [
      [red(a * d, b * c), "frac_mul_cross"],
      [raw(a + c, b + d), "frac_add_across"],
      [raw(a * c, b + d), "frac_denom_add"],
    ],
  };
}

function fracDiv(a: number, b: number, c: number, d: number, difficulty: 1 | 2 | 3): Draft {
  return {
    difficulty,
    text: `Hasil dari ${a}/${b} : ${c}/${d} adalah ...`,
    hint: HINT.mul,
    explanation: "Balik pecahan pembagi, lalu kalikan.",
    key: red(a * d, b * c),
    wrong: [
      [red(a * c, b * d), "frac_div_no_flip"],
      [red(b * c, a * d), "frac_mul_cross"],
      [raw(a + c, b + d), "frac_add_across"],
    ],
  };
}

function fracSimplify(n: number, d: number, k: number, difficulty: 1 | 2 | 3): Draft {
  const g = gcd(n, d);
  const small = [2, 3, 5].find((p) => g % p === 0 && g !== p);
  return {
    difficulty,
    text: `Bentuk paling sederhana dari ${n}/${d} adalah ...`,
    hint: HINT.simple,
    explanation: `Bagi pembilang dan penyebut dengan ${g}.`,
    key: red(n, d),
    wrong: [
      // A half-simplified fraction has the same value, so it is written over a slightly wrong numerator.
      [raw(small ? n / small : n / g + 1, small ? d / small + 1 : d / g), "frac_partial_simplify"],
      [raw(n - k, d - k), "frac_subtract_same"],
      [red(d, n), "frac_bigger_denom"],
    ],
  };
}

const sg = (n: number) => (n < 0 ? `(${n})` : String(n));

function negSum(a: number, b: number, difficulty: 1 | 2 | 3, minus = false): Draft {
  const r = minus ? a - b : a + b;
  return {
    difficulty,
    text: `Hasil dari ${a} ${minus ? "-" : "+"} ${sg(b)} adalah ...`,
    hint: HINT.neg,
    explanation: `Hasilnya ${r}.`,
    key: String(r),
    wrong: [
      [String(Math.abs(r) === r ? -r : Math.abs(r)), "neg_sign_drop"],
      [String(minus ? a + b : a - b), "neg_double_minus"],
      [String(Math.abs(a) + Math.abs(b)), "neg_add_abs"],
    ],
  };
}

function negMul(a: number, b: number, difficulty: 1 | 2 | 3, divide = false): Draft {
  const r = divide ? a / b : a * b;
  return {
    difficulty,
    text: `Hasil dari ${sg(a)} ${divide ? ":" : "x"} ${sg(b)} adalah ...`,
    hint: HINT.sign,
    explanation: `Tanda dan angkanya memberi hasil ${r}.`,
    key: String(r),
    wrong: [
      [String(-r), "neg_product_sign"],
      [String(a + b), "neg_mul_as_add"],
      [String(Math.abs(a) + Math.abs(b)), "neg_add_abs"],
    ],
  };
}

function negOrder(values: number[], largest: boolean, difficulty: 1 | 2 | 3): Draft {
  const sorted = [...values].sort((x, y) => x - y);
  const key = largest ? sorted[sorted.length - 1] : sorted[0];
  const byAbs = [...values].sort((x, y) => Math.abs(y) - Math.abs(x));
  const rest = values.filter((v) => v !== key);
  const trap = byAbs[0] !== key ? byAbs[0] : byAbs[1];
  const others = rest.filter((v) => v !== trap);
  return {
    difficulty,
    text: `Bilangan ${largest ? "terbesar" : "terkecil"} di antara ${values.join(", ")} adalah ...`,
    hint: HINT.neg,
    explanation: `Di garis bilangan, jawabannya ${key}.`,
    key: String(key),
    wrong: [
      [String(trap), "neg_bigger_abs"],
      [String(others[0]), "neg_line_direction"],
      [String(others[1]), "neg_sign_drop"],
    ],
  };
}

function negStory(start: number, change: number, difficulty: 1 | 2 | 3): Draft {
  const r = start + change;
  return {
    difficulty,
    text: `Suhu mula-mula ${start} derajat, lalu ${change < 0 ? "turun" : "naik"} ${Math.abs(change)} derajat. Suhu sekarang ...`,
    hint: HINT.neg,
    explanation: `Suhu akhirnya ${r} derajat.`,
    key: String(r),
    wrong: [
      [String(start - change), "neg_line_direction"],
      [String(-r), "neg_sign_drop"],
      [String(Math.abs(start) + Math.abs(change)), "neg_add_abs"],
    ],
  };
}

const x = (n: number, d = 1) => `x = ${red(n, d)}`;

function lin(text: string, difficulty: 1 | 2 | 3, key: string, wrong: [string, string][]): Draft {
  return {
    difficulty,
    text,
    hint: HINT.lin,
    explanation: `Selesaikan langkah demi langkah sehingga ${key}.`,
    key,
    wrong,
  };
}

const linAdd = (a: number, b: number, d: 1 | 2 | 3) =>
  lin(`Nilai x yang memenuhi x + ${a} = ${b} adalah ...`, d, x(b - a), [
    [x(b + a), "lin_move_no_flip"],
    [x(b * a), "lin_wrong_inverse"],
    [x(a - b), "lin_sign_drop"],
  ]);

const linTimes = (a: number, b: number, d: 1 | 2 | 3) =>
  lin(`Nilai x yang memenuhi ${a}x = ${b} adalah ...`, d, x(b, a), [
    [x(b - a), "lin_subtract_coeff"],
    [x(b * a), "lin_wrong_inverse"],
    [x(b), "lin_forget_divide"],
  ]);

/** ax + b = c */
const linTwo = (a: number, b: number, c: number, d: 1 | 2 | 3) =>
  lin(`Nilai x yang memenuhi ${a}x ${b < 0 ? "-" : "+"} ${Math.abs(b)} = ${c} adalah ...`, d, x(c - b, a), [
    [x(c + b, a), "lin_move_no_flip"],
    [x(c - b), "lin_forget_divide"],
    [x(c - b * a, a), "lin_divide_one_side"],
  ]);

/** a(x + b) = c */
const linBracket = (a: number, b: number, c: number, d: 1 | 2 | 3) =>
  lin(`Nilai x yang memenuhi ${a}(x ${b < 0 ? "-" : "+"} ${Math.abs(b)}) = ${c} adalah ...`, d, x(c - a * b, a), [
    [x(c - b, a), "lin_distribute_partial"],
    [x(c + a * b, a), "lin_move_no_flip"],
    [x(c - a * b), "lin_forget_divide"],
  ]);

/** ax + b = cx + e */
const linBoth = (a: number, b: number, c: number, e: number, d: 1 | 2 | 3) =>
  lin(`Nilai x yang memenuhi ${a}x + ${b} = ${c}x + ${e} adalah ...`, d, x(e - b, a - c), [
    [x(e - b, a + c), "lin_move_no_flip"],
    [x(e + b, a - c), "lin_sign_drop"],
    [x(e - b), "lin_forget_divide"],
  ]);

const LONG_STORY =
  "Pada hari Sabtu pagi, Ibu Wulan yang sedang menyiapkan acara arisan keluarga besar di rumahnya pergi ke pasar " +
  "dekat alun-alun untuk membeli beberapa bungkus kue basah dengan harga yang sama untuk setiap bungkusnya, lalu " +
  "karena jaraknya cukup jauh dan barang bawaannya lumayan banyak, ia pulang naik becak dengan ongkos yang sudah " +
  "disepakati sebelumnya sebesar tujuh ribu rupiah. Sesampainya di rumah, ia menghitung kembali seluruh uang yang " +
  "sudah dikeluarkan untuk membeli lima bungkus kue tersebut ditambah ongkos becak, dan ternyata jumlah seluruhnya " +
  "adalah tiga puluh dua ribu rupiah, tanpa ada potongan harga, biaya parkir, maupun uang tambahan lain yang perlu " +
  "diperhitungkan. Jika harga satu bungkus kue dinyatakan sebagai x dalam ribuan rupiah, berapakah nilai x?";

// Order within a subtopic matters: ids are <subtopic>_<n>, and the exams pick from them.
const DRAFTS: Record<string, Draft[]> = {
  st_frac_1: [
    fracSum(1, 2, 1, 3, 1),
    fracSum(1, 4, 2, 5, 1),
    fracSum(2, 3, 1, 5, 2),
    fracSum(3, 4, 1, 6, 2, true),
    fracSum(5, 6, 3, 8, 3, true),
    fracSum(3, 7, 2, 5, 3),
    fracSum(1, 5, 1, 6, 1),
    fracSum(4, 5, 2, 7, 2, true),
    fracSum(2, 9, 3, 4, 2),
  ],
  st_frac_2: [
    fracMul(2, 3, 4, 5, 2),
    fracDiv(3, 4, 2, 5, 3),
    fracMul(1, 3, 2, 7, 1),
    fracMul(3, 5, 4, 7, 2),
    fracDiv(2, 3, 5, 7, 2),
    fracMul(5, 8, 2, 3, 3),
    fracDiv(1, 2, 3, 4, 1),
    fracDiv(5, 6, 2, 9, 3),
  ],
  st_frac_3: [
    fracSimplify(12, 18, 4, 1),
    fracSimplify(36, 48, 5, 3),
    fracSimplify(16, 24, 3, 2),
    fracSimplify(45, 60, 7, 2),
    fracSimplify(18, 27, 5, 1),
    fracSimplify(42, 56, 9, 3),
    fracSimplify(30, 45, 8, 2),
  ],
  st_neg_1: [
    negSum(-7, 3, 1),
    negSum(5, -9, 2),
    negSum(-4, -8, 2, true),
    negSum(-15, 27, 3),
    negSum(-23, -19, 3, true),
    negSum(12, -30, 1),
    negSum(-6, 14, 2, true),
    negSum(18, -25, 3, true),
    // Planted: the key is wrong (-3 - 5 is -8), so strong students are marked wrong.
    {
      difficulty: 1,
      text: "Hasil dari -3 - 5 adalah ...",
      hint: HINT.neg,
      explanation: "Kunci ini sengaja keliru untuk demo.",
      key: "-2",
      wrong: [
        ["-8", "neg_magnitude_add"],
        ["2", "neg_sign_drop"],
        ["8", "neg_add_abs"],
      ],
    },
  ],
  st_neg_2: [
    negMul(-4, -6, 2),
    negMul(7, -8, 2),
    negMul(-72, 9, 3, true),
    negMul(-13, -7, 3),
    negMul(-5, 3, 1),
    negMul(-96, -12, 3, true),
    negMul(-9, -4, 2),
    negMul(48, -6, 1, true),
  ],
  st_neg_3: [
    negOrder([-12, -3, 1, -20], true, 1),
    negOrder([-5, -17, 4, -2], false, 2),
    negStory(-4, 11, 2),
    negStory(3, -12, 3),
    negOrder([-31, -13, -3, 2], true, 3),
    negStory(-9, -6, 2),
    negOrder([-8, 0, -25, 6], false, 1),
  ],
  st_lin_1: [
    linAdd(5, 12, 1),
    linAdd(9, 4, 2),
    linTimes(4, 28, 1),
    linTimes(6, 45, 3),
    linAdd(14, 31, 2),
    linTimes(8, 52, 2),
    linAdd(27, 13, 3),
    linTimes(5, 65, 1),
  ],
  st_lin_2: [
    linTwo(3, 4, 19, 1),
    linTwo(5, -7, 23, 2),
    linTwo(4, 9, 37, 2),
    linTwo(7, -5, 44, 3),
    lin(LONG_STORY, 2, x(5), [
      [x(39, 5), "lin_move_no_flip"],
      [x(25), "lin_forget_divide"],
      [x(-3, 5), "lin_divide_one_side"],
    ]),
    linTwo(6, 11, 47, 2),
    linTwo(9, -8, 55, 3),
    linTwo(2, 15, 41, 1),
  ],
  st_lin_3: [
    linBracket(3, 4, 27, 2),
    linBracket(5, -2, 35, 3),
    linBoth(7, 3, 4, 18, 3),
    linBracket(2, 6, 28, 1),
    linBoth(9, 5, 2, 40, 2),
    linBracket(4, -3, 32, 2),
    linBoth(8, 7, 5, 31, 3),
  ],
};

export const BANK: BankQuestion[] = SUBTOPICS.flatMap((st) =>
  DRAFTS[st.id].map(({ key, wrong, ...q }, i) => ({
    ...q,
    id: `q_${st.id.slice(3)}_${i + 1}`,
    subtopicId: st.id,
    options: options(key, wrong),
  })),
);

export const EXAMS = [
  {
    id: "ex_frac_1",
    title: "Latihan pecahan",
    topicId: "t_frac",
    // Difficulty 1,1,1 / 2,2,2,2 / 3,3,3
    questionIds: [
      "q_frac_1_1",
      "q_frac_1_3",
      "q_frac_2_1",
      "q_frac_3_1",
      "q_frac_1_4",
      "q_frac_1_5",
      "q_frac_1_2",
      "q_frac_3_3",
      "q_frac_2_2",
      "q_frac_1_6",
    ],
  },
  {
    id: "ex_neg_1",
    title: "Latihan bilangan bulat negatif",
    topicId: "t_neg",
    // Planted wrong key is q_neg_1_9 (easy). Difficulty 1,1 / 2,2,2,2 / 3,3,3,3
    questionIds: [
      "q_neg_1_1",
      "q_neg_1_2",
      "q_neg_1_4",
      "q_neg_1_9",
      "q_neg_1_3",
      "q_neg_2_3",
      "q_neg_2_1",
      "q_neg_2_4",
      "q_neg_3_3",
      "q_neg_3_4",
    ],
  },
  {
    id: "ex_lin_1",
    title: "Latihan persamaan linear",
    topicId: "t_lin",
    // Planted long text is q_lin_2_5. Difficulty 1,1,1 / 2,2,2,2 / 3,3,3
    questionIds: [
      "q_lin_1_1",
      "q_lin_2_2",
      "q_lin_2_4",
      "q_lin_2_1",
      "q_lin_2_5",
      "q_lin_1_2",
      "q_lin_3_2",
      "q_lin_1_3",
      "q_lin_2_3",
      "q_lin_3_3",
    ],
  },
];

export const WRONG_KEY_QUESTION = "q_neg_1_9";
export const LONG_QUESTION = "q_lin_2_5";
