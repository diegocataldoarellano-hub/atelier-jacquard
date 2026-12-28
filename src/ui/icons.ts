// Iconos SVG detallados para Prendas (16 chalecos + 3 accesorios) y Ubicaciones Jacquard (17)

export function getGarmentIconSvg(id: string): string {
  const s = 'class="w-7 h-7 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  const f = 'fill="currentColor" fill-opacity="0.14"';
  switch (id) {
    case 'vneck':
      return `<svg ${s}><path ${f} d="M8.5 3.5L12 9.5l3.5-6L21 6.5l-2 4.5-1.5-.5v9.5h-11v-9.5L5 11l-2-4.5 5.5-3z"/><path d="M6.5 18h11"/></svg>`;
    case 'cardigan':
      return `<svg ${s}><path ${f} d="M8.5 3.5L12 9.5l3.5-6L21 6.5l-2 4.5-1.5-.5v9.5h-11v-9.5L5 11l-2-4.5 5.5-3z"/><path d="M12 9.5V20M6.5 18h11"/><circle cx="12" cy="12" r="0.7" fill="currentColor"/><circle cx="12" cy="14.8" r="0.7" fill="currentColor"/><circle cx="12" cy="17.5" r="0.7" fill="currentColor"/></svg>`;
    case 'shawl':
      return `<svg ${s}><path ${f} d="M7.5 3.5c1.5 3.5 2.5 5.5 4.5 6.5 2-1 3-3 4.5-6.5L21 6.5l-2 4.5-1.5-.5v9.5h-11v-9.5L5 11l-2-4.5 4.5-3z"/><path d="M7.5 3.5c.8 4 2.5 6.5 4.5 7.5 2-1 3.7-3.5 4.5-7.5M12 11v9M6.5 18h11"/></svg>`;
    case 'lopapeysa':
      return `<svg ${s}><path ${f} d="M8.5 3.5a3.5 2 0 007 0L21 6.5l-2 4.5-1.5-.5v9.5h-11v-9.5L5 11l-2-4.5 5.5-3z"/><path d="M5.5 8.5c3.5 2.5 9.5 2.5 13 0" stroke-dasharray="1.8 1.4"/><path d="M6.5 18h11"/></svg>`;
    case 'turtleneck':
      return `<svg ${s}><path ${f} d="M9 2h6v3l6 2-2 4.5-1.5-.5v9h-11v-9L5 11.5 3 7l6-2V2z"/><path d="M9 3.8h6M6.5 18h11"/></svg>`;
    case 'halfzip':
      return `<svg ${s}><path ${f} d="M9 2.5h6v2.8l6 2-2 4.5-1.5-.5v8.7h-11v-8.7L5 11.8l-2-4.5 6-2V2.5z"/><path d="M12 4.5v6"/><rect x="11" y="9.2" width="2" height="2.4" rx="0.5" fill="currentColor"/></svg>`;
    case 'polo':
      return `<svg ${s}><path ${f} d="M8.5 3.5L12 6.5l3.5-3L21 6.5l-2 4.5-1.5-.5v9.5h-11v-9.5L5 11l-2-4.5 5.5-3z"/><path d="M8.5 3.5l1.8 3.8 1.7-1 1.7 1 1.8-3.8M12 6.5v5.5"/></svg>`;
    case 'boatneck':
      return `<svg ${s}><path ${f} d="M6.5 4.8c3.5 1.2 7.5 1.2 11 0L21.5 7.5l-2 4-1.5-.4v9H6v-9l-1.5.4-2-4 4-2.7z"/><path d="M6 18h12"/></svg>`;
    case 'hoodie':
      return `<svg ${s}><path ${f} d="M8.5 5.5c0-3.2 7-3.2 7 0l5.5 2-2 4.2-1.5-.5v8.8h-11v-8.8L5 11.7 3 7.5l5.5-2z"/><path d="M10.5 7.2v3M13.5 7.2v3"/><rect x="8.5" y="13.5" width="7" height="3.8" rx="1"/></svg>`;
    case 'oversized':
      return `<svg ${s}><path ${f} d="M8.5 4a3.5 2 0 007 0l6.5 3.8-2 5.2h-2v7H6v-7H4L2 7.8 8.5 4z"/><path d="M6 18h12"/></svg>`;
    case 'cropped':
      return `<svg ${s}><path ${f} d="M8.5 4a3.5 2 0 007 0L21 6.8l-2 4.4-1.5-.5V16h-11v-5.3L5 11.2 3 6.8 8.5 4z"/><path d="M6.5 14h11"/></svg>`;
    case 'bolero':
      return `<svg ${s}><path ${f} d="M8.5 4L12 9.5l3.5-5.5L21 6.8l-2 4.4-1.5-.5v5h-4.2l-1.3-3-1.3 3H6.5v-5L5 11.2 3 6.8 8.5 4z"/></svg>`;
    case 'tunic':
      return `<svg ${s}><path ${f} d="M8.5 3a3.5 2 0 007 0L21 6l-2 4-1.5-.5V21h-11V9.5L5 10 3 6l5.5-3z"/><path d="M6.5 19h11"/></svg>`;
    case 'vest':
      return `<svg ${s}><path ${f} d="M8.5 3.5a3.5 2 0 007 0l2.2 2.5c-1.8 2.2-1.8 4.4 0 5.5v8.5H6.3v-8.5c1.8-1.1 1.8-3.3 0-5.5l2.2-2.5z"/><path d="M6.3 18h11.4"/></svg>`;
    case 'poncho':
      return `<svg ${s}><path ${f} d="M9 4.5a3 1.5 0 006 0l6.2 12c-5 2.4-13.4 2.4-18.4 0L9 4.5z"/><path d="M5 17.5v2.5M9 18.8v2.5M12 19.1v2.5M15 18.8v2.5M19 17.5v2.5"/></svg>`;
    case 'beanie':
      return `<svg ${s}><circle ${f} cx="12" cy="4.2" r="2"/><path ${f} d="M5 15.5a7 7 0 0114 0v3.5H5v-3.5z"/><path d="M4.5 15.5h15M8 15.8v3M12 15.8v3M16 15.8v3"/></svg>`;
    case 'mittens':
      return `<svg ${s}><path ${f} d="M7.5 6.5a4 4 0 018 0v4.5l2.6-1.4a1.5 1.5 0 011.4 2.6L16 15v5H7.5V6.5z"/><path d="M7.5 17h8.5"/></svg>`;
    case 'socks':
      return `<svg ${s}><path ${f} d="M7.5 3h6.2v9.5l4.2 2.2a2.5 2.5 0 01-1.5 4.8H9a2.2 2.2 0 01-2.2-2.2V3h.7z"/><path d="M7.5 6h6.2M15.5 15.5c-.8 1-.5 2.8.8 3.6"/></svg>`;
    default: // crewneck
      return `<svg ${s}><path ${f} d="M8.5 3.5a3.5 2 0 007 0L21 6.5l-2 4.5-1.5-.5v9.5h-11v-9.5L5 11l-2-4.5 5.5-3z"/><path d="M6.5 18h11"/></svg>`;
  }
}

export function getPlacementIconSvg(id: string): string {
  const s = 'class="w-7 h-7 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35"';
  const outline = '<path d="M8 4a4 4 0 008 0l4 2.5-1.5 3.5H17v9H7v-9H5.5L4 6.5 8 4z"/>';
  switch (id) {
    case 'yoke':
      return `<svg ${s}>${outline}<path d="M6.5 7.5h11v3.5h-11z" fill="currentColor" opacity="0.38" stroke="none"/></svg>`;
    case 'big_center':
      return `<svg ${s}>${outline}<rect x="9" y="9.5" width="6" height="5" rx="1" fill="currentColor" opacity="0.48" stroke="none"/></svg>`;
    case 'chest_band':
      return `<svg ${s}>${outline}<rect x="7" y="10" width="10" height="3.2" fill="currentColor" opacity="0.42" stroke="none"/></svg>`;
    case 'double_band':
      return `<svg ${s}>${outline}<rect x="7" y="9" width="10" height="2.4" fill="currentColor" opacity="0.42" stroke="none"/><rect x="7" y="14" width="10" height="2.4" fill="currentColor" opacity="0.42" stroke="none"/></svg>`;
    case 'triple_band':
      return `<svg ${s}>${outline}<rect x="7" y="8" width="10" height="1.8" fill="currentColor" opacity="0.42" stroke="none"/><rect x="7" y="11.5" width="10" height="1.8" fill="currentColor" opacity="0.42" stroke="none"/><rect x="7" y="15" width="10" height="1.8" fill="currentColor" opacity="0.42" stroke="none"/></svg>`;
    case 'shoulders_cap':
      return `<svg ${s}>${outline}<path d="M5 6.5h14v2.5H5z" fill="currentColor" opacity="0.42" stroke="none"/></svg>`;
    case 'upper_half':
      return `<svg ${s}>${outline}<rect x="6" y="6" width="12" height="6" fill="currentColor" opacity="0.38" stroke="none"/></svg>`;
    case 'lower_half':
      return `<svg ${s}>${outline}<rect x="7" y="12" width="10" height="6.5" fill="currentColor" opacity="0.38" stroke="none"/></svg>`;
    case 'allover':
      return `<svg ${s}>${outline}<path d="M8 4a4 4 0 008 0l4 2.5-1.5 3.5H17v9H7v-9H5.5L4 6.5 8 4z" fill="currentColor" opacity="0.38"/></svg>`;
    case 'argyle_front':
      return `<svg ${s}>${outline}<rect x="7" y="5" width="10" height="13.5" fill="currentColor" opacity="0.38" stroke="none"/></svg>`;
    case 'sleeves_only':
      return `<svg ${s}>${outline}<path d="M4 6.5L7 5v5H5.5L4 6.5zm16 0L17 5v5h1.5L20 6.5z" fill="currentColor" opacity="0.48" stroke="none"/></svg>`;
    case 'vertical_panels':
      return `<svg ${s}>${outline}<rect x="8" y="6" width="2.2" height="12" fill="currentColor" opacity="0.48" stroke="none"/><rect x="13.8" y="6" width="2.2" height="12" fill="currentColor" opacity="0.48" stroke="none"/></svg>`;
    case 'center_stripe':
      return `<svg ${s}>${outline}<rect x="10.5" y="6" width="3" height="12.5" fill="currentColor" opacity="0.48" stroke="none"/></svg>`;
    case 'diagonal_sash':
      return `<svg ${s}>${outline}<path d="M7 16L17 7v3.5L7 19z" fill="currentColor" opacity="0.48" stroke="none"/></svg>`;
    case 'hem_cuffs':
      return `<svg ${s}>${outline}<rect x="7" y="15.5" width="10" height="2.8" fill="currentColor" opacity="0.48" stroke="none"/></svg>`;
    case 'combo':
      return `<svg ${s}>${outline}<rect x="7" y="8" width="10" height="2.5" fill="currentColor" opacity="0.48" stroke="none"/><rect x="7" y="15.5" width="10" height="2.5" fill="currentColor" opacity="0.48" stroke="none"/></svg>`;
    default:
      return `<svg ${s}>${outline}</svg>`;
  }
}
