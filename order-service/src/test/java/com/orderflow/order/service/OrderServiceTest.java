package com.orderflow.order.service;

import com.orderflow.order.dto.OrderRequest;
import com.orderflow.order.dto.OrderResponse;
import com.orderflow.order.event.EventPublisher;
import com.orderflow.order.exception.InsufficientStockException;
import com.orderflow.order.exception.ProductNotFoundException;
import com.orderflow.order.model.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock private OrderRepository orderRepository;
    @Mock private ProductRepository productRepository;
    @Mock private EventPublisher eventPublisher;
    @Mock private StringRedisTemplate redis;
    @Mock private ValueOperations<String, String> valueOps;

    @InjectMocks private OrderService orderService;

    private Product testProduct;

    @BeforeEach
    void setUp() {
        testProduct = new Product();
        try {
            var idField = Product.class.getDeclaredField("productId");
            idField.setAccessible(true);
            idField.set(testProduct, 1L);
            var priceField = Product.class.getDeclaredField("price");
            priceField.setAccessible(true);
            priceField.set(testProduct, new BigDecimal("29.99"));
            var stockField = Product.class.getDeclaredField("stock");
            stockField.setAccessible(true);
            stockField.set(testProduct, 50);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    void placeOrder_success() {
        OrderRequest request = new OrderRequest(1L, 2, null);
        when(productRepository.findById(1L)).thenReturn(Optional.of(testProduct));
        when(orderRepository.save(any(Order.class))).thenAnswer(i -> i.getArgument(0));

        OrderResponse response = orderService.placeOrder(1L, request);

        assertNotNull(response.orderId());
        assertEquals("PLACED", response.status());
        assertEquals(new BigDecimal("59.98"), response.amount());
        verify(eventPublisher).publish(any());
    }

    @Test
    void placeOrder_productNotFound_throws() {
        OrderRequest request = new OrderRequest(999L, 1, null);
        when(productRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(ProductNotFoundException.class, () -> orderService.placeOrder(1L, request));
        verify(eventPublisher, never()).publish(any());
    }

    @Test
    void placeOrder_insufficientStock_throws() {
        OrderRequest request = new OrderRequest(1L, 100, null);
        when(productRepository.findById(1L)).thenReturn(Optional.of(testProduct));

        assertThrows(InsufficientStockException.class, () -> orderService.placeOrder(1L, request));
        verify(orderRepository, never()).save(any());
    }

    @Test
    void getOrder_success() {
        Order order = new Order(1L, 1L, 2, new BigDecimal("59.98"));
        UUID id = order.getOrderId();
        when(orderRepository.findById(id)).thenReturn(Optional.of(order));

        OrderResponse response = orderService.getOrder(id, 1L);
        assertEquals(id.toString(), response.orderId());
    }

    @Test
    void getOrder_accessDenied() {
        Order order = new Order(1L, 1L, 2, new BigDecimal("59.98"));
        UUID id = order.getOrderId();
        when(orderRepository.findById(id)).thenReturn(Optional.of(order));

        assertThrows(RuntimeException.class, () -> orderService.getOrder(id, 999L));
    }
}
