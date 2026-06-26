package com.orderflow.order.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record OrderResponse(
    String orderId,
    Long userId,
    Long productId,
    Integer quantity,
    BigDecimal amount,
    String status,
    LocalDateTime createdAt
) {}
