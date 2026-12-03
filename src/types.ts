export type SongCategory = 
  | 'Alabanza' 
  | 'Adoración' 
  | 'Himno' 
  | 'Jóvenes' 
  | 'Especial' 
  | 'Comunión' 
  | 'Ofrenda';

export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string;
  tempo?: string;
  timeSignature?: string;
  category: SongCategory;
  content: string; // Lyrics with embedded chords like [G] [Em] [C] [D] or section headers [Verso 1], [Coro]
  youtubeUrl?: string;
  audioUrl?: string;
  notes?: string;
  isFavorite?: boolean;
  tags: string[];
  contributorName?: string;
  churchName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalNote {
  id: string;
  title: string;
  content: string;
  category?: 'Ensayo' | 'Letra / Acordes' | 'Devocional' | 'Arreglo Vocal' | 'General';
  color?: 'purple' | 'amber' | 'emerald' | 'blue' | 'rose';
  isPinned?: boolean;
  songIdReference?: string;
  songTitleReference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChurchChatMessage {
  id: string;
  churchId: string;
  authorUid: string;
  authorName: string;
  authorRole: ChurchRole;
  authorInstrument?: InstrumentType;
  authorPhotoURL?: string;
  message: string;
  attachedSongId?: string;
  attachedSongTitle?: string;
  attachedSongKey?: string;
  type?: 'text' | 'announcement' | 'setlist' | 'devotional' | 'prayer';
  createdAt: string;
  likes?: string[];
}

export interface SongHistoryItem {
  songId: string;
  title: string;
  artist: string;
  key: string;
  category: SongCategory;
  viewedAt: string;
}

export type CultoDay = string;

export type MinistryRoleType = 
  | 'Voz Principal'
  | 'Líder / Director'
  | 'Guitarra Acústica'
  | 'Guitarra Eléctrica'
  | 'Bajo Eléctrico'
  | 'Batería / Percusión'
  | 'Piano / Teclados'
  | 'Coros / Armonías'
  | 'Sonido / Consola'
  | 'Proyección / Multimedia'
  | 'Transmisión / Streaming'
  | 'Músico Invitado';

export type MusicianAssignmentStatus = 'confirmed' | 'pending' | 'declined' | 'tentative';

export type AppNotificationType = 
  | 'shift_assigned'
  | 'shift_reminder'
  | 'shift_confirmed'
  | 'shift_declined'
  | 'repertoire_updated'
  | 'general_announcement';

export interface AppNotification {
  id: string;
  churchId: string;
  recipientUid?: string;       // target user UID, or undefined if for all church team members
  recipientName?: string;      // member name
  recipientRole?: string;      // assigned ministry role
  cultoDay?: CultoDay;
  cultoTitle?: string;
  serviceDate?: string;
  rehearsalTime?: string;
  type: AppNotificationType;
  title: string;
  message: string;
  senderUid: string;
  senderName: string;
  senderRole?: string;
  readBy: string[];            // UIDs who marked as read
  status?: MusicianAssignmentStatus;
  assignmentId?: string;       // related MusicianRosterAssignment.id
  createdAt: string;
  actionUrl?: string;
}

export interface MusicianRosterAssignment {
  id: string;
  cultoDay: string;
  memberName: string;
  memberUid?: string;
  memberPhone?: string;
  memberEmail?: string;
  role: MinistryRoleType | string;
  instrument?: InstrumentType | string;
  status: MusicianAssignmentStatus;
  confirmedAt?: string;
  declineReason?: string;
  notes?: string;
  assignedBy?: string;
  assignedAt?: string;
}

export interface CultoService {
  id: string;
  day: CultoDay;
  weeklyDay?: number;
  title: string;
  subtitle: string;
  time?: string;
  badge?: string;
  date?: string;
  worshipLeader?: string;
  musicians?: string;
  rehearsalDateTime?: string; // e.g. "Domingo 8:30 AM" or "Jueves 7:30 PM"
  roster?: MusicianRosterAssignment[];
  rosterLocked?: boolean;
  notes?: string;
  songIds: string[];
  activeSongIndex: number;
  updatedAt: string;
  publication?: 'Publicado' | 'Borrador';
}

export const DEFAULT_CULTOS: Record<string, CultoService> = {
  martes: {
    id: 'culto-martes',
    day: 'martes',
    title: 'Martes de Oración y Doctrina',
    subtitle: 'Noche de Intercesión y Alabanza',
    time: '7:00 PM',
    badge: 'Oración & Doctrina',
    date: 'Todos los Martes 7:00 PM',
    rehearsalDateTime: 'Martes 6:15 PM',
    worshipLeader: 'Ministerio de Alabanza CFA',
    musicians: 'Teclado, Guitarra Acústica, Batería, Voces',
    notes: 'Enfoque en cánticos de adoración e intercesión profunda.',
    songIds: ['song-1', 'song-4', 'song-8', 'song-11'],
    activeSongIndex: 0,
    updatedAt: new Date().toISOString(),
    roster: [
      {
        id: 'rost-mar-1',
        cultoDay: 'martes',
        memberName: 'Pastor Carlos Gómez',
        role: 'Líder / Director',
        instrument: 'Director / Líder',
        status: 'confirmed',
        confirmedAt: '2026-08-16T19:00:00Z',
        notes: 'Dirige oración de inicio e intercesión',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-mar-2',
        cultoDay: 'martes',
        memberName: 'Esteban Duarte',
        role: 'Piano / Teclados',
        instrument: 'Piano / Teclado',
        status: 'confirmed',
        confirmedAt: '2026-08-16T19:30:00Z',
        notes: 'Acompañamiento en pads y piano suave',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-mar-3',
        cultoDay: 'martes',
        memberName: 'Lucas Benítez',
        role: 'Guitarra Acústica',
        instrument: 'Guitarra Acústica',
        status: 'confirmed',
        confirmedAt: '2026-08-16T20:10:00Z',
        notes: 'Capo en traste 2 para temas en Re',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-mar-4',
        cultoDay: 'martes',
        memberName: 'Mateo Cardozo',
        role: 'Sonido / Consola',
        instrument: 'Sonido / Audiovisual',
        status: 'confirmed',
        confirmedAt: '2026-08-16T20:00:00Z',
        notes: 'Micrófonos de mano 1 y 2 activos',
        assignedBy: 'Liderazgo'
      }
    ]
  },
  jueves: {
    id: 'culto-jueves',
    day: 'jueves',
    title: 'Jueves de Estudio Bíblico',
    subtitle: 'Discipulado y Crecimiento Espiritual',
    time: '7:30 PM',
    badge: 'Estudio Bíblico',
    date: 'Todos los Jueves 7:30 PM',
    rehearsalDateTime: 'Jueves 6:45 PM',
    worshipLeader: 'Equipo de Alabanza CFA',
    musicians: 'Piano, Guitarra y Voces',
    notes: 'Tiempo de preparación de corazones para la Palabra.',
    songIds: ['song-2', 'song-6', 'song-14'],
    activeSongIndex: 0,
    updatedAt: new Date().toISOString(),
    roster: [
      {
        id: 'rost-jue-1',
        cultoDay: 'jueves',
        memberName: 'Ruth Benítez',
        role: 'Voz Principal',
        instrument: 'Voz Principal',
        status: 'confirmed',
        confirmedAt: '2026-08-16T18:00:00Z',
        notes: 'Dirige Cuán Grande es Él',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-jue-2',
        cultoDay: 'jueves',
        memberName: 'Esteban Duarte',
        role: 'Piano / Teclados',
        instrument: 'Piano / Teclado',
        status: 'confirmed',
        confirmedAt: '2026-08-16T18:15:00Z',
        notes: 'Intro en A para los himnos',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-jue-3',
        cultoDay: 'jueves',
        memberName: 'David Ramírez',
        role: 'Guitarra Acústica',
        instrument: 'Guitarra Acústica',
        status: 'pending',
        notes: 'Arpegios suaves',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-jue-4',
        cultoDay: 'jueves',
        memberName: 'Sofía Villalba',
        role: 'Proyección / Multimedia',
        instrument: 'Sonido / Audiovisual',
        status: 'confirmed',
        confirmedAt: '2026-08-16T19:00:00Z',
        notes: 'Letras con fondo azul sereno',
        assignedBy: 'Liderazgo'
      }
    ]
  },
  sabado: {
    id: 'culto-sabado',
    day: 'sabado',
    title: 'Sábado de Jóvenes - Conquistadores',
    subtitle: 'Alabanza y Adoración Juvenil',
    time: '6:00 PM',
    badge: 'Jóvenes CFA',
    date: 'Todos los Sábados 6:00 PM',
    rehearsalDateTime: 'Sábado 4:30 PM (Prueba de Sonido)',
    worshipLeader: 'Banda Juvenil CFA',
    musicians: 'Banda Completa: Eléctricas, Bajo, Batería, Sintetizador',
    notes: 'Alabanza dinámica, júbilo y adoración contemporánea.',
    songIds: ['song-10', 'song-13', 'song-16', 'song-3', 'song-7'],
    activeSongIndex: 0,
    updatedAt: new Date().toISOString(),
    roster: [
      {
        id: 'rost-sab-1',
        cultoDay: 'sabado',
        memberName: 'Kevin Martínez',
        role: 'Voz Principal',
        instrument: 'Voz Principal',
        status: 'confirmed',
        confirmedAt: '2026-08-16T17:00:00Z',
        notes: 'Coordinar con batería en el conteo de temas rápidos',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-sab-2',
        cultoDay: 'sabado',
        memberName: 'Matías Silva',
        role: 'Guitarra Eléctrica',
        instrument: 'Guitarra Eléctrica',
        status: 'confirmed',
        confirmedAt: '2026-08-16T17:20:00Z',
        notes: 'Lead en Fiesta y Gracia Sublime',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-sab-3',
        cultoDay: 'sabado',
        memberName: 'Pablo Rojas',
        role: 'Bajo Eléctrico',
        instrument: 'Bajo',
        status: 'confirmed',
        confirmedAt: '2026-08-16T17:45:00Z',
        notes: 'Groove dinámico',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-sab-4',
        cultoDay: 'sabado',
        memberName: 'Nicolás Gómez',
        role: 'Batería / Percusión',
        instrument: 'Batería / Percusión',
        status: 'pending',
        notes: 'Traer baquetas y metrónomo in-ear 128 BPM',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-sab-5',
        cultoDay: 'sabado',
        memberName: 'Facundo Cabrera',
        role: 'Piano / Teclados',
        instrument: 'Piano / Teclado',
        status: 'confirmed',
        confirmedAt: '2026-08-16T18:00:00Z',
        notes: 'Sintetizador y pads enérgicos',
        assignedBy: 'Liderazgo'
      },
      {
        id: 'rost-sab-6',
        cultoDay: 'sabado',
        memberName: 'Thiago Benítez',
        role: 'Sonido / Consola',
        instrument: 'Sonido / Audiovisual',
        status: 'confirmed',
        confirmedAt: '2026-08-16T18:30:00Z',
        notes: 'Monitoreo auxiliar 3 para coros',
        assignedBy: 'Liderazgo'
      }
    ]
  },
  domingo_manana: {
    id: 'culto-domingo_manana',
    day: 'domingo_manana',
    title: 'Domingo Mañana - Culto Principal',
    subtitle: 'Celebración y Santa Cena',
    time: '10:00 AM',
    badge: 'Culto Principal',
    date: 'Todos los Domingos 10:00 AM',
    rehearsalDateTime: 'Domingo 8:30 AM (Ensayo General y Oración)',
    worshipLeader: 'Dirección General de Alabanza',
    musicians: 'Banda Completa y Coro',
    notes: 'Culto central con himnos solemnes y alabanzas de júbilo.',
    songIds: ['song-1', 'song-2', 'song-3', 'song-4', 'song-5', 'song-9'],
    activeSongIndex: 0,
    updatedAt: new Date().toISOString(),
    roster: [
      {
        id: 'rost-dom-1',
        cultoDay: 'domingo_manana',
        memberName: 'Marcos Vidal Benítez',
        role: 'Voz Principal',
        instrument: 'Voz Principal',
        status: 'confirmed',
        confirmedAt: '2026-08-16T15:00:00Z',
        notes: 'Voz líder en Bondad de Dios y Way Maker',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-2',
        cultoDay: 'domingo_manana',
        memberName: 'Andrea Morales',
        role: 'Coros / Armonías',
        instrument: 'Coro / Armonías',
        status: 'confirmed',
        confirmedAt: '2026-08-16T15:10:00Z',
        notes: 'Armonía 2da voz (Contralto)',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-3',
        cultoDay: 'domingo_manana',
        memberName: 'David Ramírez',
        role: 'Guitarra Eléctrica',
        instrument: 'Guitarra Eléctrica',
        status: 'confirmed',
        confirmedAt: '2026-08-16T16:00:00Z',
        notes: 'Swelling y delay en puente de Cuán Grande',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-4',
        cultoDay: 'domingo_manana',
        memberName: 'Lucas Benítez',
        role: 'Guitarra Acústica',
        instrument: 'Guitarra Acústica',
        status: 'confirmed',
        confirmedAt: '2026-08-16T16:20:00Z',
        notes: 'Ritmo en 4/4 y rasgueo dinámico',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-5',
        cultoDay: 'domingo_manana',
        memberName: 'Daniel Giménez',
        role: 'Bajo Eléctrico',
        instrument: 'Bajo',
        status: 'confirmed',
        confirmedAt: '2026-08-16T16:45:00Z',
        notes: 'Bajo 5 cuerdas',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-6',
        cultoDay: 'domingo_manana',
        memberName: 'Samuel Ortiz',
        role: 'Batería / Percusión',
        instrument: 'Batería / Percusión',
        status: 'confirmed',
        confirmedAt: '2026-08-16T17:00:00Z',
        notes: 'Metrónomo con click visual compartido',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-7',
        cultoDay: 'domingo_manana',
        memberName: 'Esteban Duarte',
        role: 'Piano / Teclados',
        instrument: 'Piano / Teclado',
        status: 'pending',
        notes: 'Pads atmosféricos para la Santa Cena',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-8',
        cultoDay: 'domingo_manana',
        memberName: 'Mateo Cardozo',
        role: 'Sonido / Consola',
        instrument: 'Sonido / Audiovisual',
        status: 'confirmed',
        confirmedAt: '2026-08-16T18:00:00Z',
        notes: 'Balance general y grabación para streaming',
        assignedBy: 'Director'
      },
      {
        id: 'rost-dom-9',
        cultoDay: 'domingo_manana',
        memberName: 'Sofía Villalba',
        role: 'Proyección / Multimedia',
        instrument: 'Sonido / Audiovisual',
        status: 'pending',
        notes: 'Lanzar diapositivas en sincronía',
        assignedBy: 'Director'
      }
    ]
  },
  domingo_tarde: {
    id: 'culto-domingo_tarde',
    day: 'domingo_tarde',
    title: 'Domingo Tarde - Culto Vespertino',
    subtitle: 'Noche de Avivamiento y Familia',
    time: '6:00 PM',
    badge: 'Culto Vespertino',
    date: 'Todos los Domingos 6:00 PM',
    rehearsalDateTime: 'Domingo 5:00 PM',
    worshipLeader: 'Ministerio de Alabanza CFA',
    musicians: 'Banda Principal',
    notes: 'Tiempo de gratitud y renovación de fuerzas.',
    songIds: ['song-7', 'song-8', 'song-12', 'song-15'],
    activeSongIndex: 0,
    updatedAt: new Date().toISOString(),
    roster: [
      {
        id: 'rost-domt-1',
        cultoDay: 'domingo_tarde',
        memberName: 'Lucas Benítez',
        role: 'Líder / Director',
        instrument: 'Director / Líder',
        status: 'confirmed',
        confirmedAt: '2026-08-16T16:00:00Z',
        notes: 'Voz líder y guitarra acústica',
        assignedBy: 'Director'
      },
      {
        id: 'rost-domt-2',
        cultoDay: 'domingo_tarde',
        memberName: 'Matías Silva',
        role: 'Guitarra Eléctrica',
        instrument: 'Guitarra Eléctrica',
        status: 'confirmed',
        confirmedAt: '2026-08-16T16:30:00Z',
        notes: 'Solos y armonías',
        assignedBy: 'Director'
      },
      {
        id: 'rost-domt-3',
        cultoDay: 'domingo_tarde',
        memberName: 'Pablo Rojas',
        role: 'Bajo Eléctrico',
        instrument: 'Bajo',
        status: 'confirmed',
        confirmedAt: '2026-08-16T17:15:00Z',
        notes: 'Base sólida',
        assignedBy: 'Director'
      },
      {
        id: 'rost-domt-4',
        cultoDay: 'domingo_tarde',
        memberName: 'Samuel Ortiz',
        role: 'Batería / Percusión',
        instrument: 'Batería / Percusión',
        status: 'confirmed',
        confirmedAt: '2026-08-16T17:20:00Z',
        notes: 'Dinámica de adoración',
        assignedBy: 'Director'
      },
      {
        id: 'rost-domt-5',
        cultoDay: 'domingo_tarde',
        memberName: 'Thiago Benítez',
        role: 'Sonido / Consola',
        instrument: 'Sonido / Audiovisual',
        status: 'confirmed',
        confirmedAt: '2026-08-16T17:40:00Z',
        notes: 'Consola principal y monitoreo',
        assignedBy: 'Director'
      }
    ]
  }
};

export interface ScannedSongItem {
  songNumber?: string;
  title: string;
  artist: string;
  key: string;
  tempo?: string;
  timeSignature?: string;
  category: SongCategory;
  content: string;
  notes?: string;
  selectedForImport?: boolean;
}

export interface SongScanBatchResult {
  bookOrPageTitle?: string;
  pageNumber?: string;
  totalDetected: number;
  songs: ScannedSongItem[];
}

export interface SongScanResult {
  title: string;
  artist: string;
  key: string;
  tempo: string;
  timeSignature: string;
  category: SongCategory;
  content: string;
  notes: string;
  bookOrPageTitle?: string;
  pageNumber?: string;
  songs?: ScannedSongItem[];
}

export interface WebSearchResult {
  title: string;
  artist: string;
  key: string;
  tempo: string;
  category: SongCategory;
  content: string;
  sourceUrl?: string;
  notes?: string;
}

export interface TransposeOptions {
  originalKey: string;
  targetKey: string;
  semitones: number;
}

export type ChurchRole = 
  | 'Director de Alabanza' 
  | 'Líder de Alabanza'
  | 'Baterista'
  | 'Bajista'
  | 'Guitarrista'
  | 'Pianista / Tecladista'
  | 'Corista'
  | 'Voz Principal'
  | 'Músico / Instrumentista' 
  | 'Músicos'
  | 'Voz / Corista' 
  | 'Administrador / Pastor' 
  | 'Sonidista / Multimedia'
  | 'Músico Invitado';

export type InstrumentType = 
  | 'Batería / Percusión'
  | 'Bajo'
  | 'Guitarra Acústica'
  | 'Guitarra Eléctrica'
  | 'Piano / Teclado'
  | 'Voz Principal'
  | 'Coro / Armonías'
  | 'Voz / Coros'
  | 'Saxofón / Viento'
  | 'Violín / Cuerdas'
  | 'Director / Líder'
  | 'Sonido / Audiovisual'
  | 'Instrumento General'
  | 'Otro';

export interface MusicianRango {
  id: string;
  name: string;
  role: ChurchRole;
  instrument: InstrumentType;
  emoji: string;
  badgeColor: string;
  description: string;
}

export const MUSICIAN_RANGOS: MusicianRango[] = [
  {
    id: 'lider',
    name: 'Líder de Alabanza',
    role: 'Líder de Alabanza',
    instrument: 'Director / Líder',
    emoji: '👑',
    badgeColor: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/50',
    description: 'Dirección espiritual, coordinación de repertorios y liderazgo de banda'
  },
  {
    id: 'baterista',
    name: 'Baterista',
    role: 'Baterista',
    instrument: 'Batería / Percusión',
    emoji: '🥁',
    badgeColor: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700/50',
    description: 'Batería acústica/electrónica, loops, pads de percusión y ritmo'
  },
  {
    id: 'bajista',
    name: 'Bajista',
    role: 'Bajista',
    instrument: 'Bajo',
    emoji: '🎸',
    badgeColor: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700/50',
    description: 'Bajo eléctrico de 4/5/6 cuerdas, líneas armónicas y base rítmica'
  },
  {
    id: 'pianista',
    name: 'Pianista / Teclados',
    role: 'Pianista / Tecladista',
    instrument: 'Piano / Teclado',
    emoji: '🎹',
    badgeColor: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-700/50',
    description: 'Piano de cola, teclado Rhodes, pads ambientales y sintetizadores'
  },
  {
    id: 'guitarrista',
    name: 'Guitarrista',
    role: 'Guitarrista',
    instrument: 'Guitarra Acústica',
    emoji: '🎸',
    badgeColor: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-700/50',
    description: 'Guitarra acústica folk, guitarra eléctrica lead o rítmica'
  },
  {
    id: 'corista',
    name: 'Corista / Voces',
    role: 'Corista',
    instrument: 'Coro / Armonías',
    emoji: '🎤',
    badgeColor: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700/50',
    description: 'Coros, armonías vocales (soprano, contralto, tenor), contracantos'
  },
  {
    id: 'voz_principal',
    name: 'Voz Principal',
    role: 'Voz Principal',
    instrument: 'Voz Principal',
    emoji: '🎙️',
    badgeColor: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-300 dark:border-fuchsia-700/50',
    description: 'Solista, voz guía de cánticos y ministración congregacional'
  },
  {
    id: 'musicos',
    name: 'Músicos (General)',
    role: 'Músicos',
    instrument: 'Instrumento General',
    emoji: '🎵',
    badgeColor: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/50',
    description: 'Músico instrumentista, multi-instrumentista o músico en rotación'
  },
  {
    id: 'sonido',
    name: 'Sonidista / Multimedia',
    role: 'Sonidista / Multimedia',
    instrument: 'Sonido / Audiovisual',
    emoji: '🎚️',
    badgeColor: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700/50',
    description: 'Consola de sonido, monitores in-ear, proyección y streaming'
  },
  {
    id: 'pastor',
    name: 'Pastor / Administrador',
    role: 'Administrador / Pastor',
    instrument: 'Otro',
    emoji: '📖',
    badgeColor: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700/50',
    description: 'Liderazgo pastoral, liturgia ministerial y administración'
  }
];

export interface ChurchMember {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: ChurchRole;
  instrument: InstrumentType;
  joinedAt: string;
}

export interface Church {
  id: string;
  name: string;
  city?: string;
  country?: string;
  inviteCode: string; // e.g. "CFA-901"
  ownerId: string;
  ownerEmail?: string;
  members: ChurchMember[];
  cultos?: Record<CultoDay, CultoService>;
  createdAt: string;
  updatedAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  instrument: InstrumentType;
  role: ChurchRole;
  activeChurchId?: string;
  joinedChurchIds: string[];
  createdAt: string;
}

/**
 * Checks if a user has Pastor, Worship Leader, or Church Admin permissions
 */
export function isUserLeaderOrPastor(userProfile?: UserProfile | null, church?: Church | null): boolean {
  if (!userProfile) return false;
  
  // Church owner is always full admin/leader
  if (church && church.ownerId === userProfile.uid) {
    return true;
  }

  // Check specific member role in the church
  if (church && church.members) {
    const member = church.members.find(m => m.uid === userProfile.uid);
    if (member) {
      return (
        member.role === 'Administrador / Pastor' ||
        member.role === 'Líder de Alabanza' ||
        member.role === 'Director de Alabanza'
      );
    }
  }

  // Fallback to user's global profile role
  return (
    userProfile.role === 'Administrador / Pastor' ||
    userProfile.role === 'Líder de Alabanza' ||
    userProfile.role === 'Director de Alabanza'
  );
}

// ================= PROJECTION & HOLYRICS TYPES =================

export type SlideSectionType = 
  | 'verse' 
  | 'chorus' 
  | 'bridge' 
  | 'pre-chorus' 
  | 'intro' 
  | 'outro' 
  | 'solo' 
  | 'blank' 
  | 'custom';

export interface ProjectionSlide {
  id: string;
  type: SlideSectionType;
  title: string; // e.g. "Coro", "Estrofa 1", "Puente"
  lines: string[];
  chordsLines?: string[];
  rawText: string;
}

export interface ProjectionBackground {
  id: string;
  name: string;
  type: 'gradient' | 'image' | 'color';
  value: string; // CSS gradient string or Image URL / base64
  category: 'worship-motion' | 'stained-glass' | 'abstract-dark' | 'celestial' | 'custom';
  thumbnail?: string;
}

export type ProjectionFontId = 
  | 'montserrat' 
  | 'inter' 
  | 'poppins' 
  | 'outfit' 
  | 'cinzel' 
  | 'playfair' 
  | 'lora' 
  | 'raleway'
  | 'unbounded'
  | 'sans' 
  | 'display' 
  | 'serif' 
  | 'mono';

export interface ProjectionSettings {
  backgroundId: string;
  customBackgrounds: ProjectionBackground[];
  overlayOpacity: number; // 0 to 0.9
  fontSize: number; // in px (e.g. 36 - 120)
  fontFamily: ProjectionFontId;
  textShadow: boolean;
  shadowColor: string; // Hex color e.g. #000000, #1e1b4b, #38bdf8, etc.
  shadowOpacity: number; // 0 to 1
  shadowBlur: number; // 0 to 40 px
  shadowDistance: number; // 0 to 20 px
  uppercase: boolean;
  alignment: 'center' | 'bottom' | 'top'; // bottom is perfect for lower thirds/stream
  textColor: string;
  lineHeight: number;
}

export interface ProjectionState {
  songId?: string;
  songTitle: string;
  songArtist: string;
  songKey?: string;
  currentSlideIndex: number;
  slides: ProjectionSlide[];
  isBlackout: boolean;
  isClearText: boolean;
  isLogoScreen: boolean;
  churchName?: string;
  settings: ProjectionSettings;
  updatedAt: number;
}

// ================= REALTIME MULTI-CHURCH LIVE BAND SYNC =================

export type LiveCueType = 
  | 'NONE'
  | 'REPEAT_SECTION'    // 🔄 "Repetir Sección / Coro"
  | 'BUILD_UP'           // 📈 "Crescendo / Subir Intensidad"
  | 'FADEOUT'            // 📉 "Suave / Caída a Piano"
  | 'STOP'               // 🛑 "Corte en Seco en Tiempo 4"
  | 'SOLO'               // 🎸 "Solo Instrumental"
  | 'MODULATE'           // ⬆️ "Modular / Subir 1/2 Tono"
  | 'FREE_WORSHIP';      // ✨ "Ministración Libre / Espontáneo"

export type MusicianViewType = 
  | 'bass'       // 🎸 Bajista (Root notes, tabs, grooves, notas de paso)
  | 'drum'       // 🥁 Baterista (BPM, bloques de estructura, fills, acentos, metrónomo visual)
  | 'harmonic'   // 🎹🎸 Pianista / Guitarrista (Acordes extendidos, Capo automático, arpegios)
  | 'vocal'      // 🎤 Coristas / Voz Principal (Letra gigante, armonías 2da voz/unísono, dinámicas)
  | 'atril'      // 🎼 Atril Completo (Acordes + Letras tradicionales)
  | 'projection' // 🖥️ Pantalla / Proyector (Letra limpia, Chromakey, OBS/vMix)
  | 'stems';     // 🎛️ Mezclador de Pistas Aisladas

export interface RealtimeBandPayload {
  sessionId: string; // e.g. "culto_cfa_central_20260817"
  songId: string;
  songTitle: string;
  songArtist: string;
  key: string;
  bpm: number;
  timeSignature: string;
  currentSection: string; // e.g. "CHORUS_1", "VERSE_2", "BRIDGE"
  activeSlideIndex: number;
  scrollRatio: number; // 0.0 to 1.0 for synchronized auto-scroll
  activeCue: LiveCueType;
  cueCustomText?: string;
  isMetronomeRunning: boolean;
  metronomeSilentMode: boolean;
  currentBeat: number;
  totalBeats: number;
  leaderName: string;
  leaderRole: string;
  timestamp: number;
}

export interface OfflineRepertoireCache {
  churchId: string;
  cultoDay: string;
  cultoTitle: string;
  cachedAt: string;
  songs: Song[];
  isFullyCached: boolean;
}

// ================= SERMON THEME AI SETLIST GENERATOR TYPES =================

export type WorshipMomentType = 
  | 'Apertura / Alabanza Dinámica'
  | 'Júbilo / Celebración'
  | 'Transición / Oración'
  | 'Adoración Íntima / Profunda'
  | 'Ministración / Llamado al Altar'
  | 'Ofrenda / Gratitud'
  | 'Comunión / Santa Cena'
  | 'Salida / Celebración Final';

export interface SermonSetlistRequest {
  sermonTopic: string;
  biblePassage?: string;
  serviceType?: string;
  songsCount?: number;
  worshipAtmosphere?: string;
  preferredKeys?: string[];
  includeLocalSongsOnly?: boolean;
}

export interface SermonSetlistItem {
  order: number;
  title: string;
  artist: string;
  moment: WorshipMomentType | string;
  key: string;
  tempo: string;
  timeSignature: string;
  category: SongCategory | string;
  thematicMatch: string; // Spiritual rationale linking to sermon
  biblicalConnection?: string; // Verse or biblical concept
  transitionTip?: string; // Musician modulation / musical cue
  content: string; // Lyrics and chords in brackets [G] [Em] [C] [D]
  matchedLocalSongId?: string; // If matched from local songbook
  isImported?: boolean;
}

export interface SermonSetlistResult {
  sermonTopic: string;
  biblePassage?: string;
  serviceType?: string;
  thematicSummary: string; // Theological summary of the service theme
  suggestedOpeningPrayer: string;
  suggestedScripturesToRead: string[];
  suggestedAltarCallVerse?: string;
  keyProgressionSummary: string; // e.g. "G -> Em -> C -> D -> F"
  songs: SermonSetlistItem[];
  generatedAt: string;
}

