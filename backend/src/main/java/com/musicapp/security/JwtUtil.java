package com.musicapp.security;

import io.jsonwebtoken.*;
import java.util.Base64;
import java.nio.charset.StandardCharsets;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Date;
import java.util.Map;

@Component
public class JwtUtil {

    private final SecretKey signingKey;
    private final JwtParser parser;
    private final long accessExpiration;
    private final long refreshExpiration;

    public JwtUtil(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.access-expiration}") long accessExpiration,
            @Value("${jwt.refresh-expiration}") long refreshExpiration) {
        
        byte[] keyBytes;
        try {
            keyBytes = Base64.getDecoder().decode(secret);
            if (keyBytes.length < 32) {
                keyBytes = secret.getBytes(StandardCharsets.UTF_8);
            }
        } catch (IllegalArgumentException e) {
            keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.parser = Jwts.parser().verifyWith(signingKey).build();
        this.accessExpiration = accessExpiration;
        this.refreshExpiration = refreshExpiration;
    }

    public long accessSeconds() { return accessExpiration / 1000; }
    public long refreshSeconds() { return refreshExpiration / 1000; }

    public String accessSubject(String token, String account) {
        if (account == null) return null;
        return subject(token, "access", account);
    }

    public String refreshSubject(String token) {
        return subject(token, "refresh", null);
    }

    private String subject(String token, String expectedType, String account) {
        if (token == null || token.isBlank()) return null;
        try {
            Claims claims = parser.parseSignedClaims(token).getPayload();
            if (!expectedType.equals(claims.get("type")) || claims.getExpiration() == null) return null;
            if (account != null && !account.equals(String.valueOf(claims.get("userId")))) return null;
            return claims.getSubject();
        } catch (JwtException | IllegalArgumentException invalid) {
            return null;
        }
    }

    public String generateAccessToken(String email, Long userId) {
        return createToken(Map.of("type", "access", "userId", userId), email, accessExpiration);
    }

    public String generateRefreshToken(String email) {
        return createToken(Map.of("type", "refresh"), email, refreshExpiration);
    }

    private String createToken(Map<String, Object> claims, String subject, long expiration) {
        return Jwts.builder()
                .claims(claims)
                .subject(subject)
                .issuedAt(new Date(System.currentTimeMillis()))
                .expiration(new Date(System.currentTimeMillis() + expiration))
                .signWith(signingKey)
                .compact();
    }
}
