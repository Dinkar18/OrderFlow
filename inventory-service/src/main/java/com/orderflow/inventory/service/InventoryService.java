package com.orderflow.inventory.service;

import com.orderflow.inventory.model.Product;
import com.orderflow.inventory.repository.ProductRepository;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InventoryService {

    private static final Logger log = LoggerFactory.getLogger(InventoryService.class);

    private final ProductRepository productRepository;

    public InventoryService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @Transactional
    @CircuitBreaker(name = "inventoryService", fallbackMethod = "decrementStockFallback")
    @Retry(name = "inventoryService")
    public boolean decrementStock(Long productId, int quantity) {
        Product product = productRepository.findById(productId).orElse(null);
        if (product == null) {
            log.error("Product not found: {}", productId);
            return false;
        }
        if (product.getStock() < quantity) {
            log.warn("Insufficient stock for product {}: available={}, requested={}",
                    productId, product.getStock(), quantity);
            return false;
        }
        product.setStock(product.getStock() - quantity);
        productRepository.save(product);
        log.info("Stock decremented: product={}, newStock={}", productId, product.getStock());
        return true;
    }

    public boolean decrementStockFallback(Long productId, int quantity, Throwable t) {
        log.error("Circuit breaker OPEN for product {}: {}", productId, t.getMessage());
        return false;
    }
}
