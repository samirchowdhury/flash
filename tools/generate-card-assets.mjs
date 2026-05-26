import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const outputDir = join(root, "assets", "cards");
const ranks = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
const suits = {
  C: { symbol: "♣", color: "#000000", name: "clubs" },
  D: { symbol: "♦", color: "#d00000", name: "diamonds" },
  H: { symbol: "♥", color: "#d00000", name: "hearts" },
  S: { symbol: "♠", color: "#000000", name: "spades" }
};

const pipLayouts = {
  "2": [[36, 28], [36, 68]],
  "3": [[36, 22], [36, 48], [36, 74]],
  "4": [[24, 26], [48, 26], [24, 70], [48, 70]],
  "5": [[24, 24], [48, 24], [36, 48], [24, 72], [48, 72]],
  "6": [[24, 22], [48, 22], [24, 48], [48, 48], [24, 74], [48, 74]],
  "7": [[24, 20], [48, 20], [36, 34], [24, 48], [48, 48], [24, 76], [48, 76]],
  "8": [[24, 18], [48, 18], [36, 32], [24, 46], [48, 46], [36, 60], [24, 78], [48, 78]],
  "9": [[24, 17], [48, 17], [24, 34], [48, 34], [36, 48], [24, 62], [48, 62], [24, 79], [48, 79]],
  T: [[24, 16], [48, 16], [36, 28], [24, 39], [48, 39], [24, 57], [48, 57], [36, 68], [24, 80], [48, 80]]
};

await mkdir(outputDir, { recursive: true });

for (const rank of ranks) {
  for (const [suit, suitInfo] of Object.entries(suits)) {
    await writeFile(join(outputDir, `${rank}${suit}.svg`), cardSvg(rank, suitInfo), "utf8");
  }
}

await writeFile(join(outputDir, "back.svg"), backSvg(), "utf8");

function cardSvg(rank, suit) {
  const rankLabel = rank === "T" ? "10" : rank;
  const center = pipLayouts[rank]
    ? pipLayouts[rank].map(([x, y]) => pip(suit, x, y)).join("\n  ")
    : face(rank, suit);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="72" height="96" viewBox="0 0 72 96" role="img" aria-label="${rankLabel} of ${suit.name}">
  <rect x="1" y="1" width="70" height="94" rx="4" fill="#ffffff" stroke="#111111" stroke-width="2"/>
  <rect x="4" y="4" width="64" height="88" rx="2" fill="none" stroke="#d8d8d8" stroke-width="1"/>
  <g fill="${suit.color}" font-family="Arial, 'MS Sans Serif', sans-serif" font-weight="700">
    <text x="11" y="14" text-anchor="middle" font-size="${rankLabel === "10" ? 10 : 13}">${rankLabel}</text>
    <text x="11" y="25" text-anchor="middle" font-size="13">${suit.symbol}</text>
    <g transform="rotate(180 36 48)">
      <text x="11" y="14" text-anchor="middle" font-size="${rankLabel === "10" ? 10 : 13}">${rankLabel}</text>
      <text x="11" y="25" text-anchor="middle" font-size="13">${suit.symbol}</text>
    </g>
  </g>
  ${center}
</svg>
`;
}

function backSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="72" height="96" viewBox="0 0 72 96" role="img" aria-label="Hidden card">
  <rect x="1" y="1" width="70" height="94" rx="4" fill="#ffffff" stroke="#111111" stroke-width="2"/>
  <rect x="5" y="5" width="62" height="86" rx="2" fill="#102d88"/>
  <path d="M5 17h62M5 29h62M5 41h62M5 53h62M5 65h62M5 77h62M17 5v86M29 5v86M41 5v86M53 5v86" stroke="#06184d" stroke-width="5"/>
  <path d="M5 17h62M5 29h62M5 41h62M5 53h62M5 65h62M5 77h62M17 5v86M29 5v86M41 5v86M53 5v86" stroke="#3561d8" stroke-width="2"/>
  <rect x="12" y="16" width="48" height="64" rx="2" fill="none" stroke="#ffffff" stroke-width="2"/>
  <rect x="17" y="21" width="38" height="54" rx="1" fill="none" stroke="#9fb7ff" stroke-width="1"/>
  <text x="36" y="53" text-anchor="middle" font-family="Arial, 'MS Sans Serif', sans-serif" font-size="10" font-weight="700" fill="#ffffff">FLASH</text>
</svg>
`;
}

function pip(suit, x, y) {
  return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="Arial, 'MS Sans Serif', sans-serif" font-size="18" font-weight="700" fill="${suit.color}">${suit.symbol}</text>`;
}

function face(rank, suit) {
  const label = rank === "A" ? "A" : rank;
  const smallSuit = `<text x="36" y="64" text-anchor="middle" font-family="Arial, 'MS Sans Serif', sans-serif" font-size="22" font-weight="700" fill="${suit.color}">${suit.symbol}</text>`;
  const bust = rank === "A"
    ? `<text x="36" y="52" text-anchor="middle" font-family="Arial, 'MS Sans Serif', sans-serif" font-size="34" font-weight="700" fill="${suit.color}">A</text>`
    : `<rect x="23" y="29" width="26" height="28" fill="#d8d8d8" stroke="${suit.color}" stroke-width="2"/>
       <text x="36" y="50" text-anchor="middle" font-family="Arial, 'MS Sans Serif', sans-serif" font-size="22" font-weight="700" fill="${suit.color}">${label}</text>`;

  return `${bust}\n  ${smallSuit}`;
}
