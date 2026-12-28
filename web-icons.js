const P = {
  mine: "M7 12q9-7 18 0l-2 2q-4-3-6-3l-1 1 7 13-3 2-7-13-2 1q-2 2-3 6l-3-1q0-6 2-8z",
  shop: "M9 12h14l2 14H7zM12 12a4 5 0 0 1 8 0h-2a2 3 0 0 0-4 0z",
  friends: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm10 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM4 25q1-8 8-8t8 8zm17 0q0-5-2-7 8-2 9 7z",
  ads: "M11 8l14 8-14 8z",
  tasks: "M7 17l3-3 5 4 8-9 3 3-11 12z",
  cash: "M6 10h18v4h2v12H6zm14 8v4h6v-4z",
  gh: "M18 4L8 18h7l-2 10 11-15h-7z",
  energy: "M10 8h12l5 7-11 13L5 15z",
  notcoin: "M18 4a14 14 0 1 0 0 28 14 14 0 0 0 0-28zm-7 8h14v3H11zm0 7h14v3H11z",
  gram: "M18 3l13 8-13 22L5 11zm0 5L10 12l8 14 8-14z"
};
export const icon = (n, size = 34) => {
  const p = P[n] || P.energy;
  return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" role="img" aria-label="${n}"><defs>
    <linearGradient id="tile-${n}" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#dbfce8"/><stop offset=".34" stop-color="#60f29a"/><stop offset=".72" stop-color="#25c967"/><stop offset="1" stop-color="#139c4a"/></linearGradient>
    <linearGradient id="shine-${n}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffffff" stop-opacity=".72"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
    <filter id="shadow-${n}" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="1.5" flood-color="#129245" flood-opacity=".45"/></filter>
  </defs><rect x="1" y="1" width="34" height="34" rx="11" fill="#129446" opacity=".35"/><rect x="1" y="0" width="34" height="33" rx="10" fill="url(#tile-${n})" stroke="#dbfce8" stroke-width="1.2"/><path d="M4 9Q18 -1 32 8L30 13Q18 7 5 14Z" fill="url(#shine-${n})"/><path d="${p}" transform="translate(3 2)" fill="#ffffff" stroke="#e7fdf0" stroke-width=".7" filter="url(#shadow-${n})"/><path d="M4 29Q18 34 32 28" fill="none" stroke="#ffffff" stroke-opacity=".32" stroke-width="1.2"/></svg>`;
};
