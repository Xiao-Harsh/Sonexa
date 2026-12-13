package com.musicapp.client;

import com.musicapp.exception.AudiusNetworkException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import org.springframework.web.util.UriUtils;
import java.util.ArrayList;
import java.util.List;

@Component
public class AudiusClient {

    private static final Logger log = LoggerFactory.getLogger(AudiusClient.class);
    private static final String REDIS_KEY = "audius:healthy-nodes";

    private final RestTemplate restTemplate;
    private final RedisTemplate<String, Object> redisTemplate;
    
    @Value("${audius.app-name:MyWebMusicPlayer}")
    private String appName;

    public AudiusClient(RestTemplate restTemplate, RedisTemplate<String, Object> redisTemplate) {
        this.restTemplate = restTemplate;
        this.redisTemplate = redisTemplate;
    }

    private List<String> getNodesPool() {
        List<String> nodes = new ArrayList<>();
        try {
            List<Object> rawNodes = redisTemplate.opsForList().range(REDIS_KEY, 0, 49);
            if (rawNodes != null && !rawNodes.isEmpty()) {
                for (Object obj : rawNodes) {
                    String s = obj.toString().trim();
                    if (isNode(s) && !s.contains("audius-dp.net.ua") && !s.contains("creatornode2.audius.co")) {
                        nodes.add(s);
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Failed to retrieve healthy nodes from Redis: {} - Using default bootstrap nodes", e.getMessage());
        }
        
        if (nodes.isEmpty()) {
            nodes.add("https://api.audius.co");
            nodes.add("https://discoveryprovider.audius.co");
        }
        return nodes;
    }

    public <T> T get(String path, Class<T> responseType) {
        List<String> nodes = getNodesPool();
        String separator = path.contains("?") ? "&" : "?";
        String pathWithApp = path + separator + "app_name=" + UriUtils.encode(appName, StandardCharsets.UTF_8);
        String gateway = "https://api.audius.co";
        var candidates = new java.util.LinkedHashSet<>(nodes.subList(0, Math.min(2, nodes.size())));
        candidates.add(gateway);
        for (String node : candidates) {
            try {
                T result = restTemplate.getForObject(URI.create(node + pathWithApp), responseType);
                if (result != null) return result;
            } catch (Exception e) {
                log.warn("Audius request to {} failed: {}", node, e.getClass().getSimpleName());
            }
        }

        throw new AudiusNetworkException("All healthy Audius nodes failed to respond. Audius network is currently unreachable.");
    }

    static boolean isNode(String node) {
        try {
            URI uri = URI.create(node);
            return "https".equals(uri.getScheme()) && uri.getHost() != null
                    && uri.getUserInfo() == null && uri.getQuery() == null && uri.getFragment() == null
                    && (uri.getPort() == -1 || uri.getPort() == 443)
                    && (uri.getPath().isEmpty() || uri.getPath().equals("/"));
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    public String getStreamUrl(String trackId) {
        List<String> nodes = getNodesPool();
        String selectedNode = "https://api.audius.co";
        if (!nodes.isEmpty()) {
            int randomIndex = java.util.concurrent.ThreadLocalRandom.current().nextInt(nodes.size());
            selectedNode = nodes.get(randomIndex);
        }
        log.info("Selected Audius node [{}] to stream track [{}]", selectedNode, trackId);
        return String.format("%s/v1/tracks/%s/stream?app_name=%s", selectedNode, trackId, UriUtils.encode(appName, StandardCharsets.UTF_8));
    }
}
