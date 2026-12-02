import type { Renderer, OffscreenSurface, TextRenderOptions } from "./Renderer";

/**
 * Standard HTML5 Canvas 2D Renderer implementation.
 */
export class CanvasRenderer implements Renderer {
  protected ctx: CanvasRenderingContext2D;
  protected width: number;
  protected height: number;
  protected dpr: number = 1;

  constructor(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number = 1) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this.dpr = Math.max(1, dpr);
    this.applyCanvasState();
  }

  private applyCanvasState(): void {
    if (typeof this.ctx.setTransform === "function") {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  public setDimensions(width: number, height: number, dpr: number = this.dpr): void {
    this.width = width;
    this.height = height;
    this.dpr = Math.max(1, dpr);
    this.applyCanvasState();
  }

  public resetTransform(): void {
    this.applyCanvasState();
  }

  public getDpr(): number {
    return this.dpr;
  }

  public getWidth(): number {
    return this.width;
  }

  public getHeight(): number {
    return this.height;
  }

  public getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  public clear(color: string = "#050705"): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  public drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
    fill: boolean = true
  ): void {
    if (fill) {
      this.ctx.fillStyle = color;
      this.ctx.fillRect(x, y, width, height);
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(x, y, width, height);
    }
  }

  public drawCircle(
    x: number,
    y: number,
    radius: number,
    color: string,
    fill: boolean = true
  ): void {
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (fill) {
      this.ctx.fillStyle = color;
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = 1;
      this.ctx.stroke();
    }
  }

  public drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    lineWidth: number = 1
  ): void {
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = lineWidth;
    this.ctx.stroke();
  }

  public drawText(text: string, x: number, y: number, options: TextRenderOptions = {}): void {
    const {
      color = "#E5E7E5",
      size = 14,
      font = '"Courier New", Courier, monospace',
      align = "left",
      baseline = "alphabetic",
      shadowColor,
      shadowBlur,
    } = options;

    this.ctx.save();
    this.ctx.font = `${size}px ${font}`;
    this.ctx.textAlign = align;
    this.ctx.textBaseline = baseline;
    this.ctx.fillStyle = color;

    if (shadowColor && shadowBlur) {
      this.ctx.shadowColor = shadowColor;
      this.ctx.shadowBlur = shadowBlur;
    }

    this.ctx.fillText(text, x, y);
    this.ctx.restore();
  }

  public drawGrid(
    cols: number,
    rows: number,
    cellSize: number,
    color: string,
    originX: number = 0,
    originY: number = 0
  ): void {
    this.ctx.beginPath();
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1;

    for (let c = 0; c <= cols; c++) {
      const x = originX + c * cellSize;
      this.ctx.moveTo(x, originY);
      this.ctx.lineTo(x, originY + rows * cellSize);
    }

    for (let r = 0; r <= rows; r++) {
      const y = originY + r * cellSize;
      this.ctx.moveTo(originX, y);
      this.ctx.lineTo(originX + cols * cellSize, y);
    }

    this.ctx.stroke();
  }

  public save(): void {
    this.ctx.save();
  }

  public restore(): void {
    this.ctx.restore();
  }

  public translate(x: number, y: number): void {
    this.ctx.translate(x, y);
  }

  public scale(sx: number, sy: number): void {
    this.ctx.scale(sx, sy);
  }

  public rotate(radians: number): void {
    this.ctx.rotate(radians);
  }

  public drawPolygon(
    points: ReadonlyArray<{ x: number; y: number }>,
    color: string,
    fill: boolean = true,
    lineWidth: number = 1
  ): void {
    if (points.length < 2) return;
    this.ctx.beginPath();
    this.ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      this.ctx.lineTo(points[i].x, points[i].y);
    }
    this.ctx.closePath();

    if (fill) {
      this.ctx.fillStyle = color;
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = lineWidth;
      this.ctx.stroke();
    }
  }

  public drawRoundedRect(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    color: string,
    fill: boolean = true
  ): void {
    const r = Math.max(0, Math.min(radius, Math.min(width, height) / 2));
    this.ctx.beginPath();
    this.ctx.moveTo(x + r, y);
    this.ctx.lineTo(x + width - r, y);
    this.ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    this.ctx.lineTo(x + width, y + height - r);
    this.ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    this.ctx.lineTo(x + r, y + height);
    this.ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    this.ctx.lineTo(x, y + r);
    this.ctx.quadraticCurveTo(x, y, x + r, y);
    this.ctx.closePath();

    if (fill) {
      this.ctx.fillStyle = color;
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = 1;
      this.ctx.stroke();
    }
  }

  public drawArc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    color: string,
    fill: boolean = false,
    lineWidth: number = 1
  ): void {
    this.ctx.beginPath();
    if (fill) {
      this.ctx.moveTo(x, y);
    }
    this.ctx.arc(x, y, radius, startAngle, endAngle);
    if (fill) {
      this.ctx.closePath();
      this.ctx.fillStyle = color;
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = lineWidth;
      this.ctx.stroke();
    }
  }

  public setAlpha(alpha: number): void {
    this.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  }

  public drawSprite(
    source: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ): void {
    this.ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  public createOffscreenSurface(width: number, height: number): OffscreenSurface | null {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(width));
    canvas.height = Math.max(1, Math.floor(height));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    return {
      canvas,
      renderer: new CanvasRenderer(ctx, canvas.width, canvas.height, 1),
      width: canvas.width,
      height: canvas.height,
    };
  }
}
