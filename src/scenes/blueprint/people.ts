/** The fitter: hard hat, tool belt, drawn to match the dioramas. Origin between the feet, faces right, about 50 tall. */
import { circ, line, path, rect } from '../night/kit.tsx'
import { INK, MINT, RED, SUN, WHITE } from './iso.ts'

const pen = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`
const leg = (x: number, c: string) => `<g class="${c}">${rect(x, -13, 6.5, 13, '#31538f', 1, pen)}${path(`M${x - 0.5}-3h8q4 0 4 4h-12Z`, INK, pen)}</g>`
export const parts = {
  legs: leg(-7.5, 'bp-leg-a') + leg(1, 'bp-leg-b'),
  torso: rect(-15, -33, 8, 16, MINT, 3, pen) + path('M-9-12V-29Q-9-35-2-35H3Q10-35 10-29V-12Z', WHITE, pen) + path('M-9-15H10V-11H-9Z', SUN, pen) + line('M1-34V-16', INK, 1.3) + rect(3.5, -28, 4.5, 5, RED, 1),
  head: circ(0.5, -42, 8, '#ffd9bd', pen) + path('M-8-43Q-9-37-5-36L-4-44Z', INK) + circ(4, -41.5, 1.3, INK) + line('M3.5-37.5q2 1 3.5-.4', INK, 1.2) + path('M-10-45Q-9-54 0-54T10-46H15V-43H-10Z', SUN, pen) + line('M-1-54V-46', INK, 1.3),
}
const arm = (d: string) => line(d, INK, 6.4) + line(d, WHITE, 3.6)
export const fitter = `<g data-p="face"><g class="bp-bob">${parts.legs}${parts.torso}${parts.head}${arm('M5-29L16-22')}${circ(17, -21.5, 2.6, '#ffd9bd', pen)}<g>${rect(14, -27, 13, 16, '#8db8f5', 1, pen)}${line('M17-22h7M17-18h5', WHITE, 1.5)}</g></g></g>`
export const working = { reach: arm('M4-29L21-26') + circ(22.5, -26, 2.8, '#ffd9bd', pen), cheer: arm('M7-31L17-47') + arm('M-6-31L-16-47') + circ(17.5, -49, 2.8, '#ffd9bd', pen) + circ(-16.5, -49, 2.8, '#ffd9bd', pen) }
export const wren = `<g class="bp-hopper">${line('M-2 0V-5M3 0V-5', WHITE, 1.3)}${path('M-10-9L-19-17L-15-7Z', '#163f86', `stroke="${WHITE}" stroke-width="1.6" stroke-linejoin="round"`)}${path('M-12-8C-12-18 2-21 8-18C14-17 14-9 8-6C2-2-10-2-12-8Z', '#1c4fa0', `stroke="${WHITE}" stroke-width="1.6"`)}${line('M-8-10Q-2-4 4-11', WHITE, 1.4)}${path('M13-14l6 1.5-6 1.5Z', SUN)}${circ(8, -14, 1.4, WHITE)}</g>`
