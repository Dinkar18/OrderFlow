package com.orderflow.order.service;

import com.orderflow.order.dto.OrderRequest;
import com.orderflow.order.dto.OrderResponse;
import com.orderflow.order.event.EventPublisher;
import com.orderflow.order.event.OrderEvent;
import com.orderflow.order.exception.InsufficientStockException;
import com.orderflow.order.exception.ProductNotFoundException;
import com.orderflow.order.model.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.UUID;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final EventPublisher eventPublisher;
    private final StringRedisTemplate redis;

    public OrderService(OrderRepository orderRepository, ProductRepository productRepository,
                        EventPublisher eventPublisher, StringRedisTemplate redis) {
        this.orderRepository = orderRepository;
        this.productRepository = productRepository;
        this.eventPublisher = eventPublisher;
        this.redis = redis;
    }

    @Transactional
    public OrderResponse placeOrder(Long userId, OrderRequest request) {
        // Idempotency check
        if (request.idempotencyKey() != null && !request.idempotencyKey().isBlank()) {
            String key = "idempotency:" + userId + ":" + request.idempotencyKey();
            Boolean isNew = redis.opsForValue().setIfAbsent(key, "1", Duration.ofHours(24));
            if (Boolean.FALSE.equals(isNew)) {
                // Already processed — find and return existing order
                return orderRepository.findTopByUserIdOrderByCreatedAtDesc(userId)
                        .map(this::toResponse).orElseThrow();
            }
        }

        Product product = productRepository.findById(request.productId())
                .orElseThrow(() -> new ProductNotFoundException(request.productId()));

        if (product.getStock() < request.quantity()) {
            throw new InsufficientStockException(request.productId(), product.getStock(), request.quantity());
        }

        BigDecimal amount = product.getPrice().multiply(BigDecimal.valueOf(request.quantity()));
        Order order = new Order(userId, request.productId(), request.quantity(), amount);
        order = orderRepository.save(order);

        eventPublisher.publish(OrderEvent.placed(
                order.getOrderId().toString(), userId,
                request.productId(), request.quantity(), amount));

        return toResponse(order);
    }

    public OrderResponse getOrder(UUID orderId, Long userId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Order not found: " + orderId));
        if (!order.getUserId().equals(userId)) {
            throw new RuntimeException("Access denied");
        }
        return toResponse(order);
    }

    public Page<OrderResponse> getOrdersByUser(Long userId, Pageable pageable) {
        return orderRepository.findByUserId(userId, pageable).map(this::toResponse);
    }

    private OrderResponse toResponse(Order order) {
        return new OrderResponse(
                order.getOrderId().toString(), order.getUserId(),
                order.getProductId(), order.getQuantity(),
                order.getAmount(), order.getStatus(), order.getCreatedAt());
    }
}
