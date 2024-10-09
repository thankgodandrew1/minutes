export const formatLikes = (likes: number): string => {
  if (likes < 1000) return likes.toString();
  if (likes < 1_000_000) return (likes / 1000).toFixed(1) + 'k';
  return (likes / 1_000_000).toFixed(1) + 'M';
};
