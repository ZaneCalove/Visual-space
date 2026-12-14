import {KEYS, VIEW_NAMES} from './completion-core.js?v=20261130-learning-v22';

const LEVELS = [1, 1.25, 1.5, 2, 2.5, 3];

export function mountDrawingFocus(owner, frame, stage, settings) {
  const abort = new AbortController();
  const anchor = document.createComment('drawing-board');
  frame.before(anchor);
  const dialog = document.createElement('dialog');
  dialog.className = 'drawing-focus-dialog';
  dialog.setAttribute('aria-label', '单幅全屏画板');
  const labels = Object.entries(settings.tools);
  dialog.innerHTML = `<header class="drawing-focus-top">
    <div class="drawing-focus-row">
      <strong>单幅全屏画板</strong>
      <button type="button" data-board-action="close" autofocus>退出全屏</button>
    </div>
    <div class="drawing-focus-row" role="group" aria-label="选择当前视图">
      ${KEYS.map(key => `<button type="button" data-board-view-choice="${key}" aria-pressed="false">${VIEW_NAMES[key]}</button>`).join('')}
    </div>
    <div class="drawing-focus-row">
      <label>工具 <select data-board-tool aria-label="全屏绘图工具">${labels.map(([key, name]) => `<option value="${key}">${name}</option>`).join('')}</select></label>
      <button type="button" data-board-action="undo">撤销</button>
      <button type="button" data-board-action="redo">重做</button>
      <button type="button" data-board-action="finish" hidden>结束折线</button>
      <button type="button" data-board-action="polygon" hidden>闭合轮廓</button>
      <button type="button" data-board-action="pan" aria-pressed="false">平移</button>
      <button type="button" data-board-action="zoom-out" aria-label="缩小单幅视图">−</button>
      <output data-board-level>100%</output>
      <button type="button" data-board-action="zoom-in" aria-label="放大单幅视图">+</button>
    </div>
  </header><div class="drawing-focus-viewport"></div>`;
  owner.append(dialog);
  const viewport = dialog.querySelector('.drawing-focus-viewport');
  const control = action => dialog.querySelector(`[data-board-action="${action}"]`);
  const tool = dialog.querySelector('[data-board-tool]');
  const level = dialog.querySelector('[data-board-level]');
  let opened = false;
  let zoomIndex = 0;
  let isPan = false;
  let drag = null;
  let originalStyleWidth = '';
  let lastFit = 0;
  let returnFocus = null;
  let repaint = 0;
  const listen = (element, type, fn, options) => element.addEventListener(type, fn, {signal: abort.signal, ...options});

  function sync() {
    if (!opened) return;
    const current = settings.getView();
    for (const item of dialog.querySelectorAll('[data-board-view-choice]')) {
      item.setAttribute('aria-pressed', String(item.dataset.boardViewChoice === current));
    }
    tool.value = settings.getTool();
    control('undo').disabled = !settings.canUndo();
    control('redo').disabled = !settings.canRedo();
    control('finish').hidden = !settings.canFinish?.();
    control('polygon').hidden = !settings.canClosePolygon?.();
    control('zoom-out').disabled = zoomIndex <= 0;
    control('zoom-in').disabled = zoomIndex >= LEVELS.length - 1;
    control('pan').setAttribute('aria-pressed', String(isPan));
    frame.classList.toggle('drawing-focus-pan', isPan);
    level.value = `${Math.round(LEVELS[zoomIndex] * 100)}%`;
  }

  function fit(center = false) {
    if (!opened) return;
    const box = stage.querySelector('svg')?.viewBox.baseVal;
    if (!box?.width || !box?.height || !frame.clientWidth || !frame.clientHeight) return;
    const target = Math.max(120, Math.floor(Math.min(frame.clientWidth - 16, (frame.clientHeight - 16) * box.width / box.height) * LEVELS[zoomIndex]));
    if (lastFit !== target || stage.style.width !== `${target}px`) {
      stage.style.width = `${target}px`;
      lastFit = target;
    }
    if (center) {
      cancelAnimationFrame(repaint);
      repaint = requestAnimationFrame(() => {
        frame.scrollLeft = Math.max(0, (frame.scrollWidth - frame.clientWidth) / 2);
        frame.scrollTop = Math.max(0, (frame.scrollHeight - frame.clientHeight) / 2);
      });
    }
  }

  const resize = new ResizeObserver(() => fit());
  resize.observe(viewport);
  function open() {
    if (opened) return;
    returnFocus = document.activeElement;
    originalStyleWidth = stage.style.width;
    opened = true;
    zoomIndex = 0;
    isPan = false;
    lastFit = 0;
    frame.classList.add('drawing-focus-frame');
    stage.classList.add('drawing-focus-stage');
    viewport.append(frame);
    dialog.showModal();
    settings.refresh();
    sync();
    fit(true);
  }

  function restore(focus = true) {
    if (!opened) return;
    opened = false;
    drag = null;
    cancelAnimationFrame(repaint);
    frame.classList.remove('drawing-focus-frame', 'drawing-focus-pan');
    stage.classList.remove('drawing-focus-stage');
    stage.style.width = originalStyleWidth;
    anchor.after(frame);
    const origin = returnFocus;
    returnFocus = null;
    if (focus) {
      settings.refresh();
      origin?.focus({preventScroll: true});
    }
  }

  listen(dialog, 'close', () => { if (!dialog.open) restore(); });
  listen(dialog, 'click', event => {
    const view = event.target.closest('[data-board-view-choice]')?.dataset.boardViewChoice;
    if (view) {
      isPan = false;
      settings.selectView(view);
      sync();
      fit(true);
      return;
    }
    const action = event.target.closest('[data-board-action]')?.dataset.boardAction;
    switch (action) {
      case 'close': dialog.close(); return;
      case 'undo': settings.undo(); break;
      case 'redo': settings.redo(); break;
      case 'finish': settings.finish?.(); break;
      case 'polygon': settings.closePolygon?.(); break;
      case 'pan': isPan = !isPan; break;
      case 'zoom-out': zoomIndex = Math.max(0, zoomIndex - 1); fit(true); break;
      case 'zoom-in': zoomIndex = Math.min(LEVELS.length - 1, zoomIndex + 1); fit(true); break;
      default: return;
    }
    sync();
  });
  listen(tool, 'change', () => {
    isPan = false;
    settings.selectTool(tool.value);
    sync();
  });
  listen(frame, 'pointerdown', event => {
    if (!opened || !isPan || event.button !== 0) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop};
    frame.setPointerCapture(event.pointerId);
  }, {capture: true});
  listen(frame, 'pointermove', event => {
    if (!opened || !isPan) return;
    event.stopImmediatePropagation();
    if (event.pointerId !== drag?.id) return;
    frame.scrollLeft = drag.left - (event.clientX - drag.x);
    frame.scrollTop = drag.top - (event.clientY - drag.y);
  }, {capture: true});
  for (const type of ['pointerup', 'pointercancel']) listen(frame, type, event => {
    if (!opened || !isPan) return;
    event.stopImmediatePropagation();
    drag = null;
  }, {capture: true});

  return {
    open,
    isOpen: () => opened,
    fit,
    sync,
    dispose() {
      restore(false);
      abort.abort();
      resize.disconnect();
      if (dialog.open) dialog.close();
      dialog.remove();
      anchor.remove();
    },
  };
}
