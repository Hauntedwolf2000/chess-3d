// a1 sits at the near-left corner from White's side.
export const squareToXZ = (square) => [
  square.charCodeAt(0) - 97 - 3.5,
  3.5 - (Number(square[1]) - 1),
];
