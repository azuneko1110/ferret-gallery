export interface Artwork {
  id: string;
  title: string;
  image_url: string;
  thumbnail_url: string | null;
  preview_url: string | null;
  description: string | null;
  tags: string[];
  created_at: string;
}

export interface ArtworkComment {
  id: string;
  user_id: string | null;
  content: string;
  created_at: string;
  updated_at: string;
  author_username: string;
}

/** The parts of the artwork page data that need a server round trip. */
export interface ArtworkDetails {
  favoriteCount: number;
  comments: ArtworkComment[];
  ratingAverage: number;
  ratingCount: number;
  userRating: number | null;
}

export interface Viewer {
  user: { id: string; username: string } | null;
  role: 'user' | 'admin' | null;
}
