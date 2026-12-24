import { BoxGeometry } from "three";
import { expect, it } from "vite-plus/test";
import { shadeCorners } from "./corners.ts";

const box = (w: number, h: number, x: number, y: number) =>
  new BoxGeometry(w, h, 2).toNonIndexed().translate(x, y, 0);

it("shades what is covered more than what is open", () => {
  const post = box(1, 2, 0, 1);
  const wall = box(1, 4, 1.4, 2); // close to the post's +x side
  shadeCorners([post, wall]);
  const shadeFacing = (x: number, y: number) => {
    const [normal, corner] = [post.getAttribute("normal"), post.getAttribute("corner")];
    const found = Array.from({ length: normal.count }, (_, i) => i).filter(
      (i) => normal.getX(i) === x && normal.getY(i) === y,
    );
    return found.reduce((sum, i) => sum + corner.getX(i), 0) / found.length;
  };
  expect(shadeFacing(1, 0)).toBeGreaterThan(shadeFacing(-1, 0) + 0.1);
  expect(shadeFacing(0, 1)).toBeGreaterThanOrEqual(1);
  expect(shadeFacing(1, 0)).toBeLessThanOrEqual(2);
});
