package com.orderflow.order.event;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record OrderEvent(
    String eventType,
    String orderId,
    Long userId,
    Long productId,
    Integer quantity,
    BigDecimal amount,
    LocalDateTime timestamp
) {
    public static OrderEvent placed(String orderId, Long userId, Long productId, int quantity, BigDecimal amount) {
        return new OrderEvent("ORDER_PLACED", orderId, userId, productId, quantity, amount, LocalDateTime.now());
    }
}
