/**
 * Scratchpad — Retina-sharp, Apple Pencil & touch-friendly freehand math canvas.
 * Stores strokes per question so switching questions or re-rendering preserves work,
 * and supports instant vector Undo and Full Erase.
 */

export function attachScratchpad(canvas, { strokes, getColor, onStrokesChange }) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  let isDrawing = false;
  let activeStroke = null;
  let activePointerId = null;

  const resizeAndRedraw = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawAll();
  };

  const drawStroke = (stroke) => {
    const pts = stroke.points;
    if (!pts || pts.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, stroke.width / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.lineWidth = stroke.width;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  };

  const redrawAll = () => {
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    for (const stroke of strokes) {
      drawStroke(stroke);
    }
    if (activeStroke) {
      drawStroke(activeStroke);
    }
  };

  const getPoint = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const onPointerDown = (e) => {
    // Ignore secondary mouse buttons; allow pen, touch, primary mouse
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    activePointerId = e.pointerId;
    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture fails
      }
    }
    isDrawing = true;
    const baseWidth = e.pointerType === 'pen' && e.pressure > 0
      ? Math.max(1.8, Math.min(4.2, 2.0 + e.pressure * 2.0))
      : 2.6;
    activeStroke = {
      color: getColor(),
      width: baseWidth,
      points: [getPoint(e)],
    };
    redrawAll();
  };

  const onPointerMove = (e) => {
    if (!isDrawing || e.pointerId !== activePointerId || !activeStroke) return;
    e.preventDefault();
    const pt = getPoint(e);
    const last = activeStroke.points[activeStroke.points.length - 1];
    // Slight distance threshold to keep points smooth & lightweight
    const dx = pt.x - last.x;
    const dy = pt.y - last.y;
    if (dx * dx + dy * dy < 1.5) return;
    activeStroke.points.push(pt);
    redrawAll();
  };

  const finishStroke = (e) => {
    if (!isDrawing || (e && e.pointerId !== activePointerId)) return;
    isDrawing = false;
    activePointerId = null;
    if (activeStroke && activeStroke.points.length > 0) {
      strokes.push(activeStroke);
      activeStroke = null;
      redrawAll();
      if (onStrokesChange) onStrokesChange();
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);
  window.addEventListener('resize', resizeAndRedraw);

  // Initial sizing after layout paint
  requestAnimationFrame(resizeAndRedraw);

  return {
    undo() {
      if (strokes.length === 0) return;
      strokes.pop();
      redrawAll();
      if (onStrokesChange) onStrokesChange();
    },
    clear() {
      if (strokes.length === 0) return;
      strokes.length = 0;
      redrawAll();
      if (onStrokesChange) onStrokesChange();
    },
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', finishStroke);
      canvas.removeEventListener('pointercancel', finishStroke);
      window.removeEventListener('resize', resizeAndRedraw);
    },
  };
}
