package com.orderflow.analytics.service;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.TimeUnit;

@Service
public class AnalyticsService {

    private static final String ORDERS_PREFIX = "analytics:orders:";
    private static final String REVENUE_KEY = "analytics:revenue";
    private static final String TOP_PRODUCTS_KEY = "analytics:top-products";
    private static final String TOTAL_ORDERS_KEY = "analytics:total-orders";

    private final StringRedisTemplate redis;

    public AnalyticsService(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public void trackOrder(String orderId, Long productId, BigDecimal amount) {
        String hourKey = ORDERS_PREFIX + currentHourBucket();
        redis.opsForValue().increment(hourKey);
        redis.expire(hourKey, 48, TimeUnit.HOURS);
        redis.opsForValue().increment(REVENUE_KEY, amount.longValue());
        redis.opsForValue().increment(TOTAL_ORDERS_KEY);
        redis.opsForZSet().incrementScore(TOP_PRODUCTS_KEY, productId.toString(), 1);
    }

    public Map<String, Object> getDashboard() {
        String ordersThisHour = redis.opsForValue().get(ORDERS_PREFIX + currentHourBucket());
        String revenue = redis.opsForValue().get(REVENUE_KEY);
        String totalOrders = redis.opsForValue().get(TOTAL_ORDERS_KEY);

        Set<ZSetOperations.TypedTuple<String>> topProducts =
                redis.opsForZSet().reverseRangeWithScores(TOP_PRODUCTS_KEY, 0, 4);

        List<Map<String, Object>> topProductsList = new ArrayList<>();
        if (topProducts != null) {
            for (ZSetOperations.TypedTuple<String> entry : topProducts) {
                topProductsList.add(Map.of(
                        "productId", entry.getValue(),
                        "orderCount", entry.getScore().intValue()
                ));
            }
        }

        return Map.of(
                "ordersThisHour", parseLong(ordersThisHour),
                "totalOrders", parseLong(totalOrders),
                "totalRevenue", parseLong(revenue),
                "topProducts", topProductsList
        );
    }

    private String currentHourBucket() {
        return LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd-HH"));
    }

    private long parseLong(String value) {
        return value == null ? 0 : Long.parseLong(value);
    }
}
