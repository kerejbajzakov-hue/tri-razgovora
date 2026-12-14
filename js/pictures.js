// Рисунки прямо в коде: не нужно скачивать отдельные файлы.

// Значки сфер, линии в квадрате 24×24.
const ICONS = {
  health: 'M4 4h16v16H4zM12 8v8M8 12h8',
  education: 'M2 9l10-5 10 5-10 5zM6 11.5V16c3 3 9 3 12 0v-4.500',
  industry: 'M3 20V10l6 4v-4l6 4V4h5v16z',
  build: 'M3 11l9-7 9 7M6 9v11h12V9M10 20v-6h4v6',
  transport: 'M2 6h12v10H2zM14 10h4l4 3v3h-8M6 20a2 2 0 100-4 2 2 0 000 4M17 20a2 2 0 100-4 2 2 0 000 4',
  trade: 'M5 8h14l1 12H4zM9 10V7a3 3 0 016 0v3',
  office: 'M4 4v16h16M9 16v-4M13 16V8M17 16v-6',
  it: 'M3 5h18v11H3zM8 20h8M12 16v4',
  public: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  creative: 'M9 18V6l10-2v12M6.500 20.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5M16.500 18.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5',
  agro: 'M12 21V10M12 15c-5 0-7-3-7-7 5 0 7 3 7 7M12 11c0-5 3-7 7-7 0 5-3 7-7 7',
};

export const icon = (field) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[field]}"/></svg>`;

const BUBBLE = 'M0 9a9 9 0 019-9h42a9 9 0 019 9v22a9 9 0 01-9 9H27L14 52V40H9a9 9 0 01-9-9z';

function bubble(kind, x, y) {
  const marks = {
    empty: '',
    part: '<circle cx="18" cy="20" r="4"/><circle cx="30" cy="20" r="4"/><circle cx="42" cy="20" r="4"/>',
    full: '<path class="check" d="M18 21l8 8 16-17"/>',
  };
  return `<g transform="translate(${x} ${y})"><g class="talk ${kind}"><path d="${BUBBLE}"/>${marks[kind]}</g></g>`;
}

/*
  Ақ төбе — «белый холм». Холм переходит в белую страницу,
  а три разговора стоят вдоль дороги вверх.
*/
export function hillScene(done, part) {
  const kind = (i) => (i < done ? 'full' : i < done + part ? 'part' : 'empty');
  return `<svg class="scene" viewBox="0 0 360 214" aria-hidden="true">
    <circle class="sun" cx="312" cy="46" r="24"/>
    <path class="far" d="M0 138C50 104 96 96 150 124S270 84 360 112V214H0z"/>
    <path class="hill" d="M0 196C70 190 122 110 214 102 284 96 318 150 360 160V214H0z"/>
    <path class="road" d="M26 206C84 202 92 182 138 172S196 146 226 112"/>
    ${bubble(kind(0), 46, 138)}${bubble(kind(1), 126, 106)}${bubble(kind(2), 212, 48)}
  </svg>`;
}

export const hillEdge = () => '<svg class="edge" viewBox="0 0 360 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30C80 28 120 4 206 3S322 20 360 22V30z"/></svg>';
