export const vertex: string;
export const fragment: string;
export function accountView(index: number, count: number): number;
export function geometry(): Float32Array;
export function pose(position: number, elapsed: number): number[];
export function flight(from: number, to: number, velocity?: number, tour?: boolean): {
  duration: number;
  sample(t: number): [number, number];
};
