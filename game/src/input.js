// Keyboard and mouse, folded into one input object the simulation reads each tick.
// Movement: WASD / arrows. Gather: hold E or right mouse. Attack: left mouse / Space.
// Eat: Q. Craft panel: C. Buildables are placed with the mouse while the panel is open.

export function makeInput(canvas) {
  const keys = new Set();
  const state = {
    mouseX: 640, mouseY: 360, mouseDown: false, rightDown: false,
    attackQueued: false, eatQueued: false, gatherPressed: false,
    craftToggled: false, pauseToggled: false, confirmQueued: false, muteToggled: false,
    restartQueued: false,
    craftChoice: -1, // number-key recipe pick while the panel is open
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) event.preventDefault();
    if (!keys.has(k)) {
      if (k === ' ') state.attackQueued = true;
      if (k === 'q') state.eatQueued = true;
      if (k === 'e') state.gatherPressed = true;
      if (k === 'c') state.craftToggled = true;
      if (k === 'p' || k === 'escape') state.pauseToggled = true;
      if (k === 'm') state.muteToggled = true;
      if (k === 'r') state.restartQueued = true;
      if (k === 'enter') state.confirmQueued = true;
      const digit = parseInt(k, 10);
      if (digit >= 1 && digit <= 7) state.craftChoice = digit - 1;
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const pos = canvasPos(event);
    state.mouseX = pos.x;
    state.mouseY = pos.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const pos = canvasPos(event);
    state.mouseX = pos.x;
    state.mouseY = pos.y;
    if (event.button === 0) { state.mouseDown = true; state.attackQueued = true; state.confirmQueued = true; }
    if (event.button === 2) { state.rightDown = true; state.gatherPressed = true; }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) state.mouseDown = false;
    if (event.button === 2) state.rightDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    state,
    /** Fold the raw state into one tick of simulation input; consumes queued edge actions. */
    read(world) {
      const cam = world.camera;
      const aimX = state.mouseX + cam.x - canvas.width / 2;
      const aimY = state.mouseY + cam.y - canvas.height / 2;
      const input = {
        moveX: (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0),
        moveY: (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0),
        sprint: keys.has('shift'),
        gather: keys.has('e') || state.rightDown,
        gatherPressed: state.gatherPressed,
        attack: state.attackQueued,
        eat: state.eatQueued,
        aimX, aimY,
      };
      state.attackQueued = false;
      state.eatQueued = false;
      state.gatherPressed = false;
      return input;
    },
    /** Consume a one-shot UI flag (craft toggle, pause, confirm, mute, recipe choice). */
    take(flag) {
      const v = state[flag];
      state[flag] = flag === 'craftChoice' ? -1 : false;
      return v;
    },
  };
}
