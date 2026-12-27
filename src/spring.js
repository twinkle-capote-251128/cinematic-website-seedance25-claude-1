import gsap from 'gsap';

// Damped spring on the shared GSAP ticker. Sleeps when settled.
export class Spring {
  constructor(value, { k = 170, c = 20 } = {}, onChange) {
    Object.assign(this, { value, target: value, v: 0, k, c, onChange });
    this.tick = (_, ms) => this.step(Math.min(ms, 50) / 1000);
  }
  to(target) {
    this.target = target;
    if (!this.awake) { this.awake = true; gsap.ticker.add(this.tick); }
  }
  step(dt) {
    for (let i = 0, h = dt / 4; i < 4; i++) {
      this.v += (this.k * (this.target - this.value) - this.c * this.v) * h;
      this.value += this.v * h;
    }
    if (Math.abs(this.v) < 0.002 && Math.abs(this.target - this.value) < 0.001) {
      this.value = this.target; this.v = 0; this.awake = false;
      gsap.ticker.remove(this.tick);
    }
    this.onChange?.(this.value);
  }
}
