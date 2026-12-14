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

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@Valid @RequestBody RegisterRequest request) {
        Map<String, Object> response = new HashMap<>();

        if (userRepository.existsByEmail(request.getEmail())) {
            response.put("success", false);
            response.put("data", null);
            Map<String, String> error = new HashMap<>();
            error.put("message", "Email is already registered");
            response.put("error", error);
            return ResponseEntity.badRequest().body(response);
        }

        if (userRepository.existsByUsername(request.getUsername())) {
            response.put("success", false);
            response.put("data", null);
            Map<String, String> error = new HashMap<>();
            error.put("message", "Username is already taken");
            response.put("error", error);
            return ResponseEntity.badRequest().body(response);
        }

        User user = new User();
        user.setEmail(request.getEmail());
        user.setUsername(request.getUsername());
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        userRepository.save(user);

        response.put("success", true);
        response.put("data", "Registration successful");
        response.put("error", null);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletResponse response) {

        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword())
        );

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));

        String accessToken = jwtUtil.generateAccessToken(user.getEmail(), user.getId());
        String refreshToken = jwtUtil.generateRefreshToken(user.getEmail());

        cookie(response, "refreshToken", refreshToken, "/api/auth", jwtUtil.refreshSeconds());
        cookie(response, "accessToken", accessToken, "/api/library", jwtUtil.accessSeconds());
        cookie(response, "refreshToken", "", "/", 0);
        return session(user);
    }

    private void cookie(HttpServletResponse response, String name, String value, String path, long seconds) {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(name, value)
                .httpOnly(true).secure(true).sameSite("None").path(path).maxAge(seconds).build().toString());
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

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));

        String newAccessToken = jwtUtil.generateAccessToken(user.getEmail(), user.getId());

        cookie(response, "accessToken", newAccessToken, "/api/library", jwtUtil.accessSeconds());
        return session(user);
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, Object>> logout(HttpServletResponse response) {
        cookie(response, "refreshToken", "", "/api/auth", 0);
        cookie(response, "refreshToken", "", "/", 0);
        cookie(response, "accessToken", "", "/api/library", 0);

        Map<String, Object> responseBody = new HashMap<>();
        responseBody.put("success", true);
        responseBody.put("data", "Logged out successfully");
        responseBody.put("error", null);

        return ResponseEntity.ok(responseBody);
    }
}
