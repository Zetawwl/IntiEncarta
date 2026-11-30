// src/utils/intiLogo.ts — Emblema SVG oficial de IntiEncarta (Sol Inti dorado + hojas verdes brillantes)

export function renderIntiEmblemSvg(uid: string, className = "inti-emblem-svg"): string {
  return `
    <svg class="${className}" viewBox="0 0 140 110" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <radialGradient id="inti-sun-core-${uid}" cx="42%" cy="38%" r="60%">
          <stop offset="0%" stop-color="#fffde7" />
          <stop offset="35%" stop-color="#ffd54f" />
          <stop offset="72%" stop-color="#ff9800" />
          <stop offset="100%" stop-color="#e65100" />
        </radialGradient>
        <linearGradient id="inti-ray-grad-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffe082" />
          <stop offset="100%" stop-color="#f57c00" />
        </linearGradient>
        <linearGradient id="leaf-back-${uid}" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stop-color="#e7ff99" />
          <stop offset="45%" stop-color="#8ee000" />
          <stop offset="100%" stop-color="#388e3c" />
        </linearGradient>
        <linearGradient id="leaf-mid-${uid}" x1="10%" y1="10%" x2="90%" y2="95%">
          <stop offset="0%" stop-color="#c6ff4d" />
          <stop offset="55%" stop-color="#64c800" />
          <stop offset="100%" stop-color="#1b5e20" />
        </linearGradient>
        <linearGradient id="leaf-front-${uid}" x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stop-color="#f1ffb3" stop-opacity="0.95" />
          <stop offset="45%" stop-color="#76d800" stop-opacity="0.92" />
          <stop offset="100%" stop-color="#2e7d32" stop-opacity="0.96" />
        </linearGradient>
        <filter id="inti-glow-${uid}" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="rgba(0,0,0,0.25)" />
        </filter>
      </defs>

      <!-- Sol Inti Radiante Dorado/Naranja -->
      <g transform="translate(46, 52)" filter="url(#inti-glow-${uid})">
        <!-- Rayos solares clásicos -->
        <g fill="url(#inti-ray-grad-${uid})" stroke="#d84315" stroke-width="0.7">
          <polygon points="0,-42 4,-28 -4,-28" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(30)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(60)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(90)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(120)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(150)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(180)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(210)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(240)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(270)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(300)" />
          <polygon points="0,-42 4,-28 -4,-28" transform="rotate(330)" />
        </g>
        <!-- Disco solar -->
        <circle cx="0" cy="0" r="26" fill="url(#inti-sun-core-${uid})" stroke="#e65100" stroke-width="1.4" />
        <circle cx="0" cy="0" r="21" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.2" />
        <ellipse cx="-6" cy="-8" rx="11" ry="6" fill="rgba(255,255,255,0.45)" transform="rotate(-25 -6 -8)" />
      </g>

      <!-- Trío de Hojas Verdes Brillantes estilo Encarta -->
      <g filter="url(#inti-glow-${uid})">
        <!-- Hoja izquierda -->
        <path d="M 60 88 C 46 66, 54 32, 74 22 C 88 42, 84 72, 60 88 Z"
              fill="url(#leaf-back-${uid})" stroke="#4c9100" stroke-width="1.2" />
        <!-- Hoja central superior -->
        <path d="M 62 90 C 60 60, 78 20, 104 12 C 110 42, 92 78, 62 90 Z"
              fill="url(#leaf-mid-${uid})" stroke="#2e7d32" stroke-width="1.2" />
        <!-- Hoja frontal luminosa -->
        <path d="M 62 90 C 68 62, 96 34, 130 32 C 126 66, 98 92, 62 90 Z"
              fill="url(#leaf-front-${uid})" stroke="#3b7a00" stroke-width="1.3" />
        <!-- Reflejos cristal -->
        <path d="M 70 76 C 74 56, 92 40, 118 38" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="2.2" stroke-linecap="round" />
      </g>
    </svg>
  `;
}
