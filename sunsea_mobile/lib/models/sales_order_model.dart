import 'package:flutter/material.dart';

/// Subset of the backend's SalesOrderStatus enum relevant to a field rep's
/// own order list.
enum OrderStatus { draft, confirmed, inQuotation, completed, cancelled }

extension OrderStatusX on OrderStatus {
  String get label {
    switch (this) {
      case OrderStatus.draft:
        return 'Draft';
      case OrderStatus.confirmed:
        return 'Confirmed';
      case OrderStatus.inQuotation:
        return 'In Quotation';
      case OrderStatus.completed:
        return 'Completed';
      case OrderStatus.cancelled:
        return 'Cancelled';
    }
  }

  Color get bgColor {
    switch (this) {
      case OrderStatus.draft:
        return const Color(0xFFF1F5F9);
      case OrderStatus.confirmed:
        return const Color(0xFFEFF6FF);
      case OrderStatus.inQuotation:
        return const Color(0xFFFFF7ED);
      case OrderStatus.completed:
        return const Color(0xFFF0FDF4);
      case OrderStatus.cancelled:
        return const Color(0xFFFEF2F2);
    }
  }

  Color get fgColor {
    switch (this) {
      case OrderStatus.draft:
        return const Color(0xFF64748B);
      case OrderStatus.confirmed:
        return const Color(0xFF2563EB);
      case OrderStatus.inQuotation:
        return const Color(0xFFEA580C);
      case OrderStatus.completed:
        return const Color(0xFF16A34A);
      case OrderStatus.cancelled:
        return const Color(0xFFDC2626);
    }
  }
}

/// A product catalog entry a rep can pick from when booking a field order.
class ProductCatalogItem {
  final String name;
  final String uom;
  final double defaultRate;

  const ProductCatalogItem({required this.name, required this.uom, required this.defaultRate});

  static const List<ProductCatalogItem> catalog = [
    ProductCatalogItem(name: 'HDPE Carry Bag 10x12', uom: 'KG', defaultRate: 95),
    ProductCatalogItem(name: 'HDPE Carry Bag 14x18', uom: 'KG', defaultRate: 102),
    ProductCatalogItem(name: 'Garbage Bag Roll 19x21', uom: 'PKT', defaultRate: 180),
    ProductCatalogItem(name: 'LD Pouch 6x9', uom: 'KG', defaultRate: 60),
    ProductCatalogItem(name: 'PP Woven Sack 50kg', uom: 'PCS', defaultRate: 22),
    ProductCatalogItem(name: 'BOPP Laminated Bag', uom: 'PCS', defaultRate: 150),
    ProductCatalogItem(name: 'Milk Pouch Film Roll', uom: 'KG', defaultRate: 210),
  ];
}

/// A single line item on a field-booked sales order.
class OrderLineItem {
  final ProductCatalogItem product;
  final double qty;
  final double rate;

  const OrderLineItem({required this.product, required this.qty, required this.rate});

  double get amount => qty * rate;
}

/// A lightweight sales order placed by a rep in the field. Maps onto the
/// backend's SalesOrder with `orderSource=SALES_PERSON`, `sourceEmployeeId=<rep>`.
class SalesOrderModel {
  final String orderNo;
  final String customerName;
  final String city;
  final DateTime date;
  final List<OrderLineItem> items;
  final OrderStatus status;
  final String remarks;

  const SalesOrderModel({
    required this.orderNo,
    required this.customerName,
    required this.city,
    required this.date,
    required this.items,
    required this.status,
    this.remarks = '',
  });

  double get totalAmount => items.fold(0, (sum, i) => sum + i.amount);

  static List<SalesOrderModel> get sampleOrders => [
        SalesOrderModel(
          orderNo: 'SO-2026-0231',
          customerName: 'Radha plastics',
          city: 'Dindigul',
          date: DateTime(2026, 10, 6),
          status: OrderStatus.confirmed,
          items: [
            OrderLineItem(product: ProductCatalogItem.catalog[0], qty: 50, rate: 95),
            OrderLineItem(product: ProductCatalogItem.catalog[2], qty: 20, rate: 180),
          ],
        ),
        SalesOrderModel(
          orderNo: 'SO-2026-0228',
          customerName: 'Vishnu plastics',
          city: 'Dindigul',
          date: DateTime(2026, 10, 4),
          status: OrderStatus.inQuotation,
          items: [
            OrderLineItem(product: ProductCatalogItem.catalog[3], qty: 100, rate: 60),
          ],
        ),
        SalesOrderModel(
          orderNo: 'SO-2026-0219',
          customerName: 'Dindigul 1',
          city: 'Salem',
          date: DateTime(2026, 9, 29),
          status: OrderStatus.completed,
          items: [
            OrderLineItem(product: ProductCatalogItem.catalog[4], qty: 200, rate: 22),
            OrderLineItem(product: ProductCatalogItem.catalog[5], qty: 30, rate: 150),
          ],
        ),
        SalesOrderModel(
          orderNo: 'SO-2026-0205',
          customerName: 'Dindigul 2',
          city: 'Dindigul',
          date: DateTime(2026, 9, 22),
          status: OrderStatus.cancelled,
          items: [
            OrderLineItem(product: ProductCatalogItem.catalog[6], qty: 40, rate: 210),
          ],
        ),
      ];
}
