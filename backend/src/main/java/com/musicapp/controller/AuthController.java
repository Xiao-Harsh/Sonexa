package com.musicapp.controller;

import com.musicapp.dto.LoginRequest;
import com.musicapp.dto.RegisterRequest;
import com.musicapp.entity.User;
import com.musicapp.repository.UserRepository;
import com.musicapp.security.JwtUtil;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtUtil jwtUtil;

    public AuthController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtUtil jwtUtil) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtUtil = jwtUtil;
    }

    @PostMapping(value = "/register", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> register(@Valid @RequestBody RegisterRequest request) {
        Map<String, Object> response = new HashMap<>();
        String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
        String normalizedUsername = request.getUsername().trim();

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            response.put("success", false);
            response.put("data", null);
            Map<String, String> error = new HashMap<>();
            error.put("message", "Email is already registered");
            response.put("error", error);
            return ResponseEntity.badRequest().body(response);
        }

        if (userRepository.existsByUsername(normalizedUsername)) {
            response.put("success", false);
            response.put("data", null);
            Map<String, String> error = new HashMap<>();
            error.put("message", "Username is already taken");
            response.put("error", error);
            return ResponseEntity.badRequest().body(response);
        }

        User user = new User();
        user.setEmail(normalizedEmail);
        user.setUsername(normalizedUsername);
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        userRepository.save(user);

        response.put("success", true);
        response.put("data", "Registration successful");
        response.put("error", null);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/login", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse response) {

        String email = request.getEmail().trim();
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(email, request.getPassword())
        );

        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));

        String accessToken = jwtUtil.generateAccessToken(user.getEmail(), user.getId());
        String refreshToken = jwtUtil.generateRefreshToken(user.getEmail());

        boolean secure = useSecureCookie(httpRequest);
        cookie(response, "refreshToken", refreshToken, "/api/auth", jwtUtil.refreshSeconds(), secure);
        cookie(response, "accessToken", accessToken, "/api/library", jwtUtil.accessSeconds(), secure);
        cookie(response, "refreshToken", "", "/", 0, secure);
        return session(user);
    }

    private boolean useSecureCookie(HttpServletRequest request) {
        if (request.isSecure() || "https".equalsIgnoreCase(request.getHeader("X-Forwarded-Proto"))) {
            return true;
        }
        String origin = request.getHeader("Origin");
        if (origin != null && origin.regionMatches(true, 0, "http://", 0, 7)) {
            return false;
        }
        String referer = request.getHeader("Referer");
        if (referer != null && referer.regionMatches(true, 0, "http://", 0, 7)) {
            return false;
        }
        return true;
    }

    private void cookie(HttpServletResponse response, String name, String value, String path, long seconds, boolean secure) {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite(secure ? "None" : "Lax")
                .path(path)
                .maxAge(seconds)
                .build()
                .toString());
    }

    private ResponseEntity<Map<String, Object>> session(User user) {
        Map<String, Object> data = new HashMap<>();
        Map<String, Object> userMap = new HashMap<>();
        userMap.put("id", user.getId());
        userMap.put("email", user.getEmail());
        userMap.put("username", user.getUsername());
        data.put("user", userMap);

        Map<String, Object> responseBody = new HashMap<>();
        responseBody.put("success", true);
        responseBody.put("data", data);
        responseBody.put("error", null);

        return ResponseEntity.ok(responseBody);
    }

    @PostMapping("/refresh")
    public ResponseEntity<Map<String, Object>> refresh(
            HttpServletRequest request, HttpServletResponse response) {

        String refreshToken = null;
        if (request.getCookies() != null) {
            for (Cookie c : request.getCookies()) {
                if ("refreshToken".equals(c.getName())) {
                    refreshToken = c.getValue();
                    break;
                }
            }
        }

        Map<String, Object> responseBody = new HashMap<>();

        String email = jwtUtil.refreshSubject(refreshToken);
        if (email == null) {
            responseBody.put("success", false);
            responseBody.put("data", null);
            Map<String, String> error = new HashMap<>();
            error.put("message", "Invalid or expired refresh token");
            responseBody.put("error", error);
            return ResponseEntity.status(401).body(responseBody);
        }

        User user = userRepository.findByEmailIgnoreCase(email.trim())
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));

        String newAccessToken = jwtUtil.generateAccessToken(user.getEmail(), user.getId());

        cookie(response, "accessToken", newAccessToken, "/api/library", jwtUtil.accessSeconds(), useSecureCookie(request));
        return session(user);
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, Object>> logout(HttpServletRequest request, HttpServletResponse response) {
        boolean secure = useSecureCookie(request);
        cookie(response, "refreshToken", "", "/api/auth", 0, secure);
        cookie(response, "refreshToken", "", "/", 0, secure);
        cookie(response, "accessToken", "", "/api/library", 0, secure);

        Map<String, Object> responseBody = new HashMap<>();
        responseBody.put("success", true);
        responseBody.put("data", "Logged out successfully");
        responseBody.put("error", null);

        return ResponseEntity.ok(responseBody);
    }
}
