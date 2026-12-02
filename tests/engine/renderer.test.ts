import { describe, it, expect, vi } from "vitest";
import { CanvasRenderer } from "@/engine/rendering/CanvasRenderer";
import { PixelRenderer } from "@/engine/rendering/PixelRenderer";

function createCanvas2DMock() {
  return {
    imageSmoothingEnabled: true,
    globalAlpha: 1,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left" as CanvasTextAlign,
    textBaseline: "alphabetic" as CanvasTextBaseline,
    shadowColor: "",
    shadowBlur: 0,
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe("CanvasRenderer & PixelRenderer — DPR, smoothing, batching & quantization", () => {
  it("preserves imageSmoothingEnabled = false and applies DPR transform on init and setDimensions()", () => {
    const ctx = createCanvas2DMock();
    const renderer = new CanvasRenderer(ctx, 600, 700, 2);

    expect(renderer.getWidth()).toBe(600);
    expect(renderer.getHeight()).toBe(700);
    expect(renderer.getDpr()).toBe(2);
    expect(ctx.imageSmoothingEnabled).toBe(false);
    expect(vi.mocked(ctx.setTransform)).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);

    // Simulate canvas reset flipping smoothing back on
    ctx.imageSmoothingEnabled = true;
    renderer.setDimensions(480, 640, 1.5);

    expect(renderer.getWidth()).toBe(480);
    expect(renderer.getHeight()).toBe(640);
    expect(renderer.getDpr()).toBe(1.5);
    expect(ctx.imageSmoothingEnabled).toBe(false);
    expect(vi.mocked(ctx.setTransform)).toHaveBeenLastCalledWith(1.5, 0, 0, 1.5, 0, 0);
  });

  it("batches drawGrid() lines into a single beginPath() + stroke() call", () => {
    const ctx = createCanvas2DMock();
    const renderer = new CanvasRenderer(ctx, 600, 700);

    renderer.drawGrid(10, 20, 24, "#1a2b4c", 12, 8);

    expect(vi.mocked(ctx.beginPath)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(ctx.stroke)).toHaveBeenCalledTimes(1);
    // 11 vertical + 21 horizontal = 32 segments
    expect(vi.mocked(ctx.moveTo)).toHaveBeenCalledTimes(32);
    expect(vi.mocked(ctx.lineTo)).toHaveBeenCalledTimes(32);
  });

  it("quantizes drawPixelRect once without double-quantizing bevel or body bounds", () => {
    const ctx = createCanvas2DMock();
    const renderer = new PixelRenderer(ctx, 600, 700, 3);
    const drawRectSpy = vi.spyOn(PixelRenderer.prototype, "drawRect");

    renderer.drawPixelRect(10.9, 14.2, 20.8, 25.1, "#111", "#fff", "#000");

    // drawPixelRect delegates directly to CanvasRenderer.drawRect (super), not PixelRenderer.drawRect
    expect(drawRectSpy).not.toHaveBeenCalled();

    // fillRect called: base + top/left highlights + right/bottom shadows = 5 rects with snapped pixelSize=3
    expect(vi.mocked(ctx.fillRect)).toHaveBeenNthCalledWith(1, 9, 12, 18, 24);
    expect(vi.mocked(ctx.fillRect)).toHaveBeenNthCalledWith(2, 9, 12, 18, 3);
    expect(vi.mocked(ctx.fillRect)).toHaveBeenNthCalledWith(3, 9, 12, 3, 24);
    expect(vi.mocked(ctx.fillRect)).toHaveBeenNthCalledWith(4, 9, 33, 18, 3);
    expect(vi.mocked(ctx.fillRect)).toHaveBeenNthCalledWith(5, 24, 12, 3, 24);
  });

  it("supports extended CanvasRenderer primitives: polygon, roundedRect, arc, setAlpha & drawSprite", () => {
    const ctx = createCanvas2DMock();
    const renderer = new CanvasRenderer(ctx, 600, 700);

    renderer.drawPolygon(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 5, y: 10 },
      ],
      "#0ff",
      true
    );
    expect(vi.mocked(ctx.closePath)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(ctx.fill)).toHaveBeenCalledTimes(1);

    renderer.drawRoundedRect(10, 10, 40, 20, 4, "#fff", false);
    expect(vi.mocked(ctx.quadraticCurveTo)).toHaveBeenCalledTimes(4);
    expect(vi.mocked(ctx.stroke)).toHaveBeenCalledTimes(1);

    renderer.drawArc(50, 50, 12, 0, Math.PI, "#f0f", false, 2);
    expect(vi.mocked(ctx.arc)).toHaveBeenCalledWith(50, 50, 12, 0, Math.PI);

    renderer.setAlpha(1.5);
    expect(ctx.globalAlpha).toBe(1);
    renderer.setAlpha(0.25);
    expect(ctx.globalAlpha).toBe(0.25);

    const spriteMock = {} as CanvasImageSource;
    renderer.drawSprite(spriteMock, 0, 0, 16, 16, 100, 120, 32, 32);
    expect(vi.mocked(ctx.drawImage)).toHaveBeenCalledWith(spriteMock, 0, 0, 16, 16, 100, 120, 32, 32);
  });
});
