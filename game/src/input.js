// input.js — keyboard and mouse state for Emberfall: held keys, one-frame
// "pressed" edges, and pointer aim in canvas coordinates.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const input = {
    held, pressed,
    mouseX: canvas.width / 2, mouseY: canvas.height / 2,
    mouseDown: false, mousePressed: false, anyInput: false, wheel: 0,
    down(code) { return held.has(code); },
    hit(code) { return pressed.has(code); },
    axisX() { return (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0); },
    axisY() { return (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0) - (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0); },
    endFrame() { pressed.clear(); input.mousePressed = false; input.wheel = 0; },
  };
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
    input.anyInput = true;
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    input.mousePressed = true;
    input.anyInput = true;
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheel += Math.sign(e.deltaY);
    input.anyInput = true;
  }, { passive: false });
  return input;
}
