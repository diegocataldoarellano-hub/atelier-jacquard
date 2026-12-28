import type { GaugeId, GaugeSpec, PlacementSpec, SizePreset, SweaterTypeSpec } from '../types/atelier';

export const SWEATER_TYPES: SweaterTypeSpec[] = [
  { id: 'crewneck', name: 'Cuello Redondo', desc: 'Clásico / Crewneck', category: 'sweaters' },
  { id: 'vneck', name: 'Cuello en V', desc: 'Escote en V', category: 'sweaters' },
  { id: 'cardigan', name: 'Cárdigan', desc: 'Abierto con botones', category: 'sweaters' },
  { id: 'shawl', name: 'Cuello Chal', desc: 'Cárdigan envolvente', category: 'sweaters' },
  { id: 'lopapeysa', name: 'Canesú Nórdico', desc: 'Estilo Lopapeysa', category: 'sweaters' },
  { id: 'turtleneck', name: 'Cuello Alto', desc: 'Cuello Tortuga', category: 'sweaters' },
  { id: 'halfzip', name: 'Medio Cierre', desc: 'Cuello alto con cierre', category: 'sweaters' },
  { id: 'polo', name: 'Cuello Polo', desc: 'Solapa y botones', category: 'sweaters' },
  { id: 'boatneck', name: 'Cuello Bote', desc: 'Estilo marinero ancho', category: 'sweaters' },
  { id: 'hoodie', name: 'Con Capucha', desc: 'Hoodie tejido', category: 'sweaters' },
  { id: 'oversized', name: 'Oversize', desc: 'Hombro caído amplio', category: 'sweaters' },
  { id: 'cropped', name: 'Chaleco Crop', desc: 'Corto a la cintura', category: 'sweaters' },
  { id: 'bolero', name: 'Bolero / Torera', desc: 'Abierto corto', category: 'sweaters' },
  { id: 'tunic', name: 'Túnica Larga', desc: 'Largo sobre cadera', category: 'sweaters' },
  { id: 'vest', name: 'Sin Mangas', desc: 'Sweater Vest', category: 'sweaters' },
  { id: 'poncho', name: 'Poncho / Capa', desc: 'Amplio con flecos', category: 'sweaters' },
];

export const ACCESSORY_TYPES: SweaterTypeSpec[] = [
  { id: 'beanie', name: 'Gorro (Beanie)', desc: 'Con pompón y pretina', category: 'accessories' },
  { id: 'mittens', name: 'Mitones', desc: 'Par de manoplas / mitones', category: 'accessories' },
  { id: 'socks', name: 'Calcetines', desc: 'Caña, talón y puntera', category: 'accessories' },
];

export const ALL_GARMENT_TYPES: SweaterTypeSpec[] = [...SWEATER_TYPES, ...ACCESSORY_TYPES];

export const PLACEMENTS: PlacementSpec[] = [
  { id: 'yoke', name: 'Canesú / Pecho', desc: 'Clásico superior' },
  { id: 'big_center', name: 'Motivo Libre (Ubicar)', desc: 'Arrástralo donde quieras' },
  { id: 'chest_band', name: 'Franja Central', desc: 'Banda en pecho' },
  { id: 'double_band', name: 'Doble Franja', desc: 'Pecho y cintura' },
  { id: 'triple_band', name: 'Triple Franja', desc: 'Tres bandas rítmicas' },
  { id: 'shoulders_cap', name: 'Hombros y Cuello', desc: 'Franja alta en hombros' },
  { id: 'upper_half', name: 'Mitad Superior', desc: 'Bloque superior jacquard' },
  { id: 'lower_half', name: 'Mitad Inferior', desc: 'Bloque inferior jacquard' },
  { id: 'allover', name: 'Cuerpo Completo', desc: 'Todo el tejido' },
  { id: 'argyle_front', name: 'Frente Completo', desc: 'Torso jacquard' },
  { id: 'sleeves_only', name: 'Solo Mangas', desc: 'Mangas protagonistas' },
  { id: 'vertical_panels', name: 'Paneles Laterales', desc: 'Dos franjas verticales' },
  { id: 'center_stripe', name: 'Columna Central', desc: 'Franja vertical central' },
  { id: 'diagonal_sash', name: 'Banda Diagonal', desc: 'Cruzado moderno' },
  { id: 'hem_cuffs', name: 'Pretina y Puños', desc: 'Bandas inferiores' },
  { id: 'combo', name: 'Combinado', desc: 'Pecho + Puños + Base' },
  { id: 'none', name: 'Liso / Bloques', desc: 'Sin jacquard' },
];

export const SIZE_PRESETS: SizePreset[] = [
  { id: 'kid', label: 'Niño', widthCm: 38, lengthCm: 48 },
  { id: 'xs', label: 'XS', widthCm: 44, lengthCm: 58 },
  { id: 's', label: 'S', widthCm: 48, lengthCm: 62 },
  { id: 'm', label: 'M', widthCm: 52, lengthCm: 65 },
  { id: 'l', label: 'L', widthCm: 56, lengthCm: 68 },
  { id: 'xl', label: 'XL', widthCm: 60, lengthCm: 71 },
  { id: 'xxl', label: 'XXL', widthCm: 65, lengthCm: 74 },
];

export const GAUGE_SPECS: Record<GaugeId, GaugeSpec> = {
  fine: { label: 'Fina', stsPer10: 28, rowsPer10: 36, needleMm: '3.0 mm', metersPer100g: 360 },
  medium: { label: 'Media / DK', stsPer10: 22, rowsPer10: 28, needleMm: '4.0 mm', metersPer100g: 225 },
  chunky: { label: 'Gruesa', stsPer10: 14, rowsPer10: 18, needleMm: '6.5 mm', metersPer100g: 120 },
};
