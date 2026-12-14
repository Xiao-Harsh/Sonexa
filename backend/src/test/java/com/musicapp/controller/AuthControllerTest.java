package com.musicapp.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.musicapp.dto.LoginRequest;
import com.musicapp.dto.RegisterRequest;
import com.musicapp.entity.User;
import com.musicapp.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
public class AuthControllerTest {

    @org.springframework.boot.test.mock.mockito.MockBean
    private org.springframework.data.redis.connection.RedisConnectionFactory redisConnectionFactory;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private ObjectMapper objectMapper;

    @BeforeEach
    public void setup() {
        userRepository.deleteAll();
    }

    @Test
    public void testRegisterSuccess() throws Exception {
        RegisterRequest request = new RegisterRequest();
        request.setEmail("test@example.com");
        request.setUsername("testuser");
        request.setPassword("password123");

        mockMvc.perform(post("/api/auth/register").header("X-Sonexa", "1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").value("Registration successful"));
    }

    @Test
    public void testRegisterValidationFailure() throws Exception {
        RegisterRequest request = new RegisterRequest();
        request.setEmail("invalid-email");
        request.setUsername("tu");
        request.setPassword("123");

        mockMvc.perform(post("/api/auth/register").header("X-Sonexa", "1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.message").exists());
    }

    @Test
    public void testLoginSuccess() throws Exception {
        User user = new User();
        user.setEmail("login@example.com");
        user.setUsername("loginuser");
        user.setPasswordHash(passwordEncoder.encode("password123"));
        userRepository.save(user);

        LoginRequest request = new LoginRequest();
        request.setEmail("login@example.com");
        request.setPassword("password123");

        mockMvc.perform(post("/api/auth/login").header("X-Sonexa", "1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").doesNotExist())
                .andExpect(jsonPath("$.data.user.passwordHash").doesNotExist())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie().httpOnly("accessToken", true))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie().secure("accessToken", true))
                .andExpect(jsonPath("$.data.user.email").value("login@example.com"))
                .andExpect(header().exists("Set-Cookie"));
    }

    @Autowired
    private com.musicapp.security.JwtUtil jwtUtil;

    @Test
    public void testLoginBadCredentials() throws Exception {
        LoginRequest request = new LoginRequest();
        request.setEmail("nonexistent@example.com");
        request.setPassword("wrongpassword");

        mockMvc.perform(post("/api/auth/login").header("X-Sonexa", "1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.message").value("Invalid email or password"));
    }

    @Test
    public void testRefreshTokenSuccess() throws Exception {
        User user = new User();
        user.setEmail("refresh@example.com");
        user.setUsername("refreshuser");
        user.setPasswordHash(passwordEncoder.encode("password123"));
        userRepository.save(user);

        String refreshToken = jwtUtil.generateRefreshToken(user.getEmail());
        jakarta.servlet.http.Cookie cookie = new jakarta.servlet.http.Cookie("refreshToken", refreshToken);

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/library/favorites")
                .header("Authorization", "Bearer " + refreshToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/refresh").header("X-Sonexa", "1")
                .cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").doesNotExist())
                .andExpect(jsonPath("$.data.user.passwordHash").doesNotExist())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie().httpOnly("accessToken", true))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie().secure("accessToken", true))
                .andExpect(jsonPath("$.data.user.email").value("refresh@example.com"));
    }

    @Test
    public void testRefreshTokenMissing() throws Exception {
        mockMvc.perform(post("/api/auth/refresh").header("X-Sonexa", "1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void rejectsInvalidRefreshCookies() throws Exception {
        String access = jwtUtil.generateAccessToken("test@example.com", 1L);
        for (String token : new String[]{access, "invalid"}) {
            mockMvc.perform(post("/api/auth/refresh").header("X-Sonexa", "1")
                    .cookie(new jakarta.servlet.http.Cookie("refreshToken", token)))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.error.message").value("Invalid or expired refresh token"));
        }
    }

    @Test
    void accessCookieIsBoundToTheCurrentAccount() throws Exception {
        User user = new User();
        user.setEmail("listener@example.com");
        user.setUsername("listener");
        user.setPasswordHash(passwordEncoder.encode("sample-password"));
        userRepository.save(user);
        var access = new jakarta.servlet.http.Cookie("accessToken",
                jwtUtil.generateAccessToken(user.getEmail(), user.getId()));
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/library/favorites")
                .cookie(access).header("X-Sonexa-Account", user.getId())).andExpect(status().isOk());
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/library/favorites")
                .cookie(access).header("X-Sonexa-Account", user.getId() + 1)).andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsMissingRequestHeader() throws Exception {
        mockMvc.perform(post("/api/auth/logout")).andExpect(status().isForbidden());
    }

    @Test
    public void testLogout() throws Exception {
        mockMvc.perform(post("/api/auth/logout").header("X-Sonexa", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(header().exists("Set-Cookie"));
    }
}
