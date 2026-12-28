// Arma el nombre "completo" que se le muestra al usuario para una presentación
// (ProductoVariante): plantilla + lo propio de esa variante (si tiene algo) +
// volumen. Ej. "Inca Kola Gordita 625ml" o, si no tiene nada propio más allá
// del volumen, "Inca Kola 3L". El volumen vive en cantidadGramaje/unidadGramaje,
// nunca dentro de 'nombre', así que nunca se repite.
//
// Esta es la ÚNICA función que debería armar el nombre para mostrar o buscar
// un producto en toda la app (Inventario, Vender, Fiados, Compras a
// mayoristas...). Si se necesita en un lugar nuevo, usar esta función en vez
// de leer `producto.nombre` directo, para que no se vuelva a romper cuando
// una variante no tiene nada propio que agregar al nombre de su plantilla.

export function formatearUnidadGramaje(unidad: string | null | undefined): string {
  if (!unidad) return '';
  return unidad === 'L' ? 'L' : unidad.toLowerCase();
}

export function nombreCompletoProducto(p: any): string {
  const base = (p?.producto?.nombreBase || '').trim();
  const nombre = (p?.nombre || '').trim();
  const gramaje = p?.cantidadGramaje
    ? `${p.cantidadGramaje}${formatearUnidadGramaje(p.unidadGramaje)}`
    : '';
  return [base, nombre, gramaje].filter(Boolean).join(' ').trim();
}

// Para armar índices de búsqueda: igual que nombreCompletoProducto pero sin el
// gramaje (el gramaje casi nunca es lo que alguien escribe para buscar, y
// agregarlo solo ensucia las coincidencias de texto).
export function textoBusquedaProducto(p: any): string {
  const base = (p?.producto?.nombreBase || '').trim();
  const nombre = (p?.nombre || '').trim();
  return [base, nombre].filter(Boolean).join(' ').trim();
}
