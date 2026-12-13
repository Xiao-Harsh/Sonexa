package com.musicapp.repository;

import com.musicapp.entity.Playlist;
import com.musicapp.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import org.springframework.data.jpa.repository.EntityGraph;
import java.util.List;
import java.util.Optional;

@Repository
public interface PlaylistRepository extends JpaRepository<Playlist, Long> {
    @EntityGraph(attributePaths = "tracks")
    List<Playlist> findByUserOrderByCreatedAtDesc(User user);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<Playlist> findForUpdateByIdAndUser(Long id, User user);

    @EntityGraph(attributePaths = "tracks")
    Optional<Playlist> findByIdAndUser(Long id, User user);
}
