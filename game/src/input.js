// Keyboard and mouse input, translated into one intent object per frame
// so the simulation never touches the DOM.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    moveX: 0, moveY: 0, sprint: false,
    gather: false, attack: false, eat: false, drink: false,
    board: false, fuel: false,
    aimX: null, aimY: null,
    mouseX: 0, mouseY: 0, mouseDown: false, clicked: false,
    craftToggle: false, craftKey: null, pauseToggle: false,
    restart: false, confirm: false, cancel: false, muteToggle: false,
  };
  let eatQueued = false;
  let boardQueued = false;
  let fuelQueued = false;
  let craftQueued = false;
  let pauseQueued = false;
  let restartQueued = false;
  let confirmQueued = false;
  let cancelQueued = false;
  let muteQueued = false;
  let craftKeyQueued = null;
  let clickQueued = false;

  const craftKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === 'q') eatQueued = true;
    if (k === ' ') { boardQueued = true; e.preventDefault(); }
    if (k === 'r' && !e.repeat) restartQueued = true;
    if (k === 'c' && !e.repeat) craftQueued = true;
    if (k === 'p' && !e.repeat) pauseQueued = true;
    if (k === 'escape' && !e.repeat) { pauseQueued = true; cancelQueued = true; }
    if (k === 'enter' && !e.repeat) confirmQueued = true;
    if (k === 'm' && !e.repeat) muteQueued = true;
    if (k === 'x' && !e.repeat) fuelQueued = true;
    if (craftKeys.includes(k) && !e.repeat) craftKeyQueued = craftKeys.indexOf(k);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { input.mouseDown = true; clickQueued = true; }
    if (e.button === 2) input.gatherHeld = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouseDown = false;
    if (e.button === 2) input.gatherHeld = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  input.poll = (camera) => {
    input.moveX = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    input.moveY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    input.sprint = keys.has('shift');
    input.gather = keys.has('e') || !!input.gatherHeld;
    input.attack = input.mouseDown;
    input.drink = keys.has('f');
    input.eat = eatQueued; eatQueued = false;
    input.board = boardQueued; boardQueued = false;
    input.fuel = fuelQueued; fuelQueued = false;
    input.craftToggle = craftQueued; craftQueued = false;
    input.pauseToggle = pauseQueued; pauseQueued = false;
    input.restart = restartQueued; restartQueued = false;
    input.confirm = confirmQueued; confirmQueued = false;
    input.cancel = cancelQueued; cancelQueued = false;
    input.muteToggle = muteQueued; muteQueued = false;
    input.craftKey = craftKeyQueued; craftKeyQueued = null;
    input.clicked = clickQueued; clickQueued = false;
    if (camera) {
      input.aimX = input.mouseX + camera.x;
      input.aimY = input.mouseY + camera.y;
    }
    return input;
  };

  return input;
}

export function emptyInput() {
  return {
    moveX: 0, moveY: 0, sprint: false, gather: false, attack: false,
    eat: false, drink: false, board: false, fuel: false,
    aimX: null, aimY: null, mouseX: 0, mouseY: 0, mouseDown: false,
    clicked: false, craftToggle: false, craftKey: null,
    pauseToggle: false, restart: false, confirm: false, cancel: false,
    muteToggle: false,
  };
}
