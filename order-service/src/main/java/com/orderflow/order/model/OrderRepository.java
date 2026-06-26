package com.orderflow.order.model;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, UUID> {
    Page<Order> findByUserId(Long userId, Pageable pageable);
    Optional<Order> findTopByUserIdOrderByCreatedAtDesc(Long userId);
}
