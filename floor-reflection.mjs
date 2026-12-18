/** The low gloss of the floor only picks up the lowest part of the cutout. */
export class FloorReflection {
  constructor(artwork, geometry) {
    this.edge = Math.max(
      ...[...geometry.chair.legs, ...geometry.table.legs].map(
        (leg) => leg.foot[1],
      ),
    );
    this.buffer = document.createElement("canvas");
    this.buffer.width = 724;
    this.buffer.height = 43;
    this.buffer.className = "floor-reflection";
    this.buffer.style.top = `${(this.edge / 724) * 100}%`;
    this.buffer.style.height = `${(this.buffer.height / 724) * 100}%`;
    this.buffer.setAttribute("aria-hidden", "true");
    artwork.before(this.buffer);
  }
  paint(image) {
    if (image === this.image) return;
    this.image = image;
    const { buffer, edge } = this;
    const height = buffer.height;
    const ctx = buffer.getContext("2d");
    ctx.clearRect(0, 0, buffer.width, height);
    ctx.save();
    ctx.translate(0, height);
    ctx.scale(1, -1);
    ctx.filter = "blur(2.4px)";
    const width = image.naturalWidth ?? image.width;
    const scale = width / 724;
    ctx.drawImage(
      image,
      0,
      (edge - 52) * scale,
      width,
      52 * scale,
      0,
      0,
      buffer.width,
      height,
    );
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    const fade = ctx.createLinearGradient(0, 0, 0, height);
    fade.addColorStop(0, "#000");
    fade.addColorStop(0.55, "#0006");
    fade.addColorStop(1, "#0000");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, buffer.width, height);
    ctx.restore();
  }
  dispose() {
    this.image = null;
    this.buffer.remove();
    this.buffer.width = this.buffer.height = 0;
  }
}
