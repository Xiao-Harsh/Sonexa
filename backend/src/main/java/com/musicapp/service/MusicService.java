package com.musicapp.service;

import com.musicapp.client.AudiusClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import org.springframework.web.util.UriUtils;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@Service
public class MusicService {

    private static final Logger log = LoggerFactory.getLogger(MusicService.class);

    private final AudiusClient audiusClient;
    private final RedisTemplate<String, Object> redisTemplate;

    public MusicService(AudiusClient audiusClient, RedisTemplate<String, Object> redisTemplate) {
        this.audiusClient = audiusClient;
        this.redisTemplate = redisTemplate;
    }

    public Map<String, Object> searchTracks(String query, Integer limit, Integer offset) {
        int count = limit == null ? 20 : limit;
        int start = offset == null ? 0 : offset;
        String term = query.trim();
        String key = "music:search:%s:%d:%d".formatted(term.toLowerCase(Locale.ROOT), count, start);
        String path = "/v1/tracks/search?query=%s&limit=%d&offset=%d"
                .formatted(UriUtils.encode(term, StandardCharsets.UTF_8), count, start);
        return cached(key, path, 10);
    }

    public Map<String, Object> getTrendingTracks(String genre, Integer limit, Integer offset) {
        int count = limit == null ? 20 : limit;
        int start = offset == null ? 0 : offset;
        String term = genre == null ? "" : genre.trim();
        String key = "music:trending:%s:%d:%d".formatted(term.toLowerCase(Locale.ROOT), count, start);
        String filter = term.isEmpty() ? "" : "genre=" + UriUtils.encode(term, StandardCharsets.UTF_8) + "&";
        return cached(key, "/v1/tracks/trending?" + filter + "limit=" + count + "&offset=" + start, 15);
    }

    public Map<String, Object> getTrackDetails(String trackId) {
        return cached("music:track:" + trackId, "/v1/tracks/" + trackId, 60);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> cached(String key, String path, long minutes) {
        boolean cacheAvailable = true;
        try {
            Object value = redisTemplate.opsForValue().get(key);
            if (value instanceof Map<?, ?> map && !map.containsKey("@class")) {
                return (Map<String, Object>) map;
            }
        } catch (Exception e) {
            cacheAvailable = false;
            log.warn("Redis read failed: {}", e.getMessage());
        }

        Map<String, Object> result = audiusClient.get(path, Map.class);
        if (cacheAvailable && result != null) {
            try {
                redisTemplate.opsForValue().set(key, result, minutes, TimeUnit.MINUTES);
            } catch (Exception e) {
                log.warn("Redis write failed: {}", e.getMessage());
            }
        }
        return result;
    }

    public String getStreamUrl(String trackId) {
        return audiusClient.getStreamUrl(trackId);
    }
}
