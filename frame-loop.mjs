/** One owner for animation work; idle and hidden scenes do not schedule frames. */
export class FrameLoop {
  /** @param {{step:(time:number)=>void,needsFrame:()=>boolean,hidden:()=>boolean,onIdle:()=>void,request?:(callback:FrameRequestCallback)=>number,cancel?:(id:number)=>void}} options */
  constructor({
    step,
    needsFrame,
    hidden,
    onIdle,
    request = (callback) => requestAnimationFrame(callback),
    cancel = (id) => cancelAnimationFrame(id),
  }) {
    this.step = step;
    this.needsFrame = needsFrame;
    this.hidden = hidden;
    this.onIdle = onIdle;
    this.request = request;
    this.cancelFrame = cancel;
    this.id = 0;
    this.ticking = false;
    this.disposed = false;
  }
  wake() {
    if (
      !this.disposed &&
      !this.ticking &&
      !this.id &&
      !this.hidden() &&
      this.needsFrame()
    )
      this.id = this.request((time) => this.tick(time));
  }
  /** @param {number} time */
  tick(time) {
    this.id = 0;
    if (this.disposed || this.hidden()) return;
    this.ticking = true;
    try {
      this.step(time);
    } finally {
      this.ticking = false;
    }
    if (this.needsFrame()) this.wake();
    else this.onIdle();
  }
  cancel() {
    if (this.id) this.cancelFrame(this.id);
    this.id = 0;
  }
  dispose() {
    this.disposed = true;
    this.cancel();
  }
}
