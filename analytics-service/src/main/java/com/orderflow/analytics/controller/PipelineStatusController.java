package com.orderflow.analytics.controller;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/pipeline")
public class PipelineStatusController {

    private final StringRedisTemplate redis;

    public PipelineStatusController(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getPipelineStatus() {
        // Check consumer group lag for each service
        try {
            var streamInfo = redis.opsForStream().groups("orderflow:events");

            long inventoryPending = 0, notificationPending = 0, analyticsPending = 0;

            for (var group : streamInfo) {
                switch (group.groupName()) {
                    case "inventory-group" -> inventoryPending = group.pendingCount();
                    case "notification-group" -> notificationPending = group.pendingCount();
                    case "analytics-group" -> analyticsPending = group.pendingCount();
                }
            }

            String totalEvents = String.valueOf(redis.opsForStream().size("orderflow:events"));

            return ResponseEntity.ok(Map.of(
                    "totalEvents", Long.parseLong(totalEvents),
                    "inventory", Map.of("pending", inventoryPending, "status", inventoryPending == 0 ? "CAUGHT_UP" : "PROCESSING"),
                    "notification", Map.of("pending", notificationPending, "status", notificationPending == 0 ? "CAUGHT_UP" : "PROCESSING"),
                    "analytics", Map.of("pending", analyticsPending, "status", analyticsPending == 0 ? "CAUGHT_UP" : "PROCESSING")
            ));
        } catch (Exception e) {
            return ResponseEntity.ok(Map.of("error", "Stream not initialized yet"));
        }
    }
}
