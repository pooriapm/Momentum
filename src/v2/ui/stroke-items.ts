export type StrokeState = 'done' | 'now' | 'next'

export interface Stroke {
  state: StrokeState
  tall?: boolean
}

export function strokesFor(done: number, total: number): Stroke[] {
  return Array.from({ length: Math.max(0, total) }, (_, index) => ({ state: index < done ? 'done' : 'next' }))
}
