// src/utils/categoryIcons.ts — Mapeo de iconos originales para subcategorías y áreas

const SUBCATEGORY_ICON_FILES: Record<string, string> = {
  "1121538723": "media/ui/worlds/1121538714_icon.webp", // La Tierra
  "1121538725": "media/ui/icons/0015af14.png",          // Regiones
  "1121538727": "media/ui/icons/0015af18.png",          // Los mapas
  "1121538731": "media/ui/icons/0015af20.png",          // Microorganismos
  "1121538732": "media/ui/icons/0015af24.png",          // Plantas
  "1121538733": "media/ui/worlds/1121538715_icon.webp", // Animales
  "1121538738": "media/ui/icons/0015af28.png",          // Medios de transporte
  "1121538739": "media/ui/icons/0015af60.png",          // Medios de comunicación
  "1121538741": "media/ui/icons/0015af34.png",          // Aritmética
  "1121538742": "media/ui/icons/0015af38.png",          // Geometría
  "1121538743": "media/ui/icons/0015af3c.png",          // Probabilidad y estadística
  "1121538744": "media/ui/icons/0015af40.png",          // Unidades de medida
  "1121538745": "media/ui/worlds/1121538718_icon.webp", // Deportes y juegos
  "1121538747": "media/ui/worlds/1121538719_icon.webp", // Historia del mundo
  "1121538748": "media/ui/icons/0015af44.png",          // Historia de América
  "1121538749": "media/ui/icons/0015af48.png",          // Historia de España
  "1121538751": "media/ui/icons/0015af50.png",          // Población del mundo
  "1121538753": "media/ui/icons/0015af54.png",          // Organización política
  "1121538754": "media/ui/icons/0015af58.png",          // El mundo de las ideas
  "1121538757": "media/ui/icons/0015af5c.png",          // Grandes pensadores
  "1121538758": "media/ui/icons/0015af60.png",          // La comunicación humana
  "1121538759": "media/ui/icons/0015af64.png",          // Sonidos y letras
  "1121538761": "media/ui/icons/0015af6c.png",          // Significado de las palabras
  "1121538762": "media/ui/icons/0015af68.png",          // Expresión oral y escrita
  "1121538764": "media/ui/icons/0015af70.png",          // Escritores, obras y personajes
  "1121538765": "media/ui/icons/0015af74.png",          // Técnicas de estudio
  "1121538766": "media/ui/icons/0015af78.png",          // Dibujo y pintura
  "1121538767": "media/ui/icons/0015af48.png",          // Arquitectura
  "1121538769": "media/ui/icons/0015af7c.png",          // Música
  "1121545526": "media/ui/icons/0015af74.png",          // Área de estudio
  "1121547858": "media/ui/worlds/1121541368_icon.webp", // Juegos de palabras
};

export function getSubcategoryIconHtml(id: string, title: string): string {
  const file = SUBCATEGORY_ICON_FILES[id];
  if (file) {
    return `<img src="inti://localhost/${file}" class="sidebar-cat-img" alt="" loading="lazy" onerror="this.style.display='none'" />`;
  }
  const t = title.toLowerCase();
  let emoji = "📄";
  if (t.includes("programación") || t.includes("código") || t.includes("software")) emoji = "💻";
  else if (t.includes("robótica") || t.includes("robot")) emoji = "🤖";
  else if (t.includes("astronom") || t.includes("espacial") || t.includes("cosmos")) emoji = "🔭";
  else if (t.includes("ecolog") || t.includes("renovable") || t.includes("sostenib")) emoji = "🌱";
  else if (t.includes("país")) emoji = "🏳️";
  else if (t.includes("ciudad")) emoji = "🏙️";
  else if (t.includes("ambiente")) emoji = "🌿";
  else if (t.includes("vida")) emoji = "🧬";
  else if (t.includes("cuerpo")) emoji = "🫀";
  else if (t.includes("antiguo")) emoji = "🦕";
  else if (t.includes("universo")) emoji = "🪐";
  else if (t.includes("materia")) emoji = "⚗️";
  else if (t.includes("máquina")) emoji = "⚙️";
  else if (t.includes("científico")) emoji = "🔭";
  else if (t.includes("arte")) emoji = "🎨";
  else if (t.includes("imágenes")) emoji = "🎬";
  else if (t.includes("ciencia")) emoji = "🔬";
  else if (t.includes("geograf")) emoji = "🚸";
  else if (t.includes("deporte")) emoji = "🏋️";
  else if (t.includes("mundo")) emoji = "🌍";
  else if (t.includes("naturaleza")) emoji = "🦋";
  else if (t.includes("estudio")) emoji = "📚";
  else if (t.includes("relig")) emoji = "🕊️";
  else if (t.includes("mito")) emoji = "🐉";
  else if (t.includes("costumbre")) emoji = "🎭";
  else if (t.includes("econom")) emoji = "🏭";
  else if (t.includes("espectáculo")) emoji = "🎪";
  else if (t.includes("decorat")) emoji = "🏺";
  else if (t.includes("liter")) emoji = "📖";
  else if (t.includes("forma de")) emoji = "🔤";
  else if (t.includes("personaje")) emoji = "👑";
  else if (t.includes("juego")) emoji = "🧩";

  return `<span class="sidebar-cat-emoji">${emoji}</span>`;
}
