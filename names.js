"use strict";
/* Names the computer players use. About two thirds are Malawian. */
const MALAWI = ["Chikondi", "Thandiwe", "Kondwani", "Mphatso", "Limbani", "Tadala", "Yankho", "Chisomo", "Dalitso", "Tiyamike",
  "Madalitso", "Takondwa", "Wongani", "Temwa", "Pemphero", "Atupele", "Lusayo", "Mayamiko", "Chimwemwe", "Tawonga",
  "Ulemu", "Kumbukani", "Fatsani", "Yamikani", "Thokozani", "Khumbo", "Suzgo", "Tamanda", "Alinafe", "Chifundo",
  "Mwayi", "Sangwani", "Lonjezo", "Pilirani", "Zikomo", "Upile", "Hastings", "Memory", "Gift", "Precious"];
const WORLD = ["Amara", "Kwame", "Zuri", "Tunde", "Ngozi", "Amina", "Baraka", "Neema", "Sipho", "Yuki", "Priya", "Arjun",
  "Mei", "Mateo", "Sofia", "Lars", "Chen", "Omar", "Fatima", "Lucas", "Ines", "Diego", "Aisha", "Ivan", "Nia", "Kofi"];

/* A random name that is not already in `taken` */
function botName(taken) {
  for (;;) {
    const list = Math.random() < 0.65 ? MALAWI : WORLD;
    const name = list[Math.floor(Math.random() * list.length)];
    if (!taken.has(name)) return name;
  }
}
module.exports = { botName };
