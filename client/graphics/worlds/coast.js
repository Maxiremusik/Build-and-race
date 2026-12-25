import { COAST_WATER_Y } from '../../../shared/course-terrain.js';

export const sea = COAST_WATER_Y;

export function floating(b, phase, draw, swell = 1) {
  b.moving((node, time) => {
    const wave = time * 1.32 + phase;
    node.position.y = Math.sin(wave) * .14 * swell;
    node.rotation.x = Math.cos(wave * .83) * .021 * swell;
    node.rotation.z = Math.sin(wave * .71) * .038 * swell;
  }, draw);
}
