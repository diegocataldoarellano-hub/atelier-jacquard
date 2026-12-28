import type { CommercialYarnShade, PresetPalette, YarnFamily } from '../types/atelier';

export const YARN_FAMILIES: YarnFamily[] = [
  {
    id: 'neutros',
    name: 'Crudos',
    colors: ['#FAF8F4', '#EFE9DD', '#DFD5C5', '#C2B8A8', '#8D867C', '#56524D', '#2D2B29', '#161514', '#E5DDD3', '#B0A494', '#70685F', '#3C3834'],
  },
  {
    id: 'tierras',
    name: 'Tierras',
    colors: ['#E8C5A5', '#D69A6B', '#C2593F', '#9E3E28', '#7C3826', '#5C3A28', '#D49B35', '#B87B24', '#8C5828', '#A66E4E', '#6B442A', '#42281A'],
  },
  {
    id: 'azules',
    name: 'Nórdicos',
    colors: ['#DCE6EE', '#A5BDD0', '#6E8CA6', '#466482', '#2B3F5C', '#1B283D', '#3B6E7C', '#244E5B', '#54738C', '#7F9AB0', '#2E4C6D', '#182433'],
  },
  {
    id: 'verdes',
    name: 'Bosque',
    colors: ['#DCE6DC', '#A6BEA5', '#739574', '#4B6E52', '#2F4F3B', '#1C3325', '#8E9E6B', '#677848', '#4A5932', '#3B6E61', '#264D43', '#19362E'],
  },
  {
    id: 'rojos',
    name: 'Andinos',
    colors: ['#F2B8B5', '#E06C68', '#C43B3B', '#942228', '#6B151E', '#D83B74', '#9E2452', '#6E1E46', '#E86A33', '#D94E28', '#B8293D', '#781D34'],
  },
  {
    id: 'pasteles',
    name: 'Pasteles',
    colors: ['#F7DFD8', '#EAB7A8', '#F2DFB1', '#E6C27A', '#C8DEC8', '#9CC2B3', '#C9D6E8', '#9FB4D1', '#DDD0E6', '#B39BC4', '#E8C5D6', '#C996B0'],
  },
];

export const PRESET_PALETTES: PresetPalette[] = [
  { name: 'Nórdico Clásico', body: '#F3EFE6', rib: '#2B3F5C', jq: ['#F3EFE6', '#2B3F5C', '#B83B3B', '#6E8CA6', '#1B283D'] },
  { name: 'Patagonia y Tierra', body: '#EFE9DD', rib: '#5C3A28', jq: ['#EFE9DD', '#5C3A28', '#C2593F', '#D49B35', '#8C5828'] },
  { name: 'Andino Vibrante', body: '#22201E', rib: '#942228', jq: ['#22201E', '#D83B74', '#3B6E7C', '#E6C27A', '#FAF8F4'] },
  { name: 'Bosque Invernal', body: '#2F4F3B', rib: '#1C3325', jq: ['#2F4F3B', '#FAF8F4', '#8E9E6B', '#C2593F', '#DFD5C5'] },
  { name: 'Otoño Terracota', body: '#C2593F', rib: '#5C3A28', jq: ['#C2593F', '#FAF8F4', '#D49B35', '#5C3A28', '#E8C5A5'] },
  { name: 'Escandinavo Pastel', body: '#FAF8F4', rib: '#9FB4D1', jq: ['#FAF8F4', '#9FB4D1', '#EAB7A8', '#9CC2B3', '#B39BC4'] },
  { name: 'Crema & Café', body: '#DFD5C5', rib: '#42281A', jq: ['#DFD5C5', '#42281A', '#8C5828', '#FAF8F4', '#B0A494'] },
  { name: 'Retro 70s', body: '#D49B35', rib: '#5C3A28', jq: ['#D49B35', '#5C3A28', '#C2593F', '#FAF8F4', '#677848'] },
];

// Paleta por defecto independiente para las miniaturas de las 48 plantillas
export const TEMPLATE_THUMB_PALETTE = ['#F3EFE6', '#2B3F5C', '#C2593F', '#6E8CA6', '#1B283D'];

// Carta curada de ovillos comerciales reales (para matching CIE Delta E)
export const COMMERCIAL_YARNS: CommercialYarnShade[] = [
  // DROPS Lima / Nepal
  { brand: 'DROPS', line: 'Lima', code: '0100', name: 'Crudo Natural', hex: '#F3EEE4' },
  { brand: 'DROPS', line: 'Lima', code: '0619', name: 'Beige Arena', hex: '#D8C7AF' },
  { brand: 'DROPS', line: 'Lima', code: '5610', name: 'Marrón Roble', hex: '#5D3C2B' },
  { brand: 'DROPS', line: 'Lima', code: '9015', name: 'Gris Grafito', hex: '#4B4B4D' },
  { brand: 'DROPS', line: 'Lima', code: '8903', name: 'Negro Carbón', hex: '#1E1D1C' },
  { brand: 'DROPS', line: 'Lima', code: '4305', name: 'Azul Marino Nórdico', hex: '#283D5B' },
  { brand: 'DROPS', line: 'Lima', code: '9024', name: 'Azul Niebla', hex: '#6F8CA5' },
  { brand: 'DROPS', line: 'Lima', code: '3609', name: 'Rojo Teja', hex: '#B94334' },
  { brand: 'DROPS', line: 'Lima', code: '2923', name: 'Ocre Mostaza', hex: '#CF9636' },
  { brand: 'DROPS', line: 'Lima', code: '7810', name: 'Verde Musgo', hex: '#4C6444' },
  { brand: 'DROPS', line: 'Lima', code: '7219', name: 'Pistacho Suave', hex: '#9DB28C' },
  { brand: 'DROPS', line: 'Lima', code: '6235', name: 'Rosa Palo', hex: '#DFADA4' },
  // Revesderecho Merino / Cotton
  { brand: 'Revesderecho', line: 'Merino', code: 'RD-01', name: 'Marfil Austral', hex: '#F8F4EC' },
  { brand: 'Revesderecho', line: 'Merino', code: 'RD-14', name: 'Terracota Atacama', hex: '#C2593F' },
  { brand: 'Revesderecho', line: 'Merino', code: 'RD-22', name: 'Azul Fiordo', hex: '#344E6C' },
  { brand: 'Revesderecho', line: 'Merino', code: 'RD-31', name: 'Bosque Valdiviano', hex: '#2D4C3B' },
  { brand: 'Revesderecho', line: 'Merino', code: 'RD-45', name: 'Fucsia Andino', hex: '#C83B6D' },
  { brand: 'Revesderecho', line: 'Merino', code: 'RD-52', name: 'Canela Tostada', hex: '#8E5834' },
  // Katia Merino Classic
  { brand: 'Katia', line: 'Merino Classic', code: '001', name: 'Blanco Nieve', hex: '#FAF8F5' },
  { brand: 'Katia', line: 'Merino Classic', code: '017', name: 'Burdeo Vino', hex: '#7A2029' },
  { brand: 'Katia', line: 'Merino Classic', code: '029', name: 'Turquesa Profundo', hex: '#2D6774' },
  { brand: 'Katia', line: 'Merino Classic', code: '042', name: 'Caldera / Óxido', hex: '#A4442C' },
  { brand: 'Katia', line: 'Merino Classic', code: '055', name: 'Gris Perla', hex: '#C5C1B8' },
  { brand: 'Katia', line: 'Merino Classic', code: '078', name: 'Lavanda Nórdica', hex: '#A492BA' },
  // Malabrigo Rios
  { brand: 'Malabrigo', line: 'Rios', code: '063', name: 'Natural', hex: '#EFE8D8' },
  { brand: 'Malabrigo', line: 'Rios', code: '035', name: 'Frank Ochre', hex: '#C6852A' },
  { brand: 'Malabrigo', line: 'Rios', code: '037', name: 'Lettuce', hex: '#6B8B48' },
  { brand: 'Malabrigo', line: 'Rios', code: '120', name: 'Lotus', hex: '#D88296' },
  { brand: 'Malabrigo', line: 'Rios', code: '850', name: 'Archangel', hex: '#9D3B46' },
  { brand: 'Malabrigo', line: 'Rios', code: '009', name: 'Polar Morn', hex: '#A2BACD' },
];
