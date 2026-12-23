export interface Illustration {
  id: string;
  title: string;
  imageUrl: string;
  description: string;
  tags: string[];
}

export const illustrations: Illustration[] = [
  {
    id: '1',
    title: 'Moonlight Guardian',
    imageUrl:
      'https://images.pexels.com/photos/3752214/pexels-photo-3752214.jpeg?auto=compress&cs=tinysrgb&w=800',
    description:
      'A mysterious guardian spirit watching over the night sky, illuminated by the soft glow of the moon.',
    tags: ['fantasy', 'night', 'spirit', 'magical'],
  },
  {
    id: '2',
    title: 'Cherry Blossom Princess',
    imageUrl:
      'https://images.pexels.com/photos/2070033/pexels-photo-2070033.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'An elegant princess standing amidst falling cherry blossom petals in spring.',
    tags: ['princess', 'spring', 'sakura', 'elegant'],
  },
  {
    id: '3',
    title: 'Cyberpunk Warrior',
    imageUrl:
      'https://images.pexels.com/photos/3861458/pexels-photo-3861458.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'A futuristic warrior with neon-lit armor in a sprawling cyberpunk city.',
    tags: ['cyberpunk', 'futuristic', 'neon', 'warrior'],
  },
  {
    id: '4',
    title: 'Ocean Spirit',
    imageUrl:
      'https://images.pexels.com/photos/3225517/pexels-photo-3225517.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'A serene water spirit rising from the ocean waves at sunset.',
    tags: ['ocean', 'spirit', 'sunset', 'magical'],
  },
  {
    id: '5',
    title: 'Forest Fairy',
    imageUrl:
      'https://images.pexels.com/photos/1054218/pexels-photo-1054218.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'A tiny fairy playing among the ancient trees of an enchanted forest.',
    tags: ['fairy', 'forest', 'magical', 'cute'],
  },
  {
    id: '6',
    title: 'Steampunk Inventor',
    imageUrl:
      'https://images.pexels.com/photos/258045/pexels-photo-258045.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'A brilliant inventor working on clockwork mechanisms in her steampunk workshop.',
    tags: ['steampunk', 'inventor', 'mechanical', 'vintage'],
  },
  {
    id: '7',
    title: 'Dragon Rider',
    imageUrl:
      'https://images.pexels.com/photos/208745/pexels-photo-208745.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'A brave adventurer soaring through clouds on the back of a majestic dragon.',
    tags: ['dragon', 'adventure', 'flying', 'epic'],
  },
  {
    id: '8',
    title: 'Winter Mage',
    imageUrl:
      'https://images.pexels.com/photos/1498647/pexels-photo-1498647.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'A powerful ice mage casting spells in a frozen winter wonderland.',
    tags: ['winter', 'magic', 'ice', 'powerful'],
  },
  {
    id: '9',
    title: 'Space Explorer',
    imageUrl:
      'https://images.pexels.com/photos/7130555/pexels-photo-7130555.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'An astronaut discovering new worlds in the far reaches of space.',
    tags: ['space', 'scifi', 'exploration', 'stars'],
  },
  {
    id: '10',
    title: 'Samurai Spirit',
    imageUrl:
      'https://images.pexels.com/photos/573910/pexels-photo-573910.jpeg?auto=compress&cs=tinysrgb&w=800',
    description: 'A noble samurai standing ready beneath cherry blossoms at dawn.',
    tags: ['samurai', 'warrior', 'japan', 'honor'],
  },
];

export function getAllTags(): string[] {
  const tagSet = new Set<string>();
  illustrations.forEach((img) => {
    img.tags.forEach((tag) => tagSet.add(tag));
  });
  return Array.from(tagSet).sort();
}
