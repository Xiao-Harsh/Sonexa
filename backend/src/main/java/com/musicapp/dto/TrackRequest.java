package com.musicapp.dto;

import jakarta.validation.constraints.*;

public class TrackRequest {

    @NotBlank(message = "audiusTrackId is required")
    @Pattern(regexp = "[A-Za-z0-9_-]{1,100}")
    private String audiusTrackId;

    @NotBlank(message = "title is required")
    @Size(max = 255)
    private String title;

    @NotBlank(message = "artistName is required")
    @Size(max = 255)
    private String artistName;

    @NotNull(message = "durationSeconds is required")
    @PositiveOrZero
    private Integer durationSeconds;

    @Size(max = 500)
    private String coverArtUrl;

    public String getAudiusTrackId() {
        return audiusTrackId;
    }

    public void setAudiusTrackId(String audiusTrackId) {
        this.audiusTrackId = audiusTrackId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getArtistName() {
        return artistName;
    }

    public void setArtistName(String artistName) {
        this.artistName = artistName;
    }

    public Integer getDurationSeconds() {
        return durationSeconds;
    }

    public void setDurationSeconds(Integer durationSeconds) {
        this.durationSeconds = durationSeconds;
    }

    public String getCoverArtUrl() {
        return coverArtUrl;
    }

    public void setCoverArtUrl(String coverArtUrl) {
        this.coverArtUrl = coverArtUrl;
    }
}
