// Shared metre coordinates for the overhead map and the onboard camera.
export function conePositions(course: string) {
  return course === "Skidpad"
    ? Array.from({ length: 18 }, (_, i) => [
        4.6 * Math.cos((i * Math.PI) / 9),
        1.6 * Math.sin((i * Math.PI) / 9),
      ])
    : Array.from({ length: 6 }, (_, i) => [i * 1.7 - 2, 2.5]);
}

export function paintCourse(
  ctx: CanvasRenderingContext2D,
  course: string,
  perspective = false,
) {
  ctx.fillStyle = perspective ? "#49525c" : "#1b222a";
  ctx.fillRect(-9, -6, 18, 12);
  ctx.strokeStyle = perspective ? "#65707b" : "#29333e";
  ctx.lineWidth = 0.012;
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i, -5);
    ctx.lineTo(i, 5);
    ctx.moveTo(-8, i);
    ctx.lineTo(8, i);
    ctx.stroke();
  }
  ctx.strokeStyle = "#9ca8ae";
  ctx.lineWidth = 0.08;
  ctx.strokeRect(-7.8, -4.8, 15.6, 9.6);
  ctx.setLineDash([0.4, 0.4]);
  ctx.strokeStyle = "#e16a45";
  ctx.strokeRect(-7.8, -4.8, 15.6, 9.6);
  ctx.setLineDash([]);
  ctx.strokeStyle = perspective ? "#d8e2e8" : "#54616f";
  ctx.lineWidth = 0.035;
  if (course === "Skidpad") {
    for (const r of [1.6, 3.4, 2.5]) {
      ctx.setLineDash(r === 2.5 ? [0.18, 0.24] : []);
      ctx.beginPath();
      ctx.ellipse(0, 0, r + 3, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.setLineDash([0.2, 0.2]);
    ctx.beginPath();
    ctx.moveTo(-7, 2.5);
    ctx.lineTo(7, 2.5);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = (i + j) % 2 ? "#e9eceb" : "#303841";
      ctx.fillRect(-4.6 + j * 0.14, 1.66 + i * 0.14, 0.14, 0.14);
    }
}
