package com.orderflow.notification.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    public void sendEmail(String orderId, Long userId) {
        log.info("[EMAIL] Order confirmation sent: orderId={}, userId={}", orderId, userId);
    }

    public void sendSms(String orderId, Long userId) {
        log.info("[SMS] Order confirmation sent: orderId={}, userId={}", orderId, userId);
    }

    public void sendPush(String orderId, Long userId) {
        log.info("[PUSH] Order notification sent: orderId={}, userId={}", orderId, userId);
    }
}
