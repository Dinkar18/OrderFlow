package com.orderflow.inventory.listener;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.orderflow.inventory.service.InventoryService;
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
public class InventoryEventListener {

    private static final Logger log = LoggerFactory.getLogger(InventoryEventListener.class);
    private static final String STREAM_KEY = "orderflow:events";
    private static final String GROUP = "inventory-group";
    private static final String CONSUMER = "inventory-consumer-1";
    private static final String DLQ_KEY = "orderflow:dlq:inventory";

    private final StringRedisTemplate redisTemplate;
    private final InventoryService inventoryService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public InventoryEventListener(StringRedisTemplate redisTemplate, InventoryService inventoryService) {
        this.redisTemplate = redisTemplate;
        this.inventoryService = inventoryService;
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

            Long productId = event.get("productId").asLong();
            int quantity = event.get("quantity").asInt();
            String orderId = event.get("orderId").asText();

            boolean success = inventoryService.decrementStock(productId, quantity);
            if (!success) {
                sendToDeadLetterQueue(record, "Stock decrement failed for order=" + orderId);
                return;
            }
            log.info("Processed ORDER_PLACED for order={}, product={}, success=true", orderId, productId);
        } catch (Exception e) {
            log.error("Failed to process event {}: {}", record.getId(), e.getMessage());
            sendToDeadLetterQueue(record, e.getMessage());
        }
    }

    private void sendToDeadLetterQueue(MapRecord<String, Object, Object> record, String reason) {
        try {
            Map<String, String> dlqPayload = Map.of(
                    "originalId", record.getId().getValue(),
                    "payload", (String) record.getValue().get("payload"),
                    "reason", reason,
                    "timestamp", java.time.Instant.now().toString()
            );
            StringRecord dlqRecord = StringRecord.of(dlqPayload).withStreamKey(DLQ_KEY);
            redisTemplate.opsForStream().add(dlqRecord);
            log.warn("Event {} sent to DLQ: {}", record.getId(), reason);
        } catch (Exception e) {
            log.error("Failed to send event to DLQ: {}", e.getMessage());
        }
    }
}
