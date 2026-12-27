/**
 * How much of a scratch card has been scratched, tracked on a coarse grid of cells rather than by
 * reading pixels back from the canvas: cheap on low-end phones, and the same with or without a
 * canvas (tests, very old browsers).
 */
export interface ScratchGrid {
  cols: number;
  rows: number;
  /** 1 where the cell's centre has been scratched. */
  cells: Uint8Array;
}

export interface Point {
  x: number;
  y: number;
}

export function createScratchGrid(cols = 24, rows = 18): ScratchGrid {
  return { cols, rows, cells: new Uint8Array(cols * rows) };
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t =
    length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Marks every cell whose centre lies within `radius` of the stroke from `from` to `to`. All values
 * are in the card's own units (0…width, 0…height).
 */
export function markStroke(
  grid: ScratchGrid,
  width: number,
  height: number,
  from: Point,
  to: Point,
  radius: number,
): void {
  if (width <= 0 || height <= 0) return;
  const cellWidth = width / grid.cols;
  const cellHeight = height / grid.rows;
  const left = Math.max(0, Math.floor((Math.min(from.x, to.x) - radius) / cellWidth));
  const right = Math.min(grid.cols - 1, Math.floor((Math.max(from.x, to.x) + radius) / cellWidth));
  const top = Math.max(0, Math.floor((Math.min(from.y, to.y) - radius) / cellHeight));
  const bottom = Math.min(
    grid.rows - 1,
    Math.floor((Math.max(from.y, to.y) + radius) / cellHeight),
  );
  for (let row = top; row <= bottom; row += 1) {
    for (let col = left; col <= right; col += 1) {
      const centre = { x: (col + 0.5) * cellWidth, y: (row + 0.5) * cellHeight };
      if (distanceToSegment(centre, from, to) <= radius) grid.cells[row * grid.cols + col] = 1;
    }
  }
}

/** The scratched share of the card, 0…1. */
export function scratchedShare(grid: ScratchGrid): number {
  let scratched = 0;
  for (const cell of grid.cells) scratched += cell;
  return grid.cells.length === 0 ? 0 : scratched / grid.cells.length;
}

/** The centre of every scratched cell, to scratch them again after the card is redrawn. */
export function scratchedCentres(grid: ScratchGrid, width: number, height: number): Point[] {
  const centres: Point[] = [];
  grid.cells.forEach((cell, index) => {
    if (cell === 0) return;
    const col = index % grid.cols;
    const row = Math.floor(index / grid.cols);
    centres.push({
      x: ((col + 0.5) * width) / grid.cols,
      y: ((row + 0.5) * height) / grid.rows,
    });
  });
  return centres;
}

/** A prize or label that fits the card: long names get a smaller size. */
export function faceTitleSize(title: string, base = 34): number {
  if (title.length > 40) return Math.round(base * 0.62);
  if (title.length > 24) return Math.round(base * 0.78);
  return base;
}
