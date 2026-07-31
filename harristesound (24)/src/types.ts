export interface Cantique {
  id: string;
  title: string;
  chorale: string;
  album: string; // This can refer to Album.name or custom string
  albumId?: string; // Reference to Album.id
  duration: string; // e.g. "3:45"
  audioUrl: string; // URL or mock
  category: 'Louange' | 'Adoration' | 'Pénitence' | 'Action de Grâce';
  image: string; // beautiful representation
  year: number;
  lyrics?: string;
  meaning?: string;
  language?: string;
}

export interface Album {
  id: string;
  name: string;
  chorale: string;
  image: string; // beautiful cover
  year: number;
  description?: string;
  isPublished?: boolean; // Indicateur de publication de l'album
}

export interface UserAuditeur {
  nom: string;
  prenom: string;
  emailOrPhone: string;
  pays: string;
  ville?: string;
  isPremium: boolean;
  premiumPaymentMethod?: string;
}

export interface InscriptionChoraleForm {
  nomChorale: string;
  nomEglise: string;
  ville: string;
  dateCreation: string;
  description: string;
  nomMaitreChoeur: string;
  nomPresidentEglise: string;
  telephone: string;
  email: string;
}
