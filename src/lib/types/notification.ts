export interface ArtworkNotification {
  id: string;
  type: 'comment' | 'rating';
  illustration_id: string;
  artwork_image_url: string;
  artwork_title: string;
  actor_name: string;
  comment_preview: string | null;
  rating_value: number | null;
  is_read: boolean;
  created_at: string;
}
