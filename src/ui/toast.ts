export function showToast(message: string) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className =
    'bg-[#1D2432] text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-xl border border-white/20 transition-all duration-300 opacity-0 translate-y-2';
  toast.textContent = message;
  container.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove('opacity-0', 'translate-y-2');
  });
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 2400);
}

export function getCanvasCoords(canvas: HTMLCanvasElement, evt: MouseEvent | PointerEvent | TouchEvent) {
  const rect = canvas.getBoundingClientRect();
  let clientX = 0;
  let clientY = 0;
  if ('touches' in evt && evt.touches.length) {
    clientX = evt.touches[0].clientX;
    clientY = evt.touches[0].clientY;
  } else if ('changedTouches' in evt && evt.changedTouches.length) {
    clientX = evt.changedTouches[0].clientX;
    clientY = evt.changedTouches[0].clientY;
  } else if ('clientX' in evt) {
    clientX = evt.clientX;
    clientY = evt.clientY;
  }
  const scaleX = canvas.width / Math.max(1, rect.width);
  const scaleY = canvas.height / Math.max(1, rect.height);
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}
