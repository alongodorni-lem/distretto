import mediaEmbeds from "../data/media-embeds.json";

export type MediaEmbed = {
  podcast?: { id: string; title: string };
  videos?: Array<{ id: string; title: string }>;
};

const embeds = mediaEmbeds as Record<string, MediaEmbed>;

export function mediaForPath(path: string): MediaEmbed | null {
  return embeds[path] || null;
}

export function spreakerEmbedUrl(episodeId: string) {
  return `https://widget.spreaker.com/player?episode_id=${encodeURIComponent(episodeId)}&theme=light&playlist=false&cover_image_url=https%3A%2F%2Fd3wo5wojvuv7l.cloudfront.net%2Ft_facebook_share%2Fimages.spreaker.com%2Foriginal%2F107477646ed945cbf0d4398a02a533d7.jpg`;
}

export function youtubeEmbedUrl(videoId: string) {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`;
}
