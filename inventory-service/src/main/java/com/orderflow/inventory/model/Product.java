package com.orderflow.inventory.model;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "products")
public class Product {

    @Id
    @Column(name = "product_id")
    private Long productId;

    private String name;
    private Integer stock;
    private BigDecimal price;

    @Version
    private Long version;

    public Long getProductId() { return productId; }
    public String getName() { return name; }
    public Integer getStock() { return stock; }
    public BigDecimal getPrice() { return price; }

    public void setStock(Integer stock) { this.stock = stock; }
}
