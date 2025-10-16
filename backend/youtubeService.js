// youtubeService.js
const axios = require('axios');

const YOUTUBE_API_URL = 'https://www.googleapis.com/youtube/v3/search';

/**
 * Searches YouTube for videos based on a topic.
 * @param {string} topic - The topic to search for (e.g., "Quadratic Equations").
 * @param {string} apiKey - The YouTube API key.
 * @param {number} maxResults - The number of results to return.
 * @returns {Promise<Array|null>} A promise that resolves to an array of video objects or null on error.
 */
async function findYouTubeVideos(topic, apiKey, maxResults = 5) {
  // Refine the search query for better educational results
    const searchQuery = `${topic} tutorial for beginners`;

    const params = {
        part: 'snippet',
        q: searchQuery,
        key: apiKey,
        maxResults: maxResults,
        type: 'video', // Ensure we only get videos
    };

    try {
        const response = await axios.get(YOUTUBE_API_URL, { params });

        // Map the response data to a cleaner format
        const videos = response.data.items.map(item => ({
        title: item.snippet.title,
        videoId: item.id.videoId,
        url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
        thumbnail: item.snippet.thumbnails.default.url
        }));

        return videos;

    } catch (error) {
        console.error('Error fetching YouTube videos:', error.response ? error.response.data : error.message);
        return null; // Return null to indicate an error occurred
    }
}

module.exports = { findYouTubeVideos };
