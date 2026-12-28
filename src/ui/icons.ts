// Iconos SVG minimalistas para Prendas (16 chalecos + 3 accesorios) y Ubicaciones Jacquard (17)

export function getGarmentIconSvg(id: string): string {
  const s = 'class="w-6 h-6 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
  switch (id) {
    case 'vneck':
      return `<svg ${s}><path d="M8 4l4 5 4-5 5 3-2 4v9H5v-9L3 7l5-3z"/></svg>`;
    case 'cardigan':
      return `<svg ${s}><path d="M8 4l4 5 4-5 5 3-2 4v9H5v-9L3 7l5-3z"/><path d="M12 9v11"/><circle cx="12" cy="12" r="0.6" fill="currentColor"/><circle cx="12" cy="16" r="0.6" fill="currentColor"/></svg>`;
    case 'shawl':
      return `<svg ${s}><path d="M7 4c2 4 3 6 5 7 2-1 3-3 5-7l4 3-2 4v9H5v-9L3 7l4-3z"/><path d="M12 11v9"/></svg>`;
    case 'lopapeysa':
      return `<svg ${s}><path d="M8 4a4 4 0 008 0l5 3-2 4v9H5v-9L3 7l5-3z"/><path d="M6 10c3 2 9 2 12 0" stroke-dasharray="2 1.5"/></svg>`;
    case 'turtleneck':
      return `<svg ${s}><path d="M9 2h6v3l5 2-2 4v9H6v-9L4 7l5-2V2z"/></svg>`;
    case 'halfzip':
      return `<svg ${s}><path d="M9 2h6v3l5 2-2 4v9H6v-9L4 7l5-2V2z"/><path d="M12 5v6"/></svg>`;
    case 'polo':
      return `<svg ${s}><path d="M8 4l4 3 4-3 5 3-2 4v9H5v-9L3 7l5-3z"/><path d="M12 7v5"/><path d="M9 4l3 4 3-4"/></svg>`;
    case 'boatneck':
      return `<svg ${s}><path d="M6 5c4 1 8 1 12 0l4 3-2 4v8H4v-8L2 8l4-3z"/></svg>`;
    case 'hoodie':
      return `<svg ${s}><path d="M8 6c0-3 8-3 8 0l5 2-2 4v8H5v-8L3 8l5-2z"/><rect x="8" y="14" width="8" height="4" rx="1"/></svg>`;
    case 'oversized':
      return `<svg ${s}><path d="M8 4a4 4 0 008 0l6 4-2 5h-2v7H6v-7H4L2 8l6-4z"/></svg>`;
    case 'cropped':
      return `<svg ${s}><path d="M8 4a4 4 0 008 0l5 3-2 4v5H5v-5L3 7l5-3z"/></svg>`;
    case 'bolero':
      return `<svg ${s}><path d="M8 4l4 6 4-6 5 3-2 4v4h-5l-2-4-2 4H5v-4L3 7l5-3z"/></svg>`;
    case 'tunic':
      return `<svg ${s}><path d="M8 3a4 4 0 008 0l5 3-2 4v11H5V10L3 6l5-3z"/></svg>`;
    case 'vest':
      return `<svg ${s}><path d="M8 4a4 4 0 008 0l2 3c-1.5 2-1.5 4 0 5v8H6v-8c1.5-1 1.5-3 0-5l2-3z"/></svg>`;
    case 'poncho':
      return `<svg ${s}><path d="M9 5h6l6 12c-5 2-13 2-18 0L9 5z"/><path d="M5 18v2M9 19v2M15 19v2M19 18v2"/></svg>`;
    case 'beanie':
      return `<svg ${s}><circle cx="12" cy="4" r="2"/><path d="M5 16a7 7 0 0114 0v3H5v-3z"/><path d="M5 16h14"/></svg>`;
    case 'mittens':
      return `<svg ${s}><path d="M8 5a4 4 0 018 0v6l2.5-1.5a1.5 1.5 0 011.5 2.5L16 15v5H8V5z"/></svg>`;
    case 'socks':
      return `<svg ${s}><path d="M8 3h6v10l4 2a2.5 2.5 0 01-1.5 4.5H9a2 2 0 01-2-2V3z"/></svg>`;
    default: // crewneck
      return `<svg ${s}><path d="M8 4a4 4 0 008 0l5 3-2 4v9H5v-9L3 7l5-3z"/></svg>`;
  }
}

export function getPlacementIconSvg(id: string): string {
  const s = 'class="w-6 h-6 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"';
  const outline = '<path d="M8 4a4 4 0 008 0l4 2.5-1.5 3.5H17v9H7v-9H5.5L4 6.5 8 4z"/>';
  switch (id) {
    case 'yoke':
      return `<svg ${s}>${outline}<path d="M6.5 7.5h11v3.5h-11z" fill="currentColor" opacity="0.35" stroke="none"/></svg>`;
    case 'big_center':
      return `<svg ${s}>${outline}<rect x="9" y="9.5" width="6" height="5" rx="1" fill="currentColor" opacity="0.45" stroke="none"/></svg>`;
    case 'chest_band':
      return `<svg ${s}>${outline}<rect x="7" y="10" width="10" height="3.2" fill="currentColor" opacity="0.4" stroke="none"/></svg>`;
    case 'double_band':
      return `<svg ${s}>${outline}<rect x="7" y="9" width="10" height="2.4" fill="currentColor" opacity="0.4" stroke="none"/><rect x="7" y="14" width="10" height="2.4" fill="currentColor" opacity="0.4" stroke="none"/></svg>`;
    case 'triple_band':
      return `<svg ${s}>${outline}<rect x="7" y="8" width="10" height="1.8" fill="currentColor" opacity="0.4" stroke="none"/><rect x="7" y="11.5" width="10" height="1.8" fill="currentColor" opacity="0.4" stroke="none"/><rect x="7" y="15" width="10" height="1.8" fill="currentColor" opacity="0.4" stroke="none"/></svg>`;
    case 'shoulders_cap':
      return `<svg ${s}>${outline}<path d="M5 6.5h14v2.5H5z" fill="currentColor" opacity="0.4" stroke="none"/></svg>`;
    case 'upper_half':
      return `<svg ${s}>${outline}<rect x="6" y="6" width="12" height="6" fill="currentColor" opacity="0.35" stroke="none"/></svg>`;
    case 'lower_half':
      return `<svg ${s}>${outline}<rect x="7" y="12" width="10" height="6.5" fill="currentColor" opacity="0.35" stroke="none"/></svg>`;
    case 'allover':
      return `<svg ${s}>${outline}<path d="M8 4a4 4 0 008 0l4 2.5-1.5 3.5H17v9H7v-9H5.5L4 6.5 8 4z" fill="currentColor" opacity="0.35"/></svg>`;
    case 'argyle_front':
      return `<svg ${s}>${outline}<rect x="7" y="5" width="10" height="13.5" fill="currentColor" opacity="0.35" stroke="none"/></svg>`;
    case 'sleeves_only':
      return `<svg ${s}>${outline}<path d="M4 6.5L7 5v5H5.5L4 6.5zm16 0L17 5v5h1.5L20 6.5z" fill="currentColor" opacity="0.45" stroke="none"/></svg>`;
    case 'vertical_panels':
      return `<svg ${s}>${outline}<rect x="8" y="6" width="2.2" height="12" fill="currentColor" opacity="0.45" stroke="none"/><rect x="13.8" y="6" width="2.2" height="12" fill="currentColor" opacity="0.45" stroke="none"/></svg>`;
    case 'center_stripe':
      return `<svg ${s}>${outline}<rect x="10.5" y="6" width="3" height="12.5" fill="currentColor" opacity="0.45" stroke="none"/></svg>`;
    case 'diagonal_sash':
      return `<svg ${s}>${outline}<path d="M7 16L17 7v3.5L7 19z" fill="currentColor" opacity="0.45" stroke="none"/></svg>`;
    case 'hem_cuffs':
      return `<svg ${s}>${outline}<rect x="7" y="15.5" width="10" height="2.8" fill="currentColor" opacity="0.45" stroke="none"/></svg>`;
    case 'combo':
      return `<svg ${s}>${outline}<rect x="7" y="8" width="10" height="2.5" fill="currentColor" opacity="0.45" stroke="none"/><rect x="7" y="15.5" width="10" height="2.5" fill="currentColor" opacity="0.45" stroke="none"/></svg>`;
    default:
      return `<svg ${s}>${outline}</svg>`;
  }
}
