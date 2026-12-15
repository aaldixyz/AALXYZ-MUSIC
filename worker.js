
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // YouTube music search
    if (
      url.pathname === "/api/youtube-search" &&
      request.method === "GET"
    ) {
      const query = url.searchParams.get("q")?.trim();

      if (!query) {
        return Response.json(
          { success: false, error: "Masukkan nama lagu atau artis." },
          { status: 400 }
        );
      }

      if (!env.YOUTUBE_API_KEY) {
        return Response.json(
          { success: false, error: "YouTube API key belum dipasang." },
          { status: 500 }
        );
      }

      try {
        const youtubeURL = new URL(
          "https://www.googleapis.com/youtube/v3/search"
        );

        youtubeURL.search = new URLSearchParams({
          part: "snippet",
          type: "video",
          maxResults: "15",
          q: `${query} music`,
          key: env.YOUTUBE_API_KEY
        });

        const response = await fetch(youtubeURL);
        const data = await response.json();

        if (!response.ok) {
          return Response.json(
            {
              success: false,
              error: data.error?.message || "YouTube API gagal."
            },
            { status: response.status }
          );
        }

        const results = (data.items || [])
          .filter(item => item.id?.videoId)
          .map(item => ({
            id: item.id.videoId,
            title: item.snippet.title,
            channel: item.snippet.channelTitle,
            thumbnail:
              item.snippet.thumbnails?.high?.url ||
              item.snippet.thumbnails?.medium?.url ||
              item.snippet.thumbnails?.default?.url
          }));

        return Response.json({
          success: true,
          results
        });

      } catch (error) {
        return Response.json(
          {
            success: false,
            error: "Terjadi kesalahan saat mencari musik."
          },
          { status: 500 }
        );
      }
    }

    // Serve website using Cloudflare Assets
    return env.ASSETS.fetch(request);
  }
};
