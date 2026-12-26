/**
 * Spin & Win wheel geometry. Angles are degrees measured clockwise from 12 o'clock, where the
 * pointer sits. Slices are drawn the same size; the real odds are disclosed separately.
 */

export interface WheelSlice {
  id: string;
  label: string;
  /** #RRGGBB */
  color: string;
}

export function sliceAngle(count: number): number {
  return 360 / count;
}

function point(angle: number, radius: number, center: number): [number, number] {
  const radians = (angle * Math.PI) / 180;
  return [center + radius * Math.sin(radians), center - radius * Math.cos(radians)];
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** SVG path of slice `index` (slice 0 starts at the pointer and runs clockwise). */
export function slicePath(index: number, count: number, radius: number, center: number): string {
  const angle = sliceAngle(count);
  const [x1, y1] = point(index * angle, radius, center);
  const [x2, y2] = point((index + 1) * angle, radius, center);
  const largeArc = angle > 180 ? 1 : 0;
  return `M ${center} ${center} L ${round(x1)} ${round(y1)} A ${radius} ${radius} 0 ${largeArc} 1 ${round(x2)} ${round(y2)} Z`;
}

/** Where to draw a slice's label, rotated along the radius and never upside down. */
export function labelPlacement(
  index: number,
  count: number,
  radius: number,
  center: number,
): { x: number; y: number; rotate: number } {
  const middle = (index + 0.5) * sliceAngle(count);
  const [x, y] = point(middle, radius * 0.62, center);
  const rotate = middle <= 180 ? middle - 90 : middle + 90;
  return { x: round(x), y: round(y), rotate: round(rotate) };
}

/**
 * Clockwise wheel rotation that stops with the centre of slice `index` under the pointer, at least
 * `turns` full turns beyond `from` (so every spin visibly moves forward).
 */
export function rotationFor(
  index: number,
  count: number,
  from = 0,
  turns = 5,
  pointerAngle = 0,
): number {
  const target = (((pointerAngle - (index + 0.5) * sliceAngle(count)) % 360) + 360) % 360;
  const start = from + turns * 360;
  const offset = (((target - (start % 360)) % 360) + 360) % 360;
  return start + offset;
}

/** Point at `angle` degrees clockwise from 12 o'clock, `radius` from a centre at 0,0. */
export function pointAt(angle: number, radius: number): [number, number] {
  const radians = (angle * Math.PI) / 180;
  return [round(radius * Math.sin(radians)), round(-radius * Math.cos(radians))];
}

/** Slice `index` of `count` around a centre at 0,0 (slice 0 starts at 12 o'clock). */
export function wedgePath(index: number, count: number, radius: number): string {
  const angle = sliceAngle(count);
  const [x1, y1] = pointAt(index * angle, radius);
  const [x2, y2] = pointAt((index + 1) * angle, radius);
  return `M 0 0 L ${x1} ${y1} A ${radius} ${radius} 0 ${angle > 180 ? 1 : 0} 1 ${x2} ${y2} Z`;
}

export function circlePath(x: number, y: number, r: number): string {
  return `M ${round(x - r)} ${round(y)} a ${r} ${r} 0 1 0 ${round(2 * r)} 0 a ${r} ${r} 0 1 0 ${round(-2 * r)} 0 Z`;
}

/** White or ink text, whichever reads better on the slice colour (WCAG relative luminance). */
export function labelColor(hex: string): '#ffffff' | '#1b1729' {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  const contrastWithInk = (luminance + 0.05) / 0.0617;
  return contrastWithWhite >= contrastWithInk ? '#ffffff' : '#1b1729';
}
