// Clear-sky scattering on the CPU. Sky, sun, haze and ambient light all read
// the same table, so they stay consistent at every hour of the day cycle.
// Distances are kilometres. Units are relative to SUN, the light above the air.
const GROUND = 6360, TOP = 6460;
const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3], MIE = 3.996e-3, MIE_ABSORB = 0.44e-3;
const OZONE = [0.65e-3, 1.881e-3, 0.085e-3];
export const SUN = 4;
export const SKY_WIDTH = 32, SKY_HEIGHT = 64;
const T_WIDTH = 64, T_HEIGHT = 24, M_WIDTH = 24, M_HEIGHT = 8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function density(altitude, out) {
  out[0] = Math.exp(-altitude / 8);
  out[1] = Math.exp(-altitude / 1.2);
  out[2] = Math.max(0, 1 - Math.abs(altitude - 25) / 15);
}
// Distance to the ground or to the top of the atmosphere, whichever is hit first.
function reach(r, mu) {
  const floor = r * r * (mu * mu - 1) + GROUND * GROUND;
  if (mu < 0 && floor >= 0) return { distance: -r * mu - Math.sqrt(floor), ground: true };
  return { distance: -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + TOP * TOP)), ground: false };
}

export class SkyModel {
  constructor() {
    this.turbidity = 0;
    this.transmittance = new Float32Array(T_WIDTH * T_HEIGHT * 3);
    this.multiple = new Float32Array(M_WIDTH * M_HEIGHT * 3);
    this.d = new Float32Array(3);
    this.a = new Float32Array(3);
    this.b = new Float32Array(3);
    this.setTurbidity(1);
  }

  setTurbidity(value) {
    if (value === this.turbidity) return;
    this.turbidity = value;
    const { transmittance: table, d } = this;
    for (let j = 0; j < T_HEIGHT; j++) for (let i = 0; i < T_WIDTH; i++) {
      const r = GROUND + 0.01 + (j / (T_HEIGHT - 1)) ** 2 * (TOP - GROUND - 0.02);
      const s = i / (T_WIDTH - 1) * 2 - 1, mu = Math.sign(s) * s * s;
      const { distance } = reach(r, mu);
      const depth = [0, 0, 0], steps = 24;
      for (let k = 0; k < steps; k++) {
        const t = distance * ((k + 0.5) / steps) ** 2, dt = distance * (2 * k + 1) / (steps * steps);
        density(Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - GROUND), d);
        const mie = d[1] * (MIE + MIE_ABSORB) * value;
        for (let c = 0; c < 3; c++) depth[c] += dt * (d[0] * RAYLEIGH[c] + mie + d[2] * OZONE[c]);
      }
      for (let c = 0; c < 3; c++) table[(j * T_WIDTH + i) * 3 + c] = Math.exp(-depth[c]);
    }
    this.scatterAgain();
  }

  // Transmittance to the sky boundary. Below the horizon the planet blocks the
  // sun with a soft edge, as wide as the solar disc and its refraction.
  through(r, mu, out) {
    const x = (Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2 * (T_WIDTH - 1);
    const y = Math.sqrt(clamp((r - GROUND) / (TOP - GROUND), 0, 1)) * (T_HEIGHT - 1);
    const i = Math.min(T_WIDTH - 2, Math.floor(x)), j = Math.min(T_HEIGHT - 2, Math.floor(y)), u = x - i, v = y - j;
    const horizon = -Math.sqrt(Math.max(0, 1 - (GROUND / r) ** 2));
    const visible = clamp((mu - horizon) / 0.018 + 0.5, 0, 1);
    const q = (j * T_WIDTH + i) * 3, w = q + T_WIDTH * 3;
    for (let c = 0; c < 3; c++) {
      const t = this.transmittance;
      out[c] = visible * ((t[q + c] * (1 - u) + t[q + 3 + c] * u) * (1 - v) + (t[w + c] * (1 - u) + t[w + 3 + c] * u) * v);
    }
    return out;
  }

  // Light scattered more than once, as an isotropic source (Hillaire 2020).
  scatterAgain() {
    const { multiple: table, turbidity } = this;
    for (let j = 0; j < M_HEIGHT; j++) for (let i = 0; i < M_WIDTH; i++) {
      const r = GROUND + 0.02 + (j / (M_HEIGHT - 1)) ** 2 * (TOP - GROUND - 0.1);
      const s = i / (M_WIDTH - 1) * 2 - 1, sun = Math.sign(s) * s * s;
      const light = [0, 0, 0], again = [0, 0, 0], rays = 32;
      for (let n = 0; n < rays; n++) {
        const mu = 1 - (2 * n + 1) / rays, phi = n * 2.399963, sine = Math.sqrt(1 - mu * mu);
        const toSun = mu * sun + sine * Math.cos(phi) * Math.sqrt(1 - sun * sun);
        const { distance, ground } = reach(r, mu);
        const view = [1, 1, 1], steps = 10;
        for (let k = 0; k < steps; k++) {
          const t = distance * ((k + 0.5) / steps) ** 2, dt = distance * (2 * k + 1) / (steps * steps);
          const height = Math.sqrt(r * r + t * t + 2 * r * mu * t);
          density(Math.max(0, height - GROUND), this.d);
          this.through(height, clamp((r * sun + t * toSun) / height, -1, 1), this.a);
          for (let c = 0; c < 3; c++) {
            const scatter = this.d[0] * RAYLEIGH[c] + this.d[1] * MIE * turbidity;
            const extinction = scatter + this.d[1] * MIE_ABSORB * turbidity + this.d[2] * OZONE[c];
            const step = Math.exp(-extinction * dt), arrived = view[c] * scatter * (1 - step) / Math.max(extinction, 1e-7);
            light[c] += arrived * this.a[c] / (4 * Math.PI);
            again[c] += arrived;
            view[c] *= step;
          }
        }
        if (ground) {
          this.through(GROUND + 0.01, clamp((r * sun + distance * toSun) / GROUND, -1, 1), this.a);
          const lit = clamp((r * sun + distance * toSun) / GROUND, 0, 1) * 0.25 / Math.PI;
          for (let c = 0; c < 3; c++) light[c] += view[c] * this.a[c] * lit;
        }
      }
      for (let c = 0; c < 3; c++)
        table[(j * M_WIDTH + i) * 3 + c] = light[c] / rays / (1 - Math.min(0.92, again[c] / rays));
    }
  }

  echo(r, mu, out) {
    const x = (Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2 * (M_WIDTH - 1);
    const y = Math.sqrt(clamp((r - GROUND) / (TOP - GROUND), 0, 1)) * (M_HEIGHT - 1);
    const i = Math.min(M_WIDTH - 2, Math.floor(x)), j = Math.min(M_HEIGHT - 2, Math.floor(y)), u = x - i, v = y - j;
    const q = (j * M_WIDTH + i) * 3, w = q + M_WIDTH * 3, t = this.multiple;
    for (let c = 0; c < 3; c++)
      out[c] = (t[q + c] * (1 - u) + t[q + 3 + c] * u) * (1 - v) + (t[w + c] * (1 - u) + t[w + 3 + c] * u) * v;
    return out;
  }

  sunlight(elevation, out = new Float32Array(3)) {
    this.through(GROUND + 0.1, elevation, out);
    for (let c = 0; c < 3; c++) out[c] *= SUN;
    return out;
  }

  // Radiance arriving at a viewer 100 m above the sea. The second body stands
  // opposite the first, so sun and moon share one table and one direction.
  radiance(viewY, cosAzimuth, sunY, moon, out) {
    const { d, a, b, turbidity } = this;
    const r = GROUND + 0.1, side = Math.sqrt(1 - viewY * viewY), sunSide = Math.sqrt(1 - sunY * sunY);
    const { distance } = reach(r, viewY);
    out.fill(0);
    const view = [1, 1, 1], steps = 14;
    const cosine = viewY * sunY + side * sunSide * cosAzimuth, g = 0.76;
    const phase = [cosine, -cosine].map(v => [0.0596831 * (1 + v * v),
      0.1193662 * (1 - g * g) * (1 + v * v) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * v, 1.5))]);
    for (let k = 0; k < steps; k++) {
      const t = distance * ((k + 0.5) / steps) ** 2, dt = distance * (2 * k + 1) / (steps * steps);
      const height = Math.sqrt(r * r + t * t + 2 * r * viewY * t);
      density(Math.max(0, height - GROUND), d);
      const up = (r * sunY + t * cosine) / height;
      for (let body = 0; body < 2; body++) {
        const strength = body ? moon : 1;
        if (!strength) continue;
        const mu = clamp(body ? -up : up, -1, 1);
        this.through(height, mu, a);
        this.echo(height, mu, b);
        for (let c = 0; c < 3; c++) {
          const rayleigh = d[0] * RAYLEIGH[c], mie = d[1] * MIE * turbidity;
          const extinction = rayleigh + mie + d[1] * MIE_ABSORB * turbidity + d[2] * OZONE[c];
          const source = a[c] * (rayleigh * phase[body][0] + mie * phase[body][1]) + b[c] * (rayleigh + mie);
          out[c] += SUN * strength * view[c] * source * (1 - Math.exp(-extinction * dt)) / Math.max(extinction, 1e-7);
        }
      }
      for (let c = 0; c < 3; c++)
        view[c] *= Math.exp(-dt * (d[0] * RAYLEIGH[c] + d[1] * (MIE + MIE_ABSORB) * turbidity + d[2] * OZONE[c]));
    }
    return out;
  }
}

// The table's vertical axis is finest at the horizon, where the colour changes most.
export const skyRow = y => Math.sqrt(clamp(y, 0, 1));
export const rowHeight = v => v * v;
