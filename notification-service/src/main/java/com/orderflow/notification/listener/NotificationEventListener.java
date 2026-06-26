package com.orderflow.notification.listener;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.orderflow.notification.service.NotificationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.connection.stream.*;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@Component
public class NotificationEventListener {

    private static final Logger log = LoggerFactory.getLogger(NotificationEventListener.class);
    private static final String STREAM_KEY = "orderflow:events";
    private static final String GROUP = "notification-group";
    private static final String CONSUMER = "notification-consumer-1";

    private final StringRedisTemplate redisTemplate;
    private final NotificationService notificationService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public NotificationEventListener(StringRedisTemplate redisTemplate, NotificationService notificationService) {
        this.redisTemplate = redisTemplate;
        this.notificationService = notificationService;
        createConsumerGroup();
    }

    private void createConsumerGroup() {
        try {
            redisTemplate.opsForStream().createGroup(STREAM_KEY, ReadOffset.from("0"), GROUP);
        } catch (Exception e) {
            // Group may already exist
        }
    }

    @Scheduled(fixedDelay = 1000)
    public void pollEvents() {
        try {
            List<MapRecord<String, Object, Object>> records = redisTemplate.opsForStream().read(
                    Consumer.from(GROUP, CONSUMER),
                    StreamReadOptions.empty().count(10).block(Duration.ofMillis(500)),
                    StreamOffset.create(STREAM_KEY, ReadOffset.lastConsumed())
            );

            if (records == null || records.isEmpty()) return;

            for (MapRecord<String, Object, Object> record : records) {
                processEvent(record);
                redisTemplate.opsForStream().acknowledge(STREAM_KEY, GROUP, record.getId());
            }
        } catch (Exception e) {
            log.error("Error polling events: {}", e.getMessage());
        }
    }

    private void processEvent(MapRecord<String, Object, Object> record) {
        try {
            Map<Object, Object> values = record.getValue();
            String payload = (String) values.get("payload");
            JsonNode event = objectMapper.readTree(payload);

            if (!"ORDER_PLACED".equals(event.get("eventType").asText())) return;

            String orderId = event.get("orderId").asText();
            Long userId = event.get("userId").asLong();

            notificationService.sendEmail(orderId, userId);
            notificationService.sendSms(orderId, userId);
            notificationService.sendPush(orderId, userId);

            log.info("Notifications sent for order={}", orderId);
        } catch (Exception e) {
            log.error("Failed to process notification event {}: {}", record.getId(), e.getMessage());
        }
    }
}
